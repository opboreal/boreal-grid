import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateSubmission, validateAdminPatch, ValidationError } from '../src/validate.js'
import { systemSubmission, fullSubmission } from './fixtures.js'

const rejects = (body, re) =>
  assert.throws(() => validateSubmission(body), (e) => e instanceof ValidationError && re.test(e.message))

test('accepts a system and a full submission', () => {
  assert.equal(validateSubmission(systemSubmission()).benchmark_type, 'system')
  const full = validateSubmission(fullSubmission())
  assert.equal(full.ai_tokens_per_second, 6.5)
})

test('drops fields it does not know', () => {
  const out = validateSubmission(systemSubmission({ ip: '10.0.0.1', hostname: 'x' }))
  assert.equal(out.ip, undefined)
  assert.equal(out.hostname, undefined)
})

test('a system submission never keeps AI fields', () => {
  const out = validateSubmission(systemSubmission({ ai_tokens_per_second: 99, ai_model: 'x', client_score: 5 }))
  assert.equal(out.ai_tokens_per_second, null)
  assert.equal(out.ai_model, null)
  assert.equal(out.client_score, null)
})

test('a full submission needs AI measurements', () => {
  rejects(fullSubmission({ ai_tokens_per_second: null }), /ai_tokens_per_second/)
})

test('rejects bad input', () => {
  rejects(systemSubmission({ schema_version: 2 }), /schema_version/)
  rejects(systemSubmission({ benchmark_type: 'ai' }), /benchmark_type/)
  rejects(systemSubmission({ node_id: 'someone' }), /node_id/)
  rejects(systemSubmission({ cpu_events_multi: -1 }), /cpu_events_multi/)
  rejects(systemSubmission({ cpu_events_multi: '3400' }), /cpu_events_multi/)
  rejects(systemSubmission({ cpu_cores: 8, cpu_threads: 4 }), /cpu_threads/)
  rejects(systemSubmission({ builder_tag: '<script>' }), /builder_tag/)
  rejects(systemSubmission({ cpu_model: 'a\u0000b' }), /cpu_model/)
  rejects(systemSubmission({ ran_at: '2099-01-01T00:00:00Z' }), /future/)
  rejects([], /JSON object/)
})

test('admin patch keeps to known fields', () => {
  assert.deepEqual(validateAdminPatch({ hidden: true, label: 'Reference kit: Pi 5' }), {
    hidden: true,
    label: 'Reference kit: Pi 5',
  })
  assert.throws(() => validateAdminPatch({ score: 5000 }), /Nothing to change/)
  assert.throws(() => validateAdminPatch({ hidden: 'yes' }), /hidden/)
})

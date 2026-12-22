import assert from 'node:assert/strict'
import { test } from 'node:test'
import { REFERENCE, WEIGHTS_FULL, WEIGHTS_SYSTEM, scoreSubmission } from '../src/score.js'

test('NOMAD Reference Build scores exactly 1000, full and system', () => {
  assert.equal(scoreSubmission({ benchmark_type: 'full', ...REFERENCE }), 1000)
  assert.equal(scoreSubmission({ benchmark_type: 'system', ...REFERENCE }), 1000)
})

test('weights sum to 1', () => {
  const sum = (w) => Object.values(w).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(sum(WEIGHTS_FULL) - 1) < 1e-12)
  assert.ok(Math.abs(sum(WEIGHTS_SYSTEM) - 1) < 1e-12)
  assert.equal(WEIGHTS_SYSTEM.ai_tokens_per_second, undefined)
})

test('matches the dashboard formula for a full run (twice as fast everywhere = 2000)', () => {
  const doubled = Object.fromEntries(Object.entries(REFERENCE).map(([k, v]) => [k, v * 2]))
  assert.equal(scoreSubmission({ benchmark_type: 'full', ...doubled }), 2000)
})

test('a system score ignores AI fields', () => {
  const a = scoreSubmission({ benchmark_type: 'system', ...REFERENCE, ai_tokens_per_second: 1 })
  assert.equal(a, 1000)
})

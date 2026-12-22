// Added by Op BOREAL (2026-12-22): what a shared benchmark sends to Op BOREAL.
import * as assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  BorealShareError,
  buildBorealSubmission,
  type ShareableResult,
} from '../../app/boreal/benchmark_share.js'

const NODE_ID = '3f1c2a8e-5b7d-4e21-9c0a-6d8e4f2b1a77'
const opts = { nodeId: NODE_ID, borealVersion: '0.3.0', benchmarkVersion: '2.0.0', anonymous: false }

function systemResult(overrides: Partial<ShareableResult> = {}): ShareableResult {
  return {
    benchmark_id: 'b1',
    benchmark_type: 'system',
    created_at: { toISO: () => '2026-12-22T12:00:00.000Z' },
    cpu_model: 'Intel(R) N100',
    cpu_cores: 4,
    cpu_threads: 4,
    ram_bytes: 16 * 1024 * 1024 * 1024,
    disk_type: 'nvme',
    gpu_model: null,
    cpu_architecture: 'x86_64',
    os_name: 'Ubuntu',
    os_version: '26.04',
    run_environment: 'bare-metal',
    storage_path_type: 'local',
    gpu_compute_detected: false,
    cpu_events_single: 900,
    cpu_events_multi: 3400,
    cpu_benchmark_threads: 4,
    cpu_total_events: 34000,
    cpu_total_time: 10,
    memory_ops_per_sec: 9000000,
    memory_threads: 4,
    disk_read_mb_per_sec: 800,
    disk_write_mb_per_sec: 400,
    ai_tokens_per_second: null,
    ai_time_to_first_token: null,
    ai_model_used: null,
    sysbench_digest: 'sha256:abc',
    ollama_version: null,
    nomad_score: 40,
    nomad_score_v2: null,
    builder_tag: 'Quiet-Loon-2026',
    ...overrides,
  }
}

test('a System result is shareable and sends no AI fields', () => {
  const s = buildBorealSubmission(systemResult(), opts)
  assert.equal(s.benchmark_type, 'system')
  assert.equal(s.ai_tokens_per_second, null)
  assert.equal(s.ai_model, null)
  assert.equal(s.ollama_version, null)
  assert.equal(s.client_score, null)
  assert.equal(s.ram_gb, 16)
  assert.equal(s.node_id, NODE_ID)
  assert.equal(s.boreal_version, '0.3.0')
  assert.equal(s.ran_at, '2026-12-22T12:00:00.000Z')
})

test('the submission carries no address, host name or other identifying field', () => {
  const keys = Object.keys(buildBorealSubmission(systemResult(), opts))
  for (const banned of ['ip', 'hostname', 'host', 'location', 'email', 'benchmark_id', 'path']) {
    assert.ok(!keys.includes(banned), `unexpected field ${banned}`)
  }
})

test('a Full result needs its AI measurements and sends them', () => {
  const full = systemResult({
    benchmark_type: 'full',
    ai_tokens_per_second: 6.5,
    ai_time_to_first_token: 850,
    ai_model_used: 'llama3.2:3b',
    ollama_version: '0.33.3',
    nomad_score_v2: 312.4,
  })
  const s = buildBorealSubmission(full, opts)
  assert.equal(s.benchmark_type, 'full')
  assert.equal(s.ai_tokens_per_second, 6.5)
  assert.equal(s.ai_time_to_first_token_ms, 850)
  assert.equal(s.client_score, 312.4)

  assert.throws(
    () => buildBorealSubmission(systemResult({ benchmark_type: 'full' }), opts),
    (e: unknown) => e instanceof BorealShareError && e.i18nKey === 'benchmark.boreal.missingAi'
  )
})

test('an AI-only result is not shareable', () => {
  assert.throws(
    () => buildBorealSubmission(systemResult({ benchmark_type: 'ai' }), opts),
    (e: unknown) => e instanceof BorealShareError && e.i18nKey === 'benchmark.boreal.onlyFullOrSystem'
  )
})

test('a result from before the raw measurements existed is refused', () => {
  assert.throws(
    () => buildBorealSubmission(systemResult({ cpu_events_multi: null }), opts),
    (e: unknown) => e instanceof BorealShareError && e.i18nKey === 'benchmark.boreal.missingMeasurements'
  )
  assert.throws(
    () => buildBorealSubmission(systemResult({ sysbench_digest: null }), opts),
    (e: unknown) => e instanceof BorealShareError && e.i18nKey === 'benchmark.boreal.missingMeasurements'
  )
})

test('anonymous leaves the Builder Tag out', () => {
  assert.equal(buildBorealSubmission(systemResult(), opts).builder_tag, 'Quiet-Loon-2026')
  assert.equal(buildBorealSubmission(systemResult(), { ...opts, anonymous: true }).builder_tag, null)
})

test('a node ID that is not a random hex ID is refused', () => {
  assert.throws(
    () => buildBorealSubmission(systemResult(), { ...opts, nodeId: 'test-laptop' }),
    (e: unknown) => e instanceof BorealShareError && e.i18nKey === 'benchmark.boreal.noNodeId'
  )
})

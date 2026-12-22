/*
 * Op BOREAL benchmark sharing (added 2026-12-22; not part of upstream NOMAD).
 *
 * Benchmark results always stay in the node's own database. They leave the node
 * only when the owner has switched sharing on (Settings > Benchmark) and then
 * presses Share for one result. What is sent is exactly what
 * buildBorealSubmission() returns, and the dashboard shows it before sending.
 *
 * Not sent: IP or network addresses, host name, user names, file paths, location,
 * chat or library content. node_id is a random value made on the node the first
 * time it shares, so one node's runs can be grouped without saying whose node it is.
 *
 * The receiving service is services/benchmark-receiver in this repository. Keep the
 * field list here and its validator (services/benchmark-receiver/src/validate.js)
 * in step, and raise BOREAL_BENCHMARK_SCHEMA_VERSION when a field changes meaning.
 */
import axios from 'axios'

export const BOREAL_BENCHMARK_SCHEMA_VERSION = 1

/** The stored result fields the submission reads (a subset of BenchmarkResult). */
export type ShareableResult = {
  benchmark_id: string
  benchmark_type: string
  created_at?: { toISO(): string | null } | null
  cpu_model: string
  cpu_cores: number
  cpu_threads: number
  ram_bytes: number
  disk_type: string
  gpu_model: string | null
  cpu_architecture: string | null
  os_name: string | null
  os_version: string | null
  run_environment: string | null
  storage_path_type: string | null
  gpu_compute_detected: boolean | null
  cpu_events_single: number | null
  cpu_events_multi: number | null
  cpu_benchmark_threads: number | null
  cpu_total_events: number | null
  cpu_total_time: number | null
  memory_ops_per_sec: number | null
  memory_threads: number | null
  disk_read_mb_per_sec: number | null
  disk_write_mb_per_sec: number | null
  ai_tokens_per_second: number | null
  ai_time_to_first_token: number | null
  ai_model_used: string | null
  sysbench_digest: string | null
  ollama_version: string | null
  nomad_score: number
  nomad_score_v2: number | null
  builder_tag: string | null
}

export type BorealBenchmarkSubmission = {
  schema_version: number
  node_id: string
  boreal_version: string
  benchmark_version: string
  benchmark_type: 'full' | 'system'
  ran_at: string | null
  // Hardware and platform
  cpu_model: string
  cpu_cores: number
  cpu_threads: number
  cpu_architecture: string | null
  ram_gb: number
  disk_type: string
  gpu_model: string | null
  gpu_compute_detected: boolean | null
  os_name: string | null
  os_version: string | null
  run_environment: string | null
  storage_path_type: string | null
  // Measurements
  cpu_events_single: number
  cpu_events_multi: number
  cpu_benchmark_threads: number
  cpu_total_events: number
  cpu_total_time: number
  memory_ops_per_sec: number
  memory_threads: number
  disk_read_mb_per_sec: number
  disk_write_mb_per_sec: number
  ai_tokens_per_second: number | null
  ai_time_to_first_token_ms: number | null
  ai_model: string | null
  // Tools that took the measurements
  sysbench_digest: string
  ollama_version: string | null
  // Score the node showed (the service recomputes its own from the measurements)
  client_score: number | null
  builder_tag: string | null
}

/** A reason the result can't be shared, with the language-file key for the message. */
export class BorealShareError extends Error {
  constructor(
    message: string,
    public i18nKey: string,
    public statusCode = 400
  ) {
    super(message)
  }
}

const RANDOM_NODE_ID = /^[a-f0-9-]{16,64}$/i

/**
 * Build the submission for one stored result. Throws BorealShareError when the
 * result can't be shared (an AI-only run, or a run from before the measurements
 * existed). Pure: no network, no database.
 */
export function buildBorealSubmission(
  result: ShareableResult,
  opts: { nodeId: string; borealVersion: string; benchmarkVersion: string; anonymous: boolean }
): BorealBenchmarkSubmission {
  if (result.benchmark_type !== 'full' && result.benchmark_type !== 'system') {
    throw new BorealShareError(
      'Only Full and System benchmarks can be shared.',
      'benchmark.boreal.onlyFullOrSystem'
    )
  }
  if (!RANDOM_NODE_ID.test(opts.nodeId)) {
    throw new BorealShareError('This node has no sharing ID yet.', 'benchmark.boreal.noNodeId', 500)
  }

  const positive = (v: number | null | undefined) => typeof v === 'number' && Number.isFinite(v) && v > 0
  const required: Array<[keyof ShareableResult, number | null]> = [
    ['cpu_events_single', result.cpu_events_single],
    ['cpu_events_multi', result.cpu_events_multi],
    ['memory_ops_per_sec', result.memory_ops_per_sec],
    ['disk_read_mb_per_sec', result.disk_read_mb_per_sec],
    ['disk_write_mb_per_sec', result.disk_write_mb_per_sec],
    ['cpu_benchmark_threads', result.cpu_benchmark_threads],
    ['memory_threads', result.memory_threads],
    ['cpu_total_events', result.cpu_total_events],
    ['cpu_total_time', result.cpu_total_time],
  ]
  for (const [, value] of required) {
    if (!positive(value)) {
      throw new BorealShareError(
        'This result is missing measurements. Run the benchmark again to share it.',
        'benchmark.boreal.missingMeasurements'
      )
    }
  }
  if (!result.sysbench_digest) {
    throw new BorealShareError(
      'This result is missing measurements. Run the benchmark again to share it.',
      'benchmark.boreal.missingMeasurements'
    )
  }

  const isFull = result.benchmark_type === 'full'
  if (isFull && (!positive(result.ai_tokens_per_second) || !positive(result.ai_time_to_first_token))) {
    throw new BorealShareError(
      'This Full benchmark has no AI measurements. Run it again with the AI assistant installed, or share a System benchmark.',
      'benchmark.boreal.missingAi'
    )
  }

  return {
    schema_version: BOREAL_BENCHMARK_SCHEMA_VERSION,
    node_id: opts.nodeId.toLowerCase(),
    boreal_version: opts.borealVersion,
    benchmark_version: opts.benchmarkVersion,
    benchmark_type: isFull ? 'full' : 'system',
    ran_at: result.created_at?.toISO() ?? null,
    cpu_model: result.cpu_model,
    cpu_cores: result.cpu_cores,
    cpu_threads: result.cpu_threads,
    cpu_architecture: result.cpu_architecture,
    ram_gb: Math.round(result.ram_bytes / (1024 * 1024 * 1024)),
    disk_type: result.disk_type,
    gpu_model: result.gpu_model,
    gpu_compute_detected: result.gpu_compute_detected,
    os_name: result.os_name,
    os_version: result.os_version,
    run_environment: result.run_environment,
    storage_path_type: result.storage_path_type,
    cpu_events_single: result.cpu_events_single!,
    cpu_events_multi: result.cpu_events_multi!,
    cpu_benchmark_threads: result.cpu_benchmark_threads!,
    cpu_total_events: result.cpu_total_events!,
    cpu_total_time: result.cpu_total_time!,
    memory_ops_per_sec: result.memory_ops_per_sec!,
    memory_threads: result.memory_threads!,
    disk_read_mb_per_sec: result.disk_read_mb_per_sec!,
    disk_write_mb_per_sec: result.disk_write_mb_per_sec!,
    ai_tokens_per_second: isFull ? result.ai_tokens_per_second : null,
    ai_time_to_first_token_ms: isFull ? result.ai_time_to_first_token : null,
    ai_model: isFull ? result.ai_model_used : null,
    sysbench_digest: result.sysbench_digest,
    ollama_version: isFull ? result.ollama_version : null,
    client_score: isFull ? result.nomad_score_v2 : null,
    builder_tag: !opts.anonymous && result.builder_tag ? result.builder_tag : null,
  }
}

export type BorealSubmitResponse = {
  success: boolean
  id: string
  score: number | null
  rank: number | null
  total: number | null
}

/** Send one submission. Errors carry the service's message and HTTP status. */
export async function postBorealSubmission(
  baseUrl: string,
  submission: BorealBenchmarkSubmission
): Promise<BorealSubmitResponse> {
  try {
    const response = await axios.post(`${baseUrl}/api/v1/results`, submission, {
      timeout: 30000,
      headers: { 'Content-Type': 'application/json', 'User-Agent': `OpBOREAL/${submission.boreal_version}` },
    })
    return response.data as BorealSubmitResponse
  } catch (error: any) {
    const status = error.response?.status
    if (!error.response) {
      throw new BorealShareError(
        'Could not reach the Op BOREAL benchmark service. Check the internet connection and try again.',
        'benchmark.boreal.unreachable',
        503
      )
    }
    const err = new BorealShareError(
      error.response?.data?.error || error.message || 'Submission failed',
      status === 429 ? 'benchmark.submitRateLimited' : 'benchmark.boreal.rejected',
      status || 502
    )
    throw err
  }
}

export type BorealBenchmarkStats = {
  total: number
  by_type: Record<string, { count: number; median_score: number | null; top_score: number | null }>
}

/** Summary from the service, or null when it can't be reached (offline is normal). */
export async function fetchBorealStats(baseUrl: string): Promise<BorealBenchmarkStats | null> {
  try {
    const response = await axios.get(`${baseUrl}/api/v1/stats`, { timeout: 10000 })
    return response.data as BorealBenchmarkStats
  } catch {
    return null
  }
}

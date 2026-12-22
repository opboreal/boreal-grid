// Op BOREAL Score, computed by the service from the measurements a node sends.
//
// The formula and reference values are Project N.O.M.A.D.'s Score v2
// (admin/app/services/benchmark_service.ts, Apache 2.0), so an Op BOREAL score
// and a NOMAD score for the same machine are the same number. NOMAD's Reference
// Build scores exactly 1000; higher is better and there is no ceiling.
//
// Full benchmarks use all six channels. System benchmarks (Base nodes, which have
// no AI) use the five system channels with their weights scaled up to sum to 1,
// so a system score is also 1000 on the Reference Build. The two are listed
// separately because they are not the same measurement.

export const REFERENCE = Object.freeze({
  ai_tokens_per_second: 13.2,
  cpu_events_multi: 19231,
  cpu_events_single: 2351,
  memory_ops_per_sec: 26862960,
  disk_read_mb_per_sec: 1072,
  disk_write_mb_per_sec: 316,
})

export const WEIGHTS_FULL = Object.freeze({
  ai_tokens_per_second: 0.3,
  cpu_events_multi: 0.25,
  cpu_events_single: 0.1,
  memory_ops_per_sec: 0.1,
  disk_read_mb_per_sec: 0.125,
  disk_write_mb_per_sec: 0.125,
})

const SYSTEM_CHANNELS = Object.keys(WEIGHTS_FULL).filter((k) => k !== 'ai_tokens_per_second')
const SYSTEM_SUM = SYSTEM_CHANNELS.reduce((s, k) => s + WEIGHTS_FULL[k], 0)
export const WEIGHTS_SYSTEM = Object.freeze(
  Object.fromEntries(SYSTEM_CHANNELS.map((k) => [k, WEIGHTS_FULL[k] / SYSTEM_SUM]))
)

function geometric(raws, weights) {
  let logSum = 0
  for (const [channel, weight] of Object.entries(weights)) {
    const raw = raws[channel]
    if (!(typeof raw === 'number' && Number.isFinite(raw) && raw > 0)) {
      throw new Error(`score: ${channel} must be a positive number`)
    }
    logSum += weight * Math.log2(raw / REFERENCE[channel])
  }
  return Math.round(1000 * Math.pow(2, logSum) * 10) / 10
}

/** Score for a validated submission: full or system. */
export function scoreSubmission(sub) {
  return geometric(sub, sub.benchmark_type === 'full' ? WEIGHTS_FULL : WEIGHTS_SYSTEM)
}

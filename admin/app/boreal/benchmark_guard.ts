// Added by Op BOREAL (2026-12-27): keep the benchmark from taking down a small machine.
//
// On 2026-12-27 a benchmark took the 14 GB ThinkPad test box (i7-3740QM, no GPU)
// down: Ubuntu's systemd-oomd ended the desktop session at 65% memory pressure
// while two benchmark runs overlapped in their disk tests. The AI stage, which
// loads llama3.1:8b (~6 GB) on the CPU, would need even more. These are the pure
// decisions, kept free of I/O so they can be unit-tested; BenchmarkService reads
// the numbers and acts on them.

const GIB = 1024 * 1024 * 1024

/**
 * RAM the AI benchmark model needs once loaded: llama3.1:8b Q4 weights (~4.9 GB),
 * its KV cache at the benchmark's 2048-token context (~0.3 GB), compute buffers
 * and some slack.
 */
export const AI_BENCHMARK_MODEL_RAM_BYTES = 6 * GIB

/**
 * Free RAM to leave for the node, Project NOMAD and the desktop while the model runs.
 * 2 GB, not 1: on the 14 GB test laptop (2026-12-27) Ubuntu's systemd-oomd killed
 * the desktop session at 65% memory pressure, which starts well before RAM is full.
 */
export const AI_BENCHMARK_HEADROOM_BYTES = 2 * GIB

/** Machines with less RAM than this never load the model: there is no way it fits. */
export const AI_BENCHMARK_MIN_TOTAL_BYTES = AI_BENCHMARK_MODEL_RAM_BYTES + 3 * GIB

/** CPU temperature (°C) at which the benchmark waits for the machine to cool. */
export const COOL_DOWN_START_C = 85
/** ...and the temperature it waits for before going on. */
export const COOL_DOWN_TARGET_C = 75
/** Still at or above this after waiting: stop the benchmark rather than push on. */
export const TOO_HOT_C = 95
/** Longest a single cool-down wait lasts. */
export const COOL_DOWN_MAX_WAIT_MS = 120_000

export type AiMemoryVerdict =
  | { ok: true }
  | {
      ok: false
      /** `total`: the machine is too small; `available`: too much is in use right now. */
      reason: 'total' | 'available'
      needBytes: number
      haveBytes: number
    }

/**
 * Can this machine load the AI benchmark model without running out of memory?
 *
 * `totalBytes` and `availableBytes` are the host's MemTotal and MemAvailable
 * (systeminformation's `mem().total` / `mem().available`; a container sees the
 * host's /proc/meminfo). Swap does not count: a model that only fits in swap is
 * what freezes the machine. Unknown numbers (0, NaN, negative) never block,
 * because a false "not enough memory" on a big machine is worse than trying.
 *
 * Pass `checkAvailable: false` for the early check, before resident models are
 * unloaded, when only the machine's size is known to be meaningful.
 */
export function aiMemoryVerdict(
  totalBytes: number,
  availableBytes: number,
  options: { checkAvailable?: boolean } = {}
): AiMemoryVerdict {
  const known = (n: number) => Number.isFinite(n) && n > 0

  if (known(totalBytes) && totalBytes < AI_BENCHMARK_MIN_TOTAL_BYTES) {
    return { ok: false, reason: 'total', needBytes: AI_BENCHMARK_MIN_TOTAL_BYTES, haveBytes: totalBytes }
  }

  const need = AI_BENCHMARK_MODEL_RAM_BYTES + AI_BENCHMARK_HEADROOM_BYTES
  if (options.checkAvailable !== false && known(availableBytes) && availableBytes < need) {
    return { ok: false, reason: 'available', needBytes: need, haveBytes: availableBytes }
  }

  return { ok: true }
}

export type ThermalAction = 'go' | 'cool_down' | 'stop'

/**
 * What to do at a stage boundary given the CPU's main temperature in °C.
 * `afterWaiting` is true once a cool-down wait has already run out.
 * Unknown temperatures (no sensor, as in many VMs and some ARM boards) always go.
 */
export function thermalAction(tempC: number | null | undefined, afterWaiting = false): ThermalAction {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC) || tempC <= 0) return 'go'
  if (afterWaiting) return tempC >= TOO_HOT_C ? 'stop' : 'go'
  return tempC >= COOL_DOWN_START_C ? 'cool_down' : 'go'
}

/** True once a cool-down wait can end. */
export function cooledEnough(tempC: number | null | undefined): boolean {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC) || tempC <= 0) return true
  return tempC < COOL_DOWN_TARGET_C
}

/**
 * Memory pressure (Linux PSI, /proc/pressure/memory) at which the AI test is
 * stopped and its model unloaded. Ubuntu's systemd-oomd kills whole parts of the
 * desktop session at 50% for 20 s; stopping well below that keeps the session.
 * `some` = share of time at least one task waited on memory, `full` = all did.
 */
export const PRESSURE_SOME_STOP = 25
export const PRESSURE_FULL_STOP = 10
/** How often the AI stage reads memory pressure. */
export const PRESSURE_POLL_MS = 2000

export interface MemoryPressure {
  someAvg10: number
  fullAvg10: number | null
}

/**
 * Read the avg10 figures out of /proc/pressure/memory, e.g.
 *   some avg10=0.00 avg60=0.00 avg300=0.00 total=0
 *   full avg10=0.00 avg60=0.00 avg300=0.00 total=0
 * Null when the text isn't PSI (older kernels, PSI off).
 */
export function parseMemoryPressure(text: string | null | undefined): MemoryPressure | null {
  if (!text) return null
  const some = /^some\b.*?\bavg10=([0-9.]+)/m.exec(text)
  if (!some) return null
  const full = /^full\b.*?\bavg10=([0-9.]+)/m.exec(text)
  const someAvg10 = Number(some[1])
  if (!Number.isFinite(someAvg10)) return null
  const fullAvg10 = full ? Number(full[1]) : null
  return { someAvg10, fullAvg10: fullAvg10 !== null && Number.isFinite(fullAvg10) ? fullAvg10 : null }
}

/** True when memory pressure is high enough to stop the AI test now. */
export function pressureTooHigh(p: MemoryPressure | null): boolean {
  if (!p) return false
  if (p.someAvg10 >= PRESSURE_SOME_STOP) return true
  return p.fullAvg10 !== null && p.fullAvg10 >= PRESSURE_FULL_STOP
}

/** Bytes as GB with one decimal, for messages ("5.8"). */
export function gb(bytes: number): string {
  return (bytes / GIB).toFixed(1)
}

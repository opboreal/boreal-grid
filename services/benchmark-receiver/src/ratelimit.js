// Fixed-window counters kept in memory only (nothing written to disk or the
// database). Restarting the service resets them, which is acceptable here.
export class RateLimiter {
  constructor(max, windowMs) {
    this.max = max
    this.windowMs = windowMs
    this.counts = new Map()
  }

  /** Count one request for key; false when the key is over its limit. */
  take(key, now = Date.now()) {
    const entry = this.counts.get(key)
    if (!entry || now - entry.start >= this.windowMs) {
      this.counts.set(key, { start: now, n: 1 })
      this.prune(now)
      return true
    }
    if (entry.n >= this.max) return false
    entry.n += 1
    return true
  }

  prune(now) {
    if (this.counts.size < 10000) return
    for (const [k, v] of this.counts) if (now - v.start >= this.windowMs) this.counts.delete(k)
  }
}

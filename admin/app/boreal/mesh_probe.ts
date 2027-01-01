/*
 * Op BOREAL Beacon tile (added by Op BOREAL; not part of upstream NOMAD).
 *
 * Beacon and Relay are a standalone product (services/mesh, ADR 0002) that
 * hooks into Grid. When one runs beside the dashboard, it answers
 * GET /api/info and the home page shows a tile that opens it. The check is
 * quick and cached so the home page never waits on a missing Beacon.
 */

export interface MeshInfo {
  mode: 'beacon' | 'relay'
  port: number
}

const CACHE_MS = 15_000
let cache: { url: string; at: number; value: MeshInfo | null } | null = null

/** Parse Beacon's /api/info answer; null for anything else. */
export function parseMeshInfo(body: unknown): MeshInfo | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  if (b.product !== 'boreal-beacon') return null
  const mode = b.mode === 'relay' ? 'relay' : 'beacon'
  const port = Number(b.port)
  return { mode, port: Number.isInteger(port) && port > 0 && port < 65536 ? port : 1869 }
}

/** Ask a Beacon for its info. Never throws; null when none answers in time. */
export async function probeMesh(
  url: string,
  { timeoutMs = 600, now = Date.now(), fetchImpl = fetch }: { timeoutMs?: number; now?: number; fetchImpl?: typeof fetch } = {}
): Promise<MeshInfo | null> {
  if (!url) return null
  if (cache && cache.url === url && now - cache.at < CACHE_MS) return cache.value
  let value: MeshInfo | null = null
  try {
    const res = await fetchImpl(`${url}/api/info`, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error' })
    if (res.ok) value = parseMeshInfo(await res.json())
  } catch {
    value = null
  }
  cache = { url, at: now, value }
  return value
}

/** For tests. */
export function clearMeshCache() {
  cache = null
}

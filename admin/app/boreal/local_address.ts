/*
 * Op BOREAL (added 2026-12-22): is an address on this node or its local network?
 * Used to warn when the AI assistant is pointed at a host outside the local
 * network, because questions and library passages would then leave the node.
 * Pure, so the browser and the server can both use it. It reads the address
 * only; it can't know where a name really resolves.
 */
const LOCAL_SUFFIXES = ['.local', '.lan', '.home.arpa', '.internal', '.localdomain']

function ipv4Local(host: string): boolean | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return null
  const [a, b] = [Number(m[1]), Number(m[2])]
  if ([a, b, Number(m[3]), Number(m[4])].some((n) => n > 255)) return false
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT range, used by mesh VPNs
  )
}

export function isLocalNetworkAddress(rawUrl: string): boolean {
  let host: string
  try {
    host = new URL(rawUrl.includes('://') ? rawUrl : `http://${rawUrl}`).hostname.toLowerCase()
  } catch {
    return false
  }
  host = host.replace(/^\[|\]$/g, '')
  if (!host) return false
  const v4 = ipv4Local(host)
  if (v4 !== null) return v4
  if (host.includes(':')) {
    return host === '::1' || /^f[cd][0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host)
  }
  if (host === 'localhost' || host === 'host.docker.internal') return true
  if (!host.includes('.')) return true // a bare name such as "ollama" or "aibox"
  return LOCAL_SUFFIXES.some((s) => host.endsWith(s))
}

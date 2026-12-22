/*
 * Op BOREAL update check (added 2026-12-22; not part of upstream NOMAD).
 *
 * Settings > Update reads one small file that Op BOREAL publishes with the
 * catalog (BOREAL_RELEASES_URL, shape in catalog/releases/README.md). The node
 * only reads it: nothing about the node is sent, and nothing is installed. While
 * Op BOREAL is in its test phase, updating is done by hand on the node, following
 * the release notes.
 *
 * Offline is normal for a BOREAL node, so a failed check is reported as "couldn't
 * check" with the time of the last good check, never as "up to date".
 */
import axios from 'axios'
import { isNewerVersion } from '../utils/version.js'

export type BorealRelease = {
  version: string
  released: string | null
  notesUrl: string | null
  summary: { en: string | null; fr: string | null }
}

export type BorealReleaseState = {
  latest: BorealRelease | null
  lastCheckedAt: string | null
  lastCheckFailedAt: string | null
}

const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/
// Release notes may only point at Op BOREAL's own places.
const NOTES_HOSTS = ['opboreal.ca', 'www.opboreal.ca', 'content.opboreal.ca', 'github.com']

function shortText(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, 500) : null
}

/** Check the release file's content. Returns null when it isn't a valid release. Pure. */
export function parseReleaseManifest(data: unknown): BorealRelease | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const d = data as Record<string, unknown>
  const version = typeof d.version === 'string' ? d.version.trim().replace(/^v/, '') : ''
  if (!VERSION.test(version)) return null

  let notesUrl: string | null = null
  if (typeof d.notes_url === 'string') {
    try {
      const u = new URL(d.notes_url)
      const okHost = NOTES_HOSTS.includes(u.hostname)
      const okPath = u.hostname !== 'github.com' || u.pathname.toLowerCase().startsWith('/opboreal/')
      if (u.protocol === 'https:' && okHost && okPath) notesUrl = u.toString()
    } catch {
      notesUrl = null
    }
  }

  let released: string | null = null
  if (typeof d.released === 'string' && !Number.isNaN(Date.parse(d.released))) released = d.released

  const summary = (d.summary && typeof d.summary === 'object' ? d.summary : {}) as Record<string, unknown>
  return {
    version,
    released,
    notesUrl,
    summary: { en: shortText(summary.en), fr: shortText(summary.fr) },
  }
}

/** Fetch and check the release file. Throws when it can't be read or isn't valid. */
export async function fetchLatestRelease(url: string): Promise<BorealRelease> {
  const response = await axios.get(url, { timeout: 8000, headers: { Accept: 'application/json' } })
  const release = parseReleaseManifest(response.data)
  if (!release) throw new Error('The release file is not valid')
  return release
}

export function isUpdateAvailable(latest: BorealRelease | null, currentVersion: string): boolean {
  if (!latest || !currentVersion || currentVersion === 'dev') return false
  return isNewerVersion(latest.version, currentVersion.trim())
}

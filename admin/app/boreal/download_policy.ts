/*
 * Safety checks on curated pack downloads (added by Op BOREAL, 2026-12-22).
 *
 * The catalog is a list of links that every node follows. Two checks keep a
 * wrong or swapped link from installing something else:
 *
 * 1. Allowed download sites. A pack from the catalog downloads only from a site
 *    on the node's list (default download.kiwix.org and content.opboreal.ca,
 *    changeable in Settings > Advanced). The check is on the catalog's link;
 *    Kiwix then redirects to its mirrors, which the checksum below covers.
 * 2. Checksums. A catalog entry may carry `sha256`. The finished file is hashed
 *    before it replaces anything, and a file that doesn't match is deleted.
 *
 * Manual downloads (a link the owner typed, the world basemap) are the owner's
 * own choice and are not limited by the site list.
 *
 * Pure functions only, so they run in unit tests; the saved list is read in
 * app/boreal/download_sites.ts.
 */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'

/** One allowed site: a host (https only) or an exact origin (any scheme, for a local mirror). */
export type AllowedSite = { kind: 'host'; host: string } | { kind: 'origin'; origin: string }

/** A catalog download pointed at a site that isn't on the node's list. */
export class DownloadSiteNotAllowedError extends Error {
  constructor(
    message: string,
    readonly host: string
  ) {
    super(message)
    this.name = 'DownloadSiteNotAllowedError'
  }
}

/** A finished download whose SHA-256 differs from the catalog's. */
export class ChecksumMismatchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ChecksumMismatchError'
  }
}

const HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/

/**
 * Parse one entry. Returns null when it is neither a host name nor an http(s)
 * origin. A host may be written with `https://` and a trailing slash.
 */
export function parseAllowedSite(entry: string): AllowedSite | null {
  const text = entry.trim().toLowerCase().replace(/\/+$/, '')
  if (!text) return null
  if (/^https?:\/\//.test(text)) {
    let url: URL
    try {
      url = new URL(text)
    } catch {
      return null
    }
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return null
    // https://host with no port is the same as the bare host.
    if (url.protocol === 'https:' && !url.port) return { kind: 'host', host: url.hostname }
    return { kind: 'origin', origin: url.origin }
  }
  return HOST_RE.test(text) ? { kind: 'host', host: text } : null
}

/** Split a saved or configured list (commas, spaces or new lines). */
export function splitSiteList(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Entries that can't be parsed; empty when the whole list is valid. */
export function invalidSiteEntries(text: string): string[] {
  return splitSiteList(text).filter((e) => parseAllowedSite(e) === null)
}

/** Parse a list, dropping entries that can't be parsed and repeats. */
export function parseSiteList(text: string): AllowedSite[] {
  const seen = new Set<string>()
  const out: AllowedSite[] = []
  for (const entry of splitSiteList(text)) {
    const site = parseAllowedSite(entry)
    if (!site) continue
    const key = site.kind === 'host' ? site.host : site.origin
    if (seen.has(key)) continue
    seen.add(key)
    out.push(site)
  }
  return out
}

/** The list written back in its plain form, one entry per line. */
export function formatSiteList(sites: AllowedSite[]): string {
  return sites.map((s) => (s.kind === 'host' ? s.host : s.origin)).join('\n')
}

/** True when `url` points at a site on the list. */
export function isAllowedDownloadUrl(url: string, sites: AllowedSite[]): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.username || parsed.password) return false
  const host = parsed.hostname.toLowerCase()
  return sites.some((site) =>
    site.kind === 'host'
      ? parsed.protocol === 'https:' && !parsed.port && host === site.host
      : parsed.origin.toLowerCase() === site.origin
  )
}

/** Host part of a URL for messages, or the raw text when it isn't a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/** A catalog checksum in lower case, or undefined when absent or malformed. */
export function normaliseSha256(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const v = value.trim().toLowerCase()
  return /^[0-9a-f]{64}$/.test(v) ? v : undefined
}

/** SHA-256 of a file, read as a stream so a 100 GB pack doesn't fill memory. */
export function sha256OfFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('error', reject)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

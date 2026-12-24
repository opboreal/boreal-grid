/*
 * Where the dashboard reads the catalog from (added by Op BOREAL, 2026-12-22).
 *
 * Nodes read the published catalog at BOREAL_CATALOG_URL (by default
 * https://content.opboreal.ca/catalog), so curated content updates reach them
 * without a `git pull`. When that copy can't be fetched (offline node, host
 * down) or fails its checks (not JSON, wrong shape), the copy at
 * BOREAL_CATALOG_FALLBACK_URL is used instead: on a bench node, the catalog that
 * ships with the install, served by the `catalog` container.
 *
 * Callers still keep their own last-good cache (collection_manifests), so a node
 * with neither copy reachable carries on with what it fetched last.
 *
 * Format: today's catalog files stay at `<base>/<lang>/<file>.json`. If the
 * format ever changes in a way older dashboards can't read, publish it under a
 * new base such as `/catalog/v2/` and point new dashboards there, so nodes that
 * haven't updated keep reading the old address.
 */
import axios from 'axios'
import { BOREAL_CATALOG_FALLBACK_URL, BOREAL_CATALOG_URL } from './config.js'

export type CatalogSource = 'primary' | 'fallback'

export interface CatalogFetchResult<T> {
  data: T
  source: CatalogSource
  url: string
}

type Getter = (url: string) => Promise<unknown>
type Warn = (message: string) => void

// The logger is loaded on first use so this module also runs outside the app (unit tests).
const defaultWarn: Warn = (message) => {
  import('@adonisjs/core/services/logger')
    .then(({ default: logger }) => logger.warn(message))
    .catch(() => console.warn(message))
}

const defaultGetter: Getter = async (url) => {
  const response = await axios.get(url, { timeout: 15000, responseType: 'json' })
  return response.data
}

/** Base addresses to try, in order. The fallback is skipped when unset or identical. */
export function catalogBases(
  primary: string = BOREAL_CATALOG_URL,
  fallback: string = BOREAL_CATALOG_FALLBACK_URL
): { url: string; source: CatalogSource }[] {
  const bases: { url: string; source: CatalogSource }[] = [{ url: primary, source: 'primary' }]
  if (fallback && fallback !== primary) bases.push({ url: fallback, source: 'fallback' })
  return bases
}

/**
 * Fetch one catalog file (path relative to the catalog base, e.g. `en/maps.json`)
 * from the published copy, else from the fallback. `check` receives the parsed
 * body and must return the value to use or throw; a throw counts as an invalid
 * file and moves on to the next copy. Throws when no copy passes.
 */
export async function fetchCatalogFile<T>(
  relativePath: string,
  check: (data: unknown) => T | Promise<T>,
  options: { bases?: { url: string; source: CatalogSource }[]; get?: Getter; warn?: Warn } = {}
): Promise<CatalogFetchResult<T>> {
  const bases = options.bases ?? catalogBases()
  const get = options.get ?? defaultGetter
  const warn = options.warn ?? defaultWarn
  const path = relativePath.replace(/^\/+/, '')
  const problems: string[] = []

  for (const base of bases) {
    const url = `${base.url}/${path}`
    try {
      const raw = await get(url)
      // A host that answers with an HTML error page parses as a string, not JSON.
      if (raw === null || typeof raw !== 'object') throw new Error('not a JSON document')
      const data = await check(raw)
      if (base.source === 'fallback') {
        warn(`[catalog] Using the catalog that ships with this node for ${path}`)
      }
      return { data, source: base.source, url }
    } catch (error: any) {
      const first = Array.isArray(error?.messages) ? error.messages[0] : null
      const reason = first
        ? `failed the catalog checks (${first.field}: ${first.message})`
        : error?.message || String(error)
      problems.push(`${url}: ${reason}`)
      warn(`[catalog] Could not use ${url}: ${reason}`)
    }
  }

  throw new Error(`No usable catalog copy for ${path} (${problems.join('; ')})`)
}

/*
 * BOREAL settings (added by Op BOREAL; not part of upstream NOMAD).
 *
 * Everything BOREAL-specific that NOMAD hard-codes lives here, so upstream
 * merges touch as few NOMAD files as possible. Values come from the
 * environment so a bench, a Pi and a field node use the same image.
 */

function envString(name: string, fallback: string): string {
  const value = process.env[name]?.trim()
  return value ? value : fallback
}

function envBool(name: string, fallback: boolean): boolean {
  const value = process.env[name]?.trim().toLowerCase()
  if (value === undefined || value === '') return fallback
  return value === '1' || value === 'true' || value === 'yes'
}

/** Base address of the BOREAL catalog (the repository's `catalog/` folder, published). */
export const BOREAL_CATALOG_URL = envString(
  'BOREAL_CATALOG_URL',
  'https://content.opboreal.ca/catalog'
).replace(/\/+$/, '')

/**
 * Catalog copy used when the one at BOREAL_CATALOG_URL can't be fetched or fails
 * its checks (offline node, host down, broken file). On a bench node this is the
 * copy that ships with the install, served by the `catalog` container. Empty
 * means no fallback: the dashboard keeps its last good cached copy, as before.
 * (app/boreal/catalog_source.ts)
 */
export const BOREAL_CATALOG_FALLBACK_URL = envString('BOREAL_CATALOG_FALLBACK_URL', '').replace(
  /\/+$/,
  ''
)

/**
 * Sites that curated packs may be downloaded from, before the node's owner
 * changes the list in Settings > Advanced (app/boreal/download_policy.ts).
 * Comma-separated: a host name allows https links to that host only; a full
 * origin (`http://192.168.1.20:8080`) allows that exact origin, for a local mirror.
 */
export const BOREAL_ALLOWED_DOWNLOAD_SITES = envString(
  'BOREAL_ALLOWED_DOWNLOAD_SITES',
  'download.kiwix.org,content.opboreal.ca'
)

// BOREAL_CATALOG_LOCALE is retired (ADR 0006): which catalog the node offers now
// follows its default language, and names follow each person's interface language
// (app/boreal/catalog_i18n.ts). An old BOREAL_CATALOG_LOCALE is still read as the
// node default when nothing else sets one (app/boreal/i18n.ts).

/**
 * Listing of published map packs, in the same shape as GitHub's contents API
 * (an array of `{ name, download_url, size }`), which NOMAD's update check reads.
 */
export const BOREAL_MAP_LISTING_URL = envString(
  'BOREAL_MAP_LISTING_URL',
  `${BOREAL_CATALOG_URL}/maps/index.json`
)

/** True when BOREAL_MAP_LISTING_URL was set on its own (then it has no fallback). */
export const BOREAL_MAP_LISTING_URL_SET = Boolean(process.env.BOREAL_MAP_LISTING_URL?.trim())

/** Show packs whose catalog status is `to-build` (default: hide them). */
export const BOREAL_SHOW_UNBUILT = envBool('BOREAL_SHOW_UNBUILT', false)

/**
 * NOMAD's self-update reads Crosstalk's GitHub releases and pulls Crosstalk's
 * image, which would replace BOREAL with NOMAD. Off unless a BOREAL release
 * channel is set up and this is switched on deliberately.
 */
export const BOREAL_UPSTREAM_UPDATES = envBool('BOREAL_UPSTREAM_UPDATES', false)

/*
 * Op BOREAL's own services (added 2026-12-22). Every address below can be
 * pointed elsewhere, or at a bench catalog, through the environment.
 */

/**
 * Op BOREAL benchmark service. Results go here only when the node's owner has
 * switched sharing on and pressed Share for a result (app/boreal/benchmark_share.ts).
 */
export const BOREAL_BENCHMARK_URL = envString(
  'BOREAL_BENCHMARK_URL',
  'https://benchmarks.opboreal.ca'
).replace(/\/+$/, '')

/**
 * Hidden switch: also offer sharing to Project NOMAD's community
 * leaderboard. Off until Op BOREAL and NOMAD agree that BOREAL results belong there.
 */
export const BOREAL_NOMAD_LEADERBOARD = envBool('BOREAL_NOMAD_LEADERBOARD', false)

/**
 * Op BOREAL release file read by Settings > Update (shape: catalog/releases/README.md).
 * Always the published copy by default, even on a bench whose catalog is local,
 * because a local copy would only ever report the checkout's own version.
 */
export const BOREAL_RELEASES_URL = envString(
  'BOREAL_RELEASES_URL',
  'https://content.opboreal.ca/catalog/releases/latest.json'
)

/** AI model list offered in Settings > Models (shape: catalog/ai/README.md). */
export const BOREAL_MODELS_URL = envString('BOREAL_MODELS_URL', `${BOREAL_CATALOG_URL}/ai/models.json`)

/** True when BOREAL_MODELS_URL was set on its own (then it has no fallback). */
export const BOREAL_MODELS_URL_SET = Boolean(process.env.BOREAL_MODELS_URL?.trim())

/** Public page that lists shared benchmark results. */
export const BOREAL_BENCHMARK_PAGE_URL = envString(
  'BOREAL_BENCHMARK_PAGE_URL',
  'https://opboreal.ca/benchmarks/'
)

/**
 * Op BOREAL Beacon or Relay on this machine (services/mesh, ADR 0002). The
 * dashboard asks it for /api/info and shows a tile when it answers. The
 * default reaches a Beacon started with services/mesh/up.sh on the same host;
 * empty turns the check off. (app/boreal/mesh_probe.ts)
 */
export const BOREAL_MESH_URL = envString('BOREAL_MESH_URL', 'http://host.docker.internal:1869').replace(
  /\/+$/,
  ''
)

/*
 * Catalog names in the interface language (added by Op BOREAL; ADR 0006, decision 5).
 *
 * The BOREAL catalog publishes the same packs in `catalog/en/` and `catalog/fr/`;
 * only names and descriptions differ, apart from the main Wikipedia list and the
 * "second-language Wikipedia" category, which are mirror images of each other.
 *
 * - Which packs the node offers (the "base" catalog) follows the node's default
 *   language, so a French node offers French Wikipedia as its main Wikipedia.
 * - What each person reads follows their own interface language: after NOMAD's
 *   code has worked out install status from the base catalog, names and
 *   descriptions are swapped for the matching entries (same slug or id) of the
 *   catalog in the person's language. Entries with no match keep the base text.
 * - Each language's catalog file is cached in `collection_manifests` under
 *   `<type>@<code>` so names still switch offline.
 * - A language with no catalog folder (BOREAL_CATALOG_LOCALES, default "en,fr")
 *   uses English.
 */
import logger from '@adonisjs/core/services/logger'
import { DateTime } from 'luxon'
import CollectionManifest from '#models/collection_manifest'
import { fetchCatalogFile } from './catalog_source.js'
import { nodeDefaultLocale } from './i18n.js'
import { overlayCategories, overlayCollections } from './catalog_overlay.js'
import type {
  CategoryWithStatus,
  CollectionWithStatus,
  MapsSpec,
  ZimCategoriesSpec,
} from '../../types/collections.js'

type CatalogFile = 'kiwix-categories' | 'maps' | 'wikipedia'
type OverlayType = 'zim_categories' | 'maps'

const FILE_FOR: Record<OverlayType, CatalogFile> = {
  zim_categories: 'kiwix-categories',
  maps: 'maps',
}

const CATALOG_LOCALES = (process.env.BOREAL_CATALOG_LOCALES || 'en,fr')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

/** The catalog folder to use for an interface language. */
export function catalogLocale(code: string): string {
  if (CATALOG_LOCALES.includes(code)) return code
  const base = code.split('-')[0]
  return CATALOG_LOCALES.includes(base) ? base : 'en'
}

/** Path of a catalog file, relative to the catalog base (app/boreal/catalog_source.ts). */
function filePath(file: CatalogFile, locale: string): string {
  return `${catalogLocale(locale)}/${file}.json`
}

/**
 * Path of the catalog file the node offers packs from (node default language),
 * relative to the catalog base. Fetch it with fetchCatalogFile, which falls back
 * to the copy that ships with the node.
 */
export async function baseCatalogPath(file: CatalogFile): Promise<string> {
  return filePath(file, await nodeDefaultLocale())
}

const memory = new Map<string, { spec: any; at: number }>()
const MEMORY_MS = 10 * 60 * 1000

function cacheKey(type: OverlayType, locale: string) {
  return `${type}@${catalogLocale(locale)}`
}

/** Fetch one language's catalog file and cache it. Returns false if it could not be fetched. */
export async function refreshOverlay(type: OverlayType, locale: string): Promise<boolean> {
  const key = cacheKey(type, locale)
  try {
    const { data } = await fetchCatalogFile<any>(filePath(FILE_FOR[type], locale), (body: any) => {
      const list = type === 'zim_categories' ? body?.categories : body?.collections
      if (!Array.isArray(list)) throw new Error('unexpected catalog shape')
      return body
    })
    const row = await CollectionManifest.find(key as any)
    if (row) {
      row.spec_version = String(data.spec_version ?? '')
      row.spec_data = data
      row.fetched_at = DateTime.now()
      await row.save()
    } else {
      await CollectionManifest.create({
        type: key as any,
        spec_version: String(data.spec_version ?? ''),
        spec_data: data,
        fetched_at: DateTime.now(),
      })
    }
    memory.set(key, { spec: data, at: Date.now() })
    return true
  } catch (error: any) {
    logger.warn(`[catalog_i18n] Could not fetch ${key}: ${error?.message || error}`)
    return false
  }
}

/** Refresh every language's names (called with NOMAD's own catalog refresh). */
export async function refreshAllOverlays(): Promise<void> {
  await Promise.all(
    CATALOG_LOCALES.flatMap((l) => [refreshOverlay('zim_categories', l), refreshOverlay('maps', l)])
  )
}

async function overlay<T>(type: OverlayType, locale: string): Promise<T | null> {
  const key = cacheKey(type, locale)
  const hit = memory.get(key)
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.spec as T
  const row = await CollectionManifest.find(key as any).catch(() => null)
  if (row) {
    memory.set(key, { spec: row.spec_data, at: Date.now() })
    return row.spec_data as T
  }
  // Never fetched: try once now (online nodes), else keep the base text.
  if (await refreshOverlay(type, locale)) return memory.get(key)!.spec as T
  return null
}

/** Kiwix categories with names, tiers and pack titles in `locale`. */
export async function localizeCategories(
  list: CategoryWithStatus[],
  locale: string
): Promise<CategoryWithStatus[]> {
  const spec = await overlay<ZimCategoriesSpec>('zim_categories', locale)
  return spec?.categories ? overlayCategories(list, spec) : list
}

/** Map collections with names and pack titles in `locale`. */
export async function localizeCollections(
  list: CollectionWithStatus[],
  locale: string
): Promise<CollectionWithStatus[]> {
  const spec = await overlay<MapsSpec>('maps', locale)
  return spec?.collections ? overlayCollections(list, spec) : list
}

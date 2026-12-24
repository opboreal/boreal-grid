/*
 * The node's list of allowed download sites (added by Op BOREAL, 2026-12-22).
 * The owner's list from Settings > Advanced when saved, else
 * BOREAL_ALLOWED_DOWNLOAD_SITES, else download.kiwix.org and content.opboreal.ca.
 * The checks themselves are in app/boreal/download_policy.ts.
 */
import KVStore from '#models/kv_store'
import { BOREAL_ALLOWED_DOWNLOAD_SITES } from './config.js'
import { formatSiteList, parseSiteList, type AllowedSite } from './download_policy.js'

/** The default list, before the owner changes it. */
export function defaultAllowedSites(): AllowedSite[] {
  return parseSiteList(BOREAL_ALLOWED_DOWNLOAD_SITES)
}

/** The list in force now. A saved list that parses to nothing falls back to the default. */
export async function getAllowedDownloadSites(): Promise<AllowedSite[]> {
  const saved = await KVStore.getValue('content.allowedDownloadSites').catch(() => null)
  const sites = typeof saved === 'string' ? parseSiteList(saved) : []
  return sites.length > 0 ? sites : defaultAllowedSites()
}

/** Both lists as text, for Settings > Advanced. */
export async function allowedSitesForSettings(): Promise<{ current: string; defaults: string; custom: boolean }> {
  const saved = await KVStore.getValue('content.allowedDownloadSites').catch(() => null)
  const custom = typeof saved === 'string' && parseSiteList(saved).length > 0
  return {
    current: formatSiteList(await getAllowedDownloadSites()),
    defaults: formatSiteList(defaultAllowedSites()),
    custom,
  }
}

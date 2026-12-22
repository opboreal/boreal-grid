/*
 * BOREAL catalog filtering (added by Op BOREAL; not part of upstream NOMAD).
 *
 * BOREAL catalog entries carry a `boreal.status`: `ready`, `verify` or
 * `to-build`. A `to-build` pack has no file yet, so it is hidden unless
 * BOREAL_SHOW_UNBUILT is on. Categories and map collections left empty are
 * hidden too.
 */
import { BOREAL_SHOW_UNBUILT } from './config.js'

type WithBoreal = { boreal?: { status?: string } }

export function isInstallable(resource: WithBoreal): boolean {
  return BOREAL_SHOW_UNBUILT || resource?.boreal?.status !== 'to-build'
}

export function filterSpec<T>(type: string, spec: T): T {
  if (BOREAL_SHOW_UNBUILT || !spec || typeof spec !== 'object') return spec
  const data: any = spec

  if (type === 'zim_categories' && Array.isArray(data.categories)) {
    const categories = data.categories
      .map((category: any) => ({
        ...category,
        tiers: (category.tiers ?? []).map((tier: any) => ({
          ...tier,
          resources: (tier.resources ?? []).filter(isInstallable),
        })),
      }))
      .filter((category: any) =>
        category.tiers.some((tier: any) => tier.resources.length > 0)
      )
    return { ...data, categories }
  }

  if (type === 'maps' && Array.isArray(data.collections)) {
    const collections = data.collections
      .map((collection: any) => ({
        ...collection,
        resources: (collection.resources ?? []).filter(isInstallable),
      }))
      .filter((collection: any) => collection.resources.length > 0)
    return { ...data, collections }
  }

  if (type === 'wikipedia' && Array.isArray(data.options)) {
    return { ...data, options: data.options.filter(isInstallable) }
  }

  return spec
}

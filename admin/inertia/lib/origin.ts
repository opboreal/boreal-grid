/*
 * Where a catalog pack comes from (added by Op BOREAL).
 * A catalog entry marks Canadian content with `boreal.origin: "CA"`; a category
 * or map collection can also carry `origin: "CA"` itself. Used for the maple
 * leaf badge and the "Canadian sources only" filter.
 */
import type { SpecCategory, SpecCollection, SpecResource, SpecTier } from '../../types/collections.js'

export const CANADA = 'CA'

export function isCanadianResource(resource: Pick<SpecResource, 'boreal'> | null | undefined): boolean {
  return resource?.boreal?.origin?.toUpperCase() === CANADA
}

export function isCanadianCategory(category: SpecCategory | null | undefined): boolean {
  if (!category) return false
  if (category.origin?.toUpperCase() === CANADA) return true
  return category.tiers.some((tier: SpecTier) => tier.resources.some(isCanadianResource))
}

export function isCanadianCollection(collection: SpecCollection | null | undefined): boolean {
  if (!collection) return false
  if (collection.origin?.toUpperCase() === CANADA) return true
  return collection.resources.some((r: SpecResource) => isCanadianResource(r))
}

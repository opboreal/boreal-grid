// Added by Op BOREAL (ADR 0006): pure helpers for catalog names in another language.
// No app imports, so unit tests can load it without a booted app.
import type {
  CategoryWithStatus,
  CollectionWithStatus,
  MapsSpec,
  ZimCategoriesSpec,
} from '../../types/collections.js'

function swap<T extends Record<string, any>>(target: T, source: Record<string, any> | undefined, fields: string[]): T {
  if (!source) return target
  const out: Record<string, any> = { ...target }
  for (const f of fields) if (typeof source[f] === 'string' && source[f]) out[f] = source[f]
  return out as T
}

/** Swap category, tier and pack names for those in `spec` (matched by slug and id). */
export function overlayCategories(list: CategoryWithStatus[], spec: ZimCategoriesSpec): CategoryWithStatus[] {
  const cats = new Map(spec.categories.map((c) => [c.slug, c]))
  const tiers = new Map(spec.categories.flatMap((c) => c.tiers.map((t) => [t.slug, t] as const)))
  const res = new Map(
    spec.categories.flatMap((c) => c.tiers.flatMap((t) => t.resources.map((r) => [r.id, r] as const)))
  )
  return list.map((cat) => ({
    ...swap(cat, cats.get(cat.slug), ['name', 'description']),
    tiers: cat.tiers.map((tier) => ({
      ...swap(tier, tiers.get(tier.slug), ['name', 'description']),
      resources: tier.resources.map((r) => swap(r, res.get(r.id), ['title', 'description'])),
    })),
  }))
}

/** Swap collection and pack names for those in `spec` (matched by slug and id). */
export function overlayCollections(list: CollectionWithStatus[], spec: MapsSpec): CollectionWithStatus[] {
  const cols = new Map(spec.collections.map((c) => [c.slug, c]))
  const res = new Map(spec.collections.flatMap((c) => c.resources.map((r) => [r.id, r] as const)))
  return list.map((col) => ({
    ...swap(col, cols.get(col.slug), ['name', 'description']),
    resources: col.resources.map((r) => swap(r, res.get(r.id), ['title', 'description'])),
  }))
}

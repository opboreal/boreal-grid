/*
 * Places layers on the map: pure helpers (added by Op BOREAL, 2026-12-23).
 * Kept free of React and browser APIs so tests/unit can run them under Node.
 */

export const PLACE_KIND_ORDER = [
  'hospital',
  'clinic',
  'pharmacy',
  'care-home',
  'aed',
  'fire',
  'police',
  'shelter',
  'community',
  'water',
  'fuel',
  'phone',
] as const
export type PlaceKind = (typeof PLACE_KIND_ORDER)[number]

export const PLACE_COLOURS: Record<PlaceKind, string> = {
  'hospital': '#C7433C',
  'clinic': '#E07A5F',
  'pharmacy': '#2E8B57',
  'care-home': '#8D6E63',
  'aed': '#D81B60',
  'fire': '#D35400',
  'police': '#2B6F98',
  'shelter': '#6A4C93',
  'community': '#8E7CC3',
  'water': '#1E88E5',
  'fuel': '#5F6368',
  'phone': '#C9A227',
}

export type PlaceProperties = {
  id: string
  name: string
  kind: PlaceKind
  address?: string
  city?: string
  province?: string
  postal?: string
  phone?: string
  opening_hours?: string
  emergency?: boolean
}

export type PlaceFeature = {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: PlaceProperties
}

export type Place = PlaceProperties & { lon: number; lat: number; layerId: string }

/** Great-circle distance in kilometres. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function toPlaces(layerId: string, features: PlaceFeature[]): Place[] {
  const out: Place[] = []
  for (const f of features) {
    const [lon, lat] = f.geometry?.coordinates ?? []
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue
    out.push({ ...f.properties, lon, lat, layerId })
  }
  return out
}

/**
 * The nearest places of the given kinds to a point, closest first. A place that
 * appears in two layers (same name within 300 m) is listed once.
 */
export function nearestPlaces(
  places: Place[],
  from: { lat: number; lon: number },
  kinds: readonly PlaceKind[],
  count = 3
): { place: Place; km: number }[] {
  const scored = places
    .filter((p) => kinds.includes(p.kind))
    .map((place) => ({ place, km: distanceKm(from.lat, from.lon, place.lat, place.lon) }))
    .sort((a, b) => a.km - b.km)
  const out: { place: Place; km: number }[] = []
  for (const item of scored) {
    const dup = out.some(
      (o) =>
        o.place.name.trim().toLowerCase() === item.place.name.trim().toLowerCase() &&
        distanceKm(o.place.lat, o.place.lon, item.place.lat, item.place.lon) < 0.3
    )
    if (!dup) out.push(item)
    if (out.length >= count) break
  }
  return out
}

export function foldText(text: string | undefined): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Places whose name, town or postal code contains every word of the query. */
export function searchPlaces(places: Place[], query: string, limit = 8): Place[] {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits: Place[] = []
  for (const p of places) {
    if (!p.name) continue
    const hay = `${foldText(p.name)} ${foldText(p.city)} ${foldText(p.postal).replace(/\s+/g, '')}`
    if (words.every((w) => hay.includes(w))) {
      hits.push(p)
      if (hits.length >= limit * 4) break
    }
  }
  const rank = (p: Place) => (p.kind === 'hospital' ? 0 : p.kind === 'clinic' ? 1 : 2)
  return hits.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, limit)
}

/*
 * Places layers for the map (added by Op BOREAL, 2026-12-23).
 *
 * A Places layer is a GeoJSON file of points (hospitals, clinics, pharmacies,
 * fire halls, water points and so on) drawn over the offline map. Layers are
 * built by content-build/health-facilities and content-build/osm-places, listed
 * in the catalog file `places.json`, downloaded from an allowed site, checked
 * (checksum when the catalog gives one, then the file's shape) and kept in
 * storage/maps/places/<id>.geojson.
 */
import axios from 'axios'
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, readdir, rename, stat, unlink } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import vine from '@vinejs/vine'

import { fetchCatalogFile } from './catalog_source.js'
import {
  ChecksumMismatchError,
  DownloadSiteNotAllowedError,
  hostOf,
  isAllowedDownloadUrl,
  normaliseSha256,
  sha256OfFile,
  type AllowedSite,
} from './download_policy.js'

export const PLACE_KINDS = [
  'hospital',
  'clinic',
  'care-home',
  'pharmacy',
  'fire',
  'police',
  'aed',
  'shelter',
  'community',
  'water',
  'fuel',
  'phone',
] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export const MAX_PLACES_FILE_BYTES = 200 * 1024 * 1024
const MAX_FEATURES = 500_000
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,63}$/

export type Bilingual = { en: string; fr: string }

export type PlacesHeader = {
  id: string
  title: Bilingual
  source: string
  licence: string
  attribution: Bilingual
  data_date: string
  built?: string
  origin?: string
}

export type PlacesSummary = PlacesHeader & {
  count: number
  kinds: Partial<Record<PlaceKind, number>>
  size_bytes: number
}

export class InvalidPlacesFileError extends Error {
  constructor(message: string) {
    super(`Not a usable Places layer: ${message}`)
    this.name = 'InvalidPlacesFileError'
  }
}

function bilingual(value: unknown, field: string): Bilingual {
  const v = value as any
  if (!v || typeof v.en !== 'string' || typeof v.fr !== 'string') {
    throw new InvalidPlacesFileError(`${field} needs English and French text`)
  }
  return { en: v.en.slice(0, 200), fr: v.fr.slice(0, 200) }
}

/**
 * Check a parsed Places file and summarise it. Throws InvalidPlacesFileError
 * when it isn't a FeatureCollection of points with known kinds.
 */
export function validatePlacesData(data: unknown, sizeBytes = 0): PlacesSummary {
  const d = data as any
  if (!d || d.type !== 'FeatureCollection' || !Array.isArray(d.features)) {
    throw new InvalidPlacesFileError('expected a GeoJSON FeatureCollection')
  }
  const h = d.boreal
  if (!h || typeof h.id !== 'string' || !ID_PATTERN.test(h.id)) {
    throw new InvalidPlacesFileError('missing or malformed boreal.id')
  }
  if (d.features.length > MAX_FEATURES) {
    throw new InvalidPlacesFileError(`more than ${MAX_FEATURES} places`)
  }
  const header: PlacesHeader = {
    id: h.id,
    title: bilingual(h.title, 'boreal.title'),
    source: String(h.source ?? '').slice(0, 300),
    licence: String(h.licence ?? '').slice(0, 60),
    attribution: bilingual(h.attribution, 'boreal.attribution'),
    data_date: String(h.data_date ?? '').slice(0, 30),
    built: h.built ? String(h.built).slice(0, 30) : undefined,
    origin: typeof h.origin === 'string' ? h.origin.slice(0, 2).toUpperCase() : undefined,
  }
  if (!header.licence || !header.attribution.en) {
    throw new InvalidPlacesFileError('a Places layer must name its licence and credit line')
  }

  const kinds: Partial<Record<PlaceKind, number>> = {}
  d.features.forEach((f: any, i: number) => {
    const coords = f?.geometry?.coordinates
    if (f?.type !== 'Feature' || f?.geometry?.type !== 'Point' || !Array.isArray(coords)) {
      throw new InvalidPlacesFileError(`feature ${i} is not a point`)
    }
    const [lon, lat] = coords
    if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < -180 || lon > 180 || lat < -90 || lat > 90) {
      throw new InvalidPlacesFileError(`feature ${i} has coordinates outside the map`)
    }
    const kind = f?.properties?.kind
    if (!PLACE_KINDS.includes(kind)) {
      throw new InvalidPlacesFileError(`feature ${i} has an unknown kind ${JSON.stringify(kind)}`)
    }
    kinds[kind as PlaceKind] = (kinds[kind as PlaceKind] ?? 0) + 1
  })

  return { ...header, count: d.features.length, kinds, size_bytes: sizeBytes }
}

// ------------------------------------------------------------------ catalog

const bilingualSchema = vine.object({ en: vine.string(), fr: vine.string() })

export const placesCatalogSchema = vine.object({
  spec_version: vine.string(),
  layers: vine.array(
    vine.object({
      id: vine.string().regex(ID_PATTERN),
      version: vine.string(),
      title: bilingualSchema,
      description: bilingualSchema,
      url: vine.string().url(),
      size_mb: vine.number().min(0),
      sha256: vine.string().trim().regex(/^[0-9a-fA-F]{64}$/).optional(),
      kinds: vine.array(vine.enum(PLACE_KINDS)).optional(),
      license: vine.object({
        id: vine.string(),
        name: vine.string(),
        url: vine.string().url().optional(),
        commercial_use: vine.boolean(),
        attribution: vine.string(),
        conditions: vine.string().optional(),
      }),
      boreal: vine.object({
        status: vine.enum(['ready', 'verify', 'to-build']),
        licence_checked: vine.string().optional(),
        bundle: vine.enum(['kit', 'download-only']).optional(),
        notes: vine.string().optional(),
        origin: vine.string().fixedLength(2).optional(),
      }),
    })
  ),
})

export type PlacesCatalogEntry = {
  id: string
  version: string
  title: Bilingual
  description: Bilingual
  url: string
  size_mb: number
  sha256?: string
  kinds?: PlaceKind[]
  license: { id: string; name: string; url?: string; commercial_use: boolean; attribution: string; conditions?: string }
  boreal: { status: 'ready' | 'verify' | 'to-build'; licence_checked?: string; bundle?: string; notes?: string; origin?: string }
}

const placesCatalogValidator = vine.compile(placesCatalogSchema)

export async function fetchPlacesCatalog(showUnbuilt = false): Promise<PlacesCatalogEntry[]> {
  const result = await fetchCatalogFile('places.json', (data) => placesCatalogValidator.validate(data))
  return (result.data.layers as PlacesCatalogEntry[]).filter(
    (layer) => showUnbuilt || layer.boreal.status !== 'to-build'
  )
}

// ------------------------------------------------------------------ storage

export function placesDir(base: string = process.cwd()): string {
  return join(base, 'storage', 'maps', 'places')
}

/** Path of an installed layer, or null for an id that could escape the folder. */
export function layerPath(id: string, dir: string = placesDir()): string | null {
  if (!ID_PATTERN.test(id)) return null
  const root = resolve(dir)
  const file = resolve(join(root, `${id}.geojson`))
  return file.startsWith(root + sep) ? file : null
}

const summaryCache = new Map<string, { mtimeMs: number; summary: PlacesSummary }>()

export async function listInstalledLayers(dir: string = placesDir()): Promise<PlacesSummary[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const out: PlacesSummary[] = []
  for (const name of names.filter((n) => n.endsWith('.geojson')).sort()) {
    const file = join(dir, name)
    try {
      const info = await stat(file)
      const cached = summaryCache.get(file)
      if (cached && cached.mtimeMs === info.mtimeMs) {
        out.push(cached.summary)
        continue
      }
      const summary = validatePlacesData(JSON.parse(await readFile(file, 'utf8')), info.size)
      if (`${summary.id}.geojson` !== name) continue // a renamed file: ignore rather than guess
      summaryCache.set(file, { mtimeMs: info.mtimeMs, summary })
      out.push(summary)
    } catch {
      // A broken file is skipped; the map still loads the others.
    }
  }
  return out
}

export async function removeLayer(id: string, dir: string = placesDir()): Promise<boolean> {
  const file = layerPath(id, dir)
  if (!file) return false
  try {
    await unlink(file)
    summaryCache.delete(file)
    return true
  } catch {
    return false
  }
}

type Downloader = (url: string, target: string, maxBytes: number) => Promise<void>

const defaultDownloader: Downloader = async (url, target, maxBytes) => {
  const response = await axios.get(url, { responseType: 'stream', timeout: 60_000, maxRedirects: 3 })
  let received = 0
  response.data.on('data', (chunk: Buffer) => {
    received += chunk.length
    if (received > maxBytes) response.data.destroy(new Error('file is larger than a Places layer may be'))
  })
  await pipeline(response.data, createWriteStream(target))
}

/**
 * Download one catalog layer into the Places folder. Checks the site against the
 * allowed list, the checksum when the catalog has one, then the file itself.
 */
export async function installLayer(
  entry: PlacesCatalogEntry,
  sites: AllowedSite[],
  options: { dir?: string; download?: Downloader } = {}
): Promise<PlacesSummary> {
  const dir = options.dir ?? placesDir()
  const target = layerPath(entry.id, dir)
  if (!target) throw new InvalidPlacesFileError('bad layer id')
  if (!isAllowedDownloadUrl(entry.url, sites)) {
    const host = hostOf(entry.url)
    throw new DownloadSiteNotAllowedError(`${host} is not on this node's list of allowed download sites`, host)
  }

  await mkdir(dir, { recursive: true })
  const temp = `${target}.download`
  try {
    await (options.download ?? defaultDownloader)(entry.url, temp, MAX_PLACES_FILE_BYTES)
    const expected = normaliseSha256(entry.sha256)
    if (expected) {
      const actual = await sha256OfFile(temp)
      if (actual !== expected) {
        throw new ChecksumMismatchError(`${entry.url}: checksum ${actual} does not match the catalog's ${expected}`)
      }
    }
    const info = await stat(temp)
    const summary = validatePlacesData(JSON.parse(await readFile(temp, 'utf8')), info.size)
    if (summary.id !== entry.id) throw new InvalidPlacesFileError(`file says it is ${summary.id}, not ${entry.id}`)
    await rename(temp, target)
    summaryCache.delete(target)
    return summary
  } finally {
    await unlink(temp).catch(() => {})
  }
}

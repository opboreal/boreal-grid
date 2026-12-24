// Added by Op BOREAL (2026-12-23): Places layers (app/boreal/places.ts, inertia/lib/places.ts)
// and the Canadian origin helpers (inertia/lib/origin.ts).
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  InvalidPlacesFileError,
  installLayer,
  layerPath,
  listInstalledLayers,
  removeLayer,
  validatePlacesData,
  type PlacesCatalogEntry,
} from '../../app/boreal/places.js'
import { parseSiteList } from '../../app/boreal/download_policy.js'
import { distanceKm, nearestPlaces, searchPlaces, toPlaces } from '../../inertia/lib/places.js'
import { isCanadianCategory, isCanadianResource } from '../../inertia/lib/origin.js'

function sample(id = 'places-ca-health') {
  return {
    type: 'FeatureCollection',
    boreal: {
      id,
      title: { en: 'Hospitals', fr: 'Hôpitaux' },
      source: 'test',
      licence: 'OGL-Canada-2.0',
      attribution: { en: 'Contains information licensed under the OGL – Canada.', fr: 'Contient des informations.' },
      data_date: '2020-06',
      origin: 'CA',
    },
    features: [
      { type: 'Feature', geometry: { type: 'Point', coordinates: [-86.1, 48.75] }, properties: { id: 'a', name: 'Example General Hospital', kind: 'hospital', city: 'Example Falls' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [-71.2, 47.1] }, properties: { id: 'b', name: "Centre hospitalier d'Exemple", kind: 'hospital', city: 'Saint-Exemple' } },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [-86.09, 48.751] }, properties: { id: 'c', name: 'Example Pharmacy', kind: 'pharmacy', city: 'Example Falls' } },
    ],
  }
}

test('a good Places file is summarised', () => {
  const s = validatePlacesData(sample(), 123)
  assert.equal(s.id, 'places-ca-health')
  assert.equal(s.count, 3)
  assert.deepEqual(s.kinds, { hospital: 2, pharmacy: 1 })
  assert.equal(s.origin, 'CA')
})

test('bad Places files are refused', () => {
  const noLicence: any = sample(); noLicence.boreal.licence = ''
  const badKind: any = sample(); badKind.features[0].properties.kind = 'casino'
  const offMap: any = sample(); offMap.features[0].geometry.coordinates = [200, 10]
  const line: any = sample(); line.features[0].geometry = { type: 'LineString', coordinates: [[0, 0], [1, 1]] }
  const badId: any = sample('../evil')
  for (const bad of [noLicence, badKind, offMap, line, badId, { type: 'Feature' }, null]) {
    assert.throws(() => validatePlacesData(bad), InvalidPlacesFileError)
  }
})

test('layer paths stay inside the Places folder', () => {
  const dir = mkdtempSync(join(tmpdir(), 'places-'))
  assert.ok(layerPath('places-ca-health', dir)?.endsWith('places-ca-health.geojson'))
  assert.equal(layerPath('../etc/passwd', dir), null)
  assert.equal(layerPath('A', dir), null)
})

function entry(body: string, overrides: Partial<PlacesCatalogEntry> = {}): PlacesCatalogEntry {
  return {
    id: 'places-ca-health',
    version: '2026-12',
    title: { en: 'Hospitals', fr: 'Hôpitaux' },
    description: { en: 'x', fr: 'x' },
    url: 'https://content.opboreal.ca/places/places-ca-health_2026-12.geojson',
    size_mb: 1,
    sha256: createHash('sha256').update(body).digest('hex'),
    license: { id: 'OGL-Canada-2.0', name: 'OGL', commercial_use: true, attribution: 'x' },
    boreal: { status: 'ready', origin: 'CA' },
    ...overrides,
  }
}

const sites = parseSiteList('download.kiwix.org,content.opboreal.ca')

test('install downloads, checks and lists a layer; remove deletes it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'places-'))
  const body = JSON.stringify(sample())
  const download = async (_url: string, target: string) => writeFileSync(target, body)
  const summary = await installLayer(entry(body), sites, { dir, download })
  assert.equal(summary.count, 3)
  const listed = await listInstalledLayers(dir)
  assert.deepEqual(listed.map((l) => l.id), ['places-ca-health'])
  assert.ok(await removeLayer('places-ca-health', dir))
  assert.deepEqual(await listInstalledLayers(dir), [])
})

test('install refuses an off-list site, a wrong checksum and a mismatched id', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'places-'))
  const body = JSON.stringify(sample())
  const download = async (_url: string, target: string) => writeFileSync(target, body)
  await assert.rejects(installLayer(entry(body, { url: 'https://example.com/x.geojson' }), sites, { dir, download }), /allowed download sites/)
  await assert.rejects(installLayer(entry(body, { sha256: 'a'.repeat(64) }), sites, { dir, download }), /checksum/)
  const other = JSON.stringify(sample('places-ca-other'))
  await assert.rejects(
    installLayer(entry(other), sites, { dir, download: async (_u, t) => writeFileSync(t, other) }),
    /not places-ca-health/
  )
  assert.equal(existsSync(join(dir, 'places-ca-health.geojson')), false)
  assert.equal(existsSync(join(dir, 'places-ca-health.geojson.download')), false)
})

test('nearest hospital and search', () => {
  const places = toPlaces('places-ca-health', sample().features as any)
  const near = nearestPlaces(places, { lat: 48.7, lon: -86.0 }, ['hospital'], 2)
  assert.equal(near[0].place.id, 'a')
  assert.ok(near[0].km < 10)
  assert.equal(near[1].place.id, 'b')
  assert.ok(Math.abs(distanceKm(45.4215, -75.6972, 43.6532, -79.3832) - 352) < 5) // Ottawa to Toronto
  assert.deepEqual(searchPlaces(places, 'saint exemple').map((p) => p.id), ['b'])
  assert.deepEqual(searchPlaces(places, 'example').map((p) => p.id), ['a', 'c']) // hospitals first
  // the same hospital in two layers is listed once
  const twice = [...places, ...toPlaces('places-ca-on-osm', [sample().features[0]] as any)]
  assert.equal(nearestPlaces(twice, { lat: 48.7, lon: -86.0 }, ['hospital'], 3).length, 2)
})

test('Canadian origin', () => {
  assert.ok(isCanadianResource({ boreal: { status: 'ready', origin: 'CA' } }))
  assert.ok(!isCanadianResource({ boreal: { status: 'ready' } }))
  const cat: any = { name: 'x', slug: 'x', icon: 'x', description: 'x', language: 'en', tiers: [{ name: 't', slug: 't', description: 'd', resources: [{ boreal: { status: 'ready', origin: 'ca' } }] }] }
  assert.ok(isCanadianCategory(cat))
  assert.ok(isCanadianCategory({ ...cat, origin: 'CA', tiers: [] }))
  assert.ok(!isCanadianCategory({ ...cat, tiers: [] }))
})

// Added by Op BOREAL (ADR 0006): catalog names follow the interface language.
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { overlayCategories, overlayCollections } from '../../app/boreal/catalog_overlay.js'

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const enCats = load('../../../catalog/en/kiwix-categories.json')
const frCats = load('../../../catalog/fr/kiwix-categories.json')
const enMaps = load('../../../catalog/en/maps.json')
const frMaps = load('../../../catalog/fr/maps.json')

test('categories, tiers and packs take the French names; status fields are kept', () => {
  const list = enCats.categories.map((c: any) => ({ ...c, installedTierSlug: 'x' }))
  const out = overlayCategories(list, frCats)
  const med = out.find((c) => c.slug === 'medicine')!
  assert.equal(med.name, frCats.categories.find((c: any) => c.slug === 'medicine').name)
  assert.equal(med.installedTierSlug, 'x')
  assert.equal(med.tiers[0].name, 'Essentiel')
  assert.equal(med.tiers[0].resources[0].title, 'Wikipédia Médecine (anglais)')
  // ids, urls and sizes are untouched
  assert.deepEqual(
    med.tiers[0].resources.map((r) => [r.id, r.url, r.size_mb]),
    list.find((c: any) => c.slug === 'medicine').tiers[0].resources.map((r: any) => [r.id, r.url, r.size_mb])
  )
})

test('a pack the other catalog lacks keeps its own text', () => {
  const list = [{ ...enCats.categories[0], tiers: [{ ...enCats.categories[0].tiers[0], resources: [{ ...enCats.categories[0].tiers[0].resources[0], id: 'not_in_fr', title: 'Keep me' }] }] }]
  const out = overlayCategories(list, frCats)
  assert.equal(out[0].tiers[0].resources[0].title, 'Keep me')
})

test('map collections take the French names', () => {
  const list = enMaps.collections.map((c: any) => ({ ...c, all_installed: false, installed_count: 0, total_count: c.resources.length }))
  const out = overlayCollections(list, frMaps)
  assert.equal(out.find((c) => c.slug === 'atlantic')!.name, 'Canada atlantique')
  assert.equal(out[0].total_count, list[0].total_count)
})

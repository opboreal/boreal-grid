// Added by Op BOREAL (2026-12-22): the hosted catalog first, the copy that ships
// with the node second (app/boreal/catalog_source.ts).
import * as assert from 'node:assert/strict'
import { test } from 'node:test'

import { catalogBases, fetchCatalogFile } from '../../app/boreal/catalog_source.js'

const bases = catalogBases('https://content.opboreal.ca/catalog', 'http://catalog/catalog')
const quiet = () => {}
const hasList = (body: any) => {
  if (!Array.isArray(body?.categories)) throw new Error('unexpected catalog shape')
  return body
}

test('the published catalog is used when it is good', async () => {
  const seen: string[] = []
  const r = await fetchCatalogFile('en/kiwix-categories.json', hasList, {
    bases,
    warn: quiet,
    get: async (url) => {
      seen.push(url)
      return { categories: ['hosted'] }
    },
  })
  assert.equal(r.source, 'primary')
  assert.deepEqual(r.data.categories, ['hosted'])
  assert.deepEqual(seen, ['https://content.opboreal.ca/catalog/en/kiwix-categories.json'])
})

test('an unreachable host falls back to the shipped copy', async () => {
  const r = await fetchCatalogFile('en/kiwix-categories.json', hasList, {
    bases,
    warn: quiet,
    get: async (url) => {
      if (url.startsWith('https://content.opboreal.ca')) throw new Error('getaddrinfo ENOTFOUND')
      return { categories: ['shipped'] }
    },
  })
  assert.equal(r.source, 'fallback')
  assert.equal(r.url, 'http://catalog/catalog/en/kiwix-categories.json')
  assert.deepEqual(r.data.categories, ['shipped'])
})

test('an invalid hosted file (HTML page, wrong shape) falls back too', async () => {
  for (const hosted of ['<html>502 Bad Gateway</html>', { categories: 'oops' }, null]) {
    const r = await fetchCatalogFile('en/kiwix-categories.json', hasList, {
      bases,
      warn: quiet,
      get: async (url) => (url.startsWith('https://') ? hosted : { categories: ['shipped'] }),
    })
    assert.equal(r.source, 'fallback', JSON.stringify(hosted))
  }
})

test('no usable copy throws, so callers keep their cached copy', async () => {
  await assert.rejects(
    fetchCatalogFile('en/maps.json', hasList, {
      bases,
      warn: quiet,
      get: async () => {
        throw new Error('offline')
      },
    }),
    /No usable catalog copy for en\/maps.json/
  )
})

test('no fallback is tried when it is unset or the same address', () => {
  assert.equal(catalogBases('https://content.opboreal.ca/catalog', '').length, 1)
  assert.equal(catalogBases('http://catalog/catalog', 'http://catalog/catalog').length, 1)
})

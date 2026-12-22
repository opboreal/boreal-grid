// Added by Op BOREAL (2026-12-22): the AI model list in the catalog and the
// dashboard's built-in copy stay the same, and stay local-only.
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { FALLBACK_RECOMMENDED_OLLAMA_MODELS } from '../../constants/ollama.js'

const catalog = JSON.parse(readFileSync(new URL('../../../catalog/ai/models.json', import.meta.url), 'utf8'))

test('the built-in list is the catalog list', () => {
  assert.deepEqual(FALLBACK_RECOMMENDED_OLLAMA_MODELS, catalog.models)
})

test('every model has a French description, a recommended order, and no cloud tags', () => {
  const orders = new Set<number>()
  for (const m of catalog.models) {
    assert.ok(m.description_fr, `${m.name} has no French description`)
    assert.equal(typeof m.recommended_order, 'number')
    assert.ok(!orders.has(m.recommended_order), 'recommended_order repeats')
    orders.add(m.recommended_order)
    assert.ok(m.tags.length > 0)
    for (const tag of m.tags) {
      assert.equal(tag.cloud, false, `${tag.name} is a cloud model`)
      assert.ok(tag.name.startsWith(`${m.name}:`), `${tag.name} is not a ${m.name} tag`)
    }
  }
})

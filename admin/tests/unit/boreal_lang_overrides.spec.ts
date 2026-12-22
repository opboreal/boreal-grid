// Added by Op BOREAL (ADR 0006, decision 14): local interface text corrections.
import * as assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  fromExport,
  markerProblem,
  markersOf,
  readOverrides,
  toExport,
  writeOverrides,
} from '../../app/boreal/lang_overrides.js'

test('placeholders and tags are found, and a mismatch is reported', () => {
  assert.deepEqual(markersOf('Hi {{ name }}, <1>open</1> {{count, number}}'), ['<1>', '{{count}}', '{{name}}'])
  assert.equal(markerProblem('{{count}} files', '{{count}} fichiers'), null)
  assert.deepEqual(markerProblem('{{count}} files', '{{nombre}} fichiers'), {
    missing: ['{{count}}'],
    extra: ['{{nombre}}'],
  })
  assert.deepEqual(markerProblem('<1>Read</1> this', 'Lisez ceci'), { missing: ['<1>'], extra: [] })
})

test('an export has the language-file layout and reads back to the same keys', () => {
  const at = '2026-12-17T00:00:00.000Z'
  const strings = {
    'common:actions.save': { text: 'Enregistrer', base: 'Sauvegarder', updatedAt: at },
    'maps:title': { text: 'Cartes', base: null, updatedAt: at },
  }
  const out = toExport(strings)
  assert.deepEqual(out, { common: { actions: { save: 'Enregistrer' } }, maps: { title: 'Cartes' } })
  assert.deepEqual(fromExport({ _export: { locale: 'fr' }, ...out }), {
    'common:actions.save': 'Enregistrer',
    'maps:title': 'Cartes',
  })
  assert.deepEqual(fromExport('not an object'), {})
})

test('overrides are written atomically and a broken file reads as empty', () => {
  const dir = mkdtempSync(join(tmpdir(), 'boreal-lang-'))
  try {
    assert.deepEqual(readOverrides('fr', dir).strings, {})
    const file = { version: 1 as const, strings: { 'common:x': { text: 'Y', base: 'X', updatedAt: 'now' } } }
    writeOverrides('fr', file, join(dir, 'nested'))
    assert.deepEqual(readOverrides('fr', join(dir, 'nested')), file)
    assert.ok(JSON.parse(readFileSync(join(dir, 'nested', 'fr.json'), 'utf8')).strings['common:x'])
    writeFileSync(join(dir, 'fr.json'), '{ not json')
    assert.deepEqual(readOverrides('fr', dir).strings, {})
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

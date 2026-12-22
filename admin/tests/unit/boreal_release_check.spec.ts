// Added by Op BOREAL (2026-12-22): reading Op BOREAL's release file.
import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { isUpdateAvailable, parseReleaseManifest } from '../../app/boreal/release_check.js'

test('the release file in the catalog is valid', () => {
  const raw = JSON.parse(readFileSync(new URL('../../../catalog/releases/latest.json', import.meta.url), 'utf8'))
  const release = parseReleaseManifest(raw)
  assert.ok(release)
  assert.match(release!.version, /^\d+\.\d+\.\d+$/)
})

test('reads version, date, notes and summary', () => {
  const r = parseReleaseManifest({
    version: 'v0.4.0',
    released: '2027-01-15',
    notes_url: 'https://opboreal.ca/releases/0.4.0/',
    summary: { en: 'Maps.', fr: 'Cartes.' },
  })
  assert.deepEqual(r, {
    version: '0.4.0',
    released: '2027-01-15',
    notesUrl: 'https://opboreal.ca/releases/0.4.0/',
    summary: { en: 'Maps.', fr: 'Cartes.' },
  })
})

test('refuses files that are not a release', () => {
  assert.equal(parseReleaseManifest(null), null)
  assert.equal(parseReleaseManifest([]), null)
  assert.equal(parseReleaseManifest({ version: 'latest' }), null)
  assert.equal(parseReleaseManifest({ version: '1.2' }), null)
})

test('release notes only from Op BOREAL places, over https', () => {
  const notes = (u: string) => parseReleaseManifest({ version: '0.4.0', notes_url: u })!.notesUrl
  assert.equal(notes('https://example.com/x'), null)
  assert.equal(notes('http://opboreal.ca/x'), null)
  assert.equal(notes('https://opboreal.ca.evil.example/x'), null)
  assert.equal(notes('https://github.com/someone-else/repo'), null)
  assert.equal(notes('https://github.com/opboreal/boreal-grid/releases/tag/v0.4.0'), 'https://github.com/opboreal/boreal-grid/releases/tag/v0.4.0')
  assert.equal(notes('javascript:alert(1)'), null)
})

test('update available only for a newer final release', () => {
  const r = (version: string) => parseReleaseManifest({ version })
  assert.equal(isUpdateAvailable(r('0.4.0'), '0.3.0'), true)
  assert.equal(isUpdateAvailable(r('0.3.0'), '0.3.0'), false)
  assert.equal(isUpdateAvailable(r('0.2.9'), '0.3.0'), false)
  assert.equal(isUpdateAvailable(r('0.4.0-rc.1'), '0.3.0'), false)
  assert.equal(isUpdateAvailable(r('0.4.0'), 'dev'), false)
  assert.equal(isUpdateAvailable(null, '0.3.0'), false)
})

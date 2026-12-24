// Added by Op BOREAL (2026-12-22): allowed download sites and catalog checksums
// (app/boreal/download_policy.ts).
import * as assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { test } from 'node:test'

import {
  formatSiteList,
  invalidSiteEntries,
  isAllowedDownloadUrl,
  normaliseSha256,
  parseAllowedSite,
  parseSiteList,
  sha256OfFile,
} from '../../app/boreal/download_policy.js'

const defaults = parseSiteList('download.kiwix.org,content.opboreal.ca')

test('the default list allows Kiwix and the Op BOREAL content host over https', () => {
  assert.ok(isAllowedDownloadUrl('https://download.kiwix.org/zim/wikipedia/x_2026-10.zim', defaults))
  assert.ok(isAllowedDownloadUrl('https://content.opboreal.ca/maps/ontario_2026-12.pmtiles', defaults))
  assert.ok(isAllowedDownloadUrl('https://DOWNLOAD.KIWIX.ORG/zim/x.zim', defaults))
})

test('anything else is refused', () => {
  for (const url of [
    'http://download.kiwix.org/zim/x.zim', // not https
    'https://download.kiwix.org:8443/zim/x.zim', // other port
    'https://evil.example/zim/x.zim',
    'https://download.kiwix.org.evil.example/x.zim', // look-alike suffix
    'https://evil-download.kiwix.org/x.zim', // other subdomain
    'https://user:pw@download.kiwix.org/x.zim', // credentials in the link
    'not a url',
  ]) {
    assert.equal(isAllowedDownloadUrl(url, defaults), false, url)
  }
})

test('a full origin allows exactly that origin, for a local mirror', () => {
  const sites = parseSiteList('http://192.168.1.20:8080')
  assert.ok(isAllowedDownloadUrl('http://192.168.1.20:8080/zim/x.zim', sites))
  assert.equal(isAllowedDownloadUrl('http://192.168.1.20/zim/x.zim', sites), false)
  assert.equal(isAllowedDownloadUrl('https://192.168.1.20:8080/zim/x.zim', sites), false)
})

test('entries are parsed leniently but paths and junk are rejected', () => {
  assert.deepEqual(parseAllowedSite('https://download.kiwix.org/'), { kind: 'host', host: 'download.kiwix.org' })
  assert.deepEqual(parseAllowedSite('  Content.OpBOREAL.ca '), { kind: 'host', host: 'content.opboreal.ca' })
  assert.equal(parseAllowedSite('https://download.kiwix.org/zim'), null)
  assert.equal(parseAllowedSite('ftp://mirror.example'), null)
  assert.equal(parseAllowedSite('not a host!'), null)
  assert.deepEqual(invalidSiteEntries('download.kiwix.org\nbad_host\nhttps://x.example/path'), [
    'bad_host',
    'https://x.example/path',
  ])
  assert.deepEqual(invalidSiteEntries('download.kiwix.org, content.opboreal.ca'), [])
})

test('lists drop repeats and format one per line', () => {
  const sites = parseSiteList('download.kiwix.org https://download.kiwix.org\ncontent.opboreal.ca')
  assert.equal(formatSiteList(sites), 'download.kiwix.org\ncontent.opboreal.ca')
})

test('checksums are normalised and malformed ones ignored', () => {
  const hex = 'A'.repeat(64)
  assert.equal(normaliseSha256(hex), 'a'.repeat(64))
  assert.equal(normaliseSha256('abc'), undefined)
  assert.equal(normaliseSha256(undefined), undefined)
  assert.equal(normaliseSha256(42), undefined)
})

test('a file hashes to its SHA-256', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'boreal-sha-'))
  const file = join(dir, 'pack.zim')
  const body = Buffer.alloc(3 * 1024 * 1024 + 7, 7)
  writeFileSync(file, body)
  assert.equal(await sha256OfFile(file), createHash('sha256').update(body).digest('hex'))
})

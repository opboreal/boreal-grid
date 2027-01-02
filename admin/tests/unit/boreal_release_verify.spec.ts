// Added by Op BOREAL (2027-01-01, ADR 0008): stamped release manifests in the dashboard.
import * as assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  isSafeRelativePath,
  verifyManifest,
  verifyMinisign,
} from '../../app/boreal/release_verify.js'

const fx = (name: string) =>
  readFileSync(new URL(`../fixtures/boreal-release/${name}`, import.meta.url))

test('stamps made by the real minisign program check out', () => {
  const pub = fx('test.pub').toString()
  assert.equal(
    verifyMinisign(fx('sample.txt'), fx('sample.txt.minisig').toString(), [pub]),
    'opboreal-grid 0.0.0 test-vector'
  )
  assert.equal(
    verifyMinisign(fx('sample.txt'), fx('sample.legacy.minisig').toString(), [pub]),
    'legacy vector'
  )
})

test('a changed file, a changed comment, or no trusted key is refused', () => {
  const pub = fx('test.pub').toString()
  const data = Buffer.from(fx('sample.txt'))
  data[0] ^= 1
  assert.throws(
    () => verifyMinisign(data, fx('sample.txt.minisig').toString(), [pub]),
    /does not match/
  )
  const sig = fx('sample.txt.minisig').toString().replace('test-vector', 'test-vectoR')
  assert.throws(() => verifyMinisign(fx('sample.txt'), sig, [pub]), /comment was changed/)
  assert.throws(
    () =>
      verifyMinisign(fx('sample.txt'), fx('sample.txt.minisig').toString(), [
        'REPLACE_WITH_OP_BOREAL_PUBLIC_KEY',
      ]),
    /no Op BOREAL release key/
  )
})

function stamper() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url')
  const keyId = randomBytes(8)
  const pub = `untrusted comment: test\n${Buffer.concat([Buffer.from('Ed'), keyId, pk]).toString('base64')}\n`
  const stamp = (data: Buffer, comment: string) => {
    const s = sign(null, createHash('blake2b512').update(data).digest(), privateKey)
    const g = sign(null, Buffer.concat([s, Buffer.from(comment)]), privateKey)
    return `untrusted comment: t\n${Buffer.concat([Buffer.from('ED'), keyId, s]).toString('base64')}\ntrusted comment: ${comment}\n${g.toString('base64')}\n`
  }
  return { pub, stamp }
}

const manifest = (over: Record<string, unknown> = {}) =>
  Buffer.from(
    JSON.stringify({
      format: 1,
      product: 'opboreal-grid',
      version: '0.5.0',
      created: '2027-01-01T00:00:00Z',
      source_commit: 'abc',
      install: {
        archive_url: 'https://github.com/opboreal/boreal-grid/archive/refs/tags/v0.5.0.tar.gz',
      },
      next_public_key: null,
      images: [
        {
          service: 'admin',
          ref: 'ghcr.io/opboreal/base-node:0.5.0',
          digest: `sha256:${'a'.repeat(64)}`,
        },
      ],
      files: [{ path: 'VERSION', sha256: 'b'.repeat(64), size: 6 }],
      ...over,
    })
  )

test('a stamped manifest is read; a rotated key is trusted beside the old one', () => {
  const oldKey = stamper()
  const newKey = stamper()
  const data = manifest()
  const m = verifyManifest(data, newKey.stamp(data, 'opboreal-grid 0.5.0 abc'), [
    oldKey.pub,
    newKey.pub,
  ])
  assert.equal(m.version, '0.5.0')
  assert.throws(
    () => verifyManifest(data, newKey.stamp(data, 'opboreal-grid 0.5.0 abc'), [oldKey.pub]),
    /does not trust/
  )
})

test('the stamp comment must name the manifest version; images must be pinned', () => {
  const k = stamper()
  const data = manifest()
  assert.throws(
    () => verifyManifest(data, k.stamp(data, 'opboreal-grid 0.4.9 abc'), [k.pub]),
    /another version/
  )
  const tagged = manifest({ images: [{ service: 'mysql', ref: 'mysql:8.0', digest: 'latest' }] })
  assert.throws(
    () => verifyManifest(tagged, k.stamp(tagged, 'opboreal-grid 0.5.0 abc'), [k.pub]),
    /pinned by digest/
  )
  const unsafe = manifest({ files: [{ path: '../etc/passwd', sha256: 'b'.repeat(64), size: 1 }] })
  assert.throws(
    () => verifyManifest(unsafe, k.stamp(unsafe, 'opboreal-grid 0.5.0 abc'), [k.pub]),
    /unsafe path/
  )
})

test('unsafe paths', () => {
  for (const p of ['../x', '/etc', 'a/../b', 'a//b', 'C:/x', 'a\\b', ''])
    assert.equal(isSafeRelativePath(p), false, p)
  assert.equal(isSafeRelativePath('bench/up.sh'), true)
})

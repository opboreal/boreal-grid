// Added by Op BOREAL (2027-01-01, ADR 0008): installing an update from Settings.
import * as assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import {
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { BorealUpdater, splitRef, type Deps } from '../../app/boreal/updater.js'

function testKey() {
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

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
const D = (c: string) => `sha256:${c.repeat(64)}`

function world({ tamper = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'boreal-updater-'))
  const home = join(root, 'opt')
  // The running 0.5.0, as the installer leaves it.
  mkdirSync(join(home, 'releases', '0.5.0', 'bench'), { recursive: true })
  writeFileSync(join(home, 'releases', '0.5.0', 'VERSION'), '0.5.0\n')
  symlinkSync('releases/0.5.0', join(home, 'current'))
  mkdirSync(join(home, 'config'))
  writeFileSync(join(home, 'config', 'bench.env'), 'APP_KEY=x\n')

  // 0.5.1 as GitHub would serve the boreal-grid tag.
  const files: Record<string, string> = {
    'VERSION': '0.5.1\n',
    'bench/compose.yaml': 'name: boreal\n',
    'bench/up.sh': '#!/usr/bin/env bash\n',
    'bench/updater/apply.sh': '#!/bin/sh\n',
  }
  const top = join(root, 'src', 'boreal-grid-0.5.1')
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(join(top, p, '..'), { recursive: true })
    writeFileSync(join(top, p), tamper && p === 'bench/compose.yaml' ? 'changed\n' : c)
  }
  writeFileSync(join(top, 'ROADMAP.md'), 'boreal-grid only\n')
  const archive = join(root, 'release.tar.gz')
  execFileSync('tar', ['-czf', archive, '-C', join(root, 'src'), 'boreal-grid-0.5.1'])

  const key = testKey()
  const manifest = Buffer.from(
    JSON.stringify({
      format: 1,
      product: 'opboreal-grid',
      version: '0.5.1',
      created: '2027-01-02T00:00:00Z',
      source_commit: 'abc',
      install: {
        archive_url: 'https://github.com/opboreal/boreal-grid/archive/refs/tags/v0.5.1.tar.gz',
      },
      next_public_key: null,
      images: [
        { service: 'admin', ref: 'ghcr.io/opboreal/base-node:0.5.1', digest: D('a') },
        { service: 'mysql', ref: 'mysql:8.0', digest: D('b') },
        { service: 'updater', ref: 'docker:29-cli', digest: D('c') },
      ],
      files: Object.entries(files).map(([path, c]) => ({
        path,
        sha256: sha(c),
        size: Buffer.byteLength(c),
      })),
    })
  )
  const sig = key.stamp(manifest, 'opboreal-grid 0.5.1 abc')

  const calls = {
    pulls: [] as string[],
    tags: [] as string[],
    created: [] as any[],
    urls: [] as string[],
  }
  const deps: Partial<Deps> = {
    http: {
      get: (async (url: string) => {
        calls.urls.push(url)
        if (url.endsWith('/manifest.json')) return { status: 200, data: manifest }
        if (url.endsWith('/manifest.json.minisig')) return { status: 200, data: sig }
        if (url.endsWith('.tar.gz')) return { status: 200, data: createReadStream(archive) }
        throw new Error(`404 ${url}`)
      }) as any,
    },
    docker: {
      pull: ((ref: string, cb: any) => {
        calls.pulls.push(ref)
        cb(null, {})
      }) as any,
      modem: { followProgress: (_s: any, done: any) => done(null) } as any,
      getImage: ((ref: string) => ({
        tag: async (o: any) => calls.tags.push(`${ref} -> ${o.repo}:${o.tag}`),
      })) as any,
      getContainer: (() => ({
        inspect: async () => Promise.reject(new Error('no such container')),
        remove: async () => {},
      })) as any,
      createContainer: (async (opts: any) => {
        calls.created.push(opts)
        return { start: async () => {} }
      }) as any,
    },
    trustedKeys: async () => [key.pub],
    saveNextKey: async () => {},
    pin: () => '4821',
    warn: () => {},
  }
  return { root, home, deps, calls }
}

async function settle(u: BorealUpdater) {
  for (let i = 0; i < 200; i++) {
    const s = u.status()
    if (s.stage === 'pulled' || s.stage === 'error') return s
    await new Promise((r) => setTimeout(r, 25))
  }
  return u.status()
}

test('an update is checked, staged with listed files only, pinned, then handed to the updater', async () => {
  const w = world()
  try {
    const u = new BorealUpdater(w.home, w.deps)
    assert.equal(u.isManaged(), true)
    assert.deepEqual(await u.start('0.5.1', '4821'), { ok: true })
    // the updater container is started as the last step
    for (let i = 0; i < 200 && !w.calls.created.length && u.status().stage !== 'error'; i++)
      await new Promise((r) => setTimeout(r, 25))
    const s = await settle(u)
    assert.equal(s.stage, 'pulled', s.message)
    const rel = join(w.home, 'releases', '0.5.1')
    assert.ok(existsSync(join(rel, 'bench', 'updater', 'apply.sh')))
    assert.equal(existsSync(join(rel, 'ROADMAP.md')), false)
    assert.ok(existsSync(join(rel, 'catalog', 'releases', '0.5.1', 'manifest.json.minisig')))
    assert.ok(lstatSync(join(rel, 'bench', '.env')).isSymbolicLink())
    assert.deepEqual(w.calls.tags, [
      `ghcr.io/opboreal/base-node@${D('a')} -> boreal/base-node:0.5.1`,
      `mysql@${D('b')} -> mysql:8.0`,
    ])
    assert.ok(w.calls.pulls.includes(`docker@${D('c')}`))
    const c = w.calls.created[0]
    assert.equal(c.Image, `docker@${D('c')}`)
    assert.deepEqual(c.Cmd, [
      'sh',
      join(rel, 'bench', 'updater', 'apply.sh'),
      'update',
      '0.5.0',
      '0.5.1',
    ])
    assert.ok(c.HostConfig.Binds.includes(`${w.home}:${w.home}`))
    assert.equal(
      readFileSync(join(w.home, 'current', 'VERSION'), 'utf8').trim(),
      '0.5.0',
      'current is switched only by apply.sh'
    )
  } finally {
    rmSync(w.root, { recursive: true, force: true })
  }
})

test('a changed release file stops the update before anything is staged or pulled', async () => {
  const w = world({ tamper: true })
  try {
    const u = new BorealUpdater(w.home, w.deps)
    await u.start('0.5.1', '4821')
    const s = await settle(u)
    assert.equal(s.stage, 'error')
    assert.match(s.message, /bench\/compose\.yaml does not match the stamped manifest/)
    assert.match(s.message, /still on 0\.5\.0/)
    assert.equal(existsSync(join(w.home, 'releases', '0.5.1')), false)
    assert.deepEqual(w.calls.pulls, [])
  } finally {
    rmSync(w.root, { recursive: true, force: true })
  }
})

test('the PIN: wrong, then locked after five tries; no PIN set refuses', async () => {
  const w = world()
  try {
    const u = new BorealUpdater(w.home, w.deps)
    for (let i = 0; i < 5; i++)
      assert.deepEqual(await u.start('0.5.1', '0000'), { ok: false, code: 'pin.wrong' })
    assert.deepEqual(await u.start('0.5.1', '4821'), { ok: false, code: 'pin.locked' })
    const none = new BorealUpdater(w.home, { ...w.deps, pin: () => '' })
    assert.deepEqual(await none.start('0.5.1', ''), { ok: false, code: 'pin.unset' })
  } finally {
    rmSync(w.root, { recursive: true, force: true })
  }
})

test('only newer versions; roll back only to a kept earlier version', async () => {
  const w = world()
  try {
    const u = new BorealUpdater(w.home, w.deps)
    assert.deepEqual(await u.start('0.5.0', '4821'), { ok: false, code: 'notNewer' })
    assert.equal(u.rollbackTarget(), null)
    mkdirSync(join(w.home, 'releases', '0.4.9', 'bench'), { recursive: true })
    writeFileSync(join(w.home, 'releases', '0.4.9', 'bench', 'compose.yaml'), '')
    mkdirSync(join(w.home, 'state'), { recursive: true })
    writeFileSync(
      join(w.home, 'state', 'last-update.json'),
      JSON.stringify({ from: '0.4.9', to: '0.5.0', backup: '/x', at: 'now' })
    )
    assert.equal(u.rollbackTarget(), '0.4.9')
    const notManaged = new BorealUpdater(join(w.root, 'nowhere'), w.deps)
    assert.deepEqual(await notManaged.start('0.5.1', '4821'), { ok: false, code: 'notManaged' })
  } finally {
    rmSync(w.root, { recursive: true, force: true })
  }
})

test('image references split into name and tag', () => {
  assert.deepEqual(splitRef('mysql:8.0'), ['mysql', '8.0'])
  assert.deepEqual(splitRef('ghcr.io/opboreal/base-node:0.5.1'), [
    'ghcr.io/opboreal/base-node',
    '0.5.1',
  ])
  assert.deepEqual(splitRef('localhost:5000/x'), ['localhost:5000/x', 'latest'])
})

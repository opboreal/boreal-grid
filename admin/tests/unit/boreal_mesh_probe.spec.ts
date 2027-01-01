// Added by Op BOREAL (2026-12-27): Beacon/Relay tile on the home page (ADR 0002).
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import http from 'node:http'
import { clearMeshCache, parseMeshInfo, probeMesh } from '../../app/boreal/mesh_probe.js'

test('parses Beacon info and ignores anything else', () => {
  assert.deepEqual(parseMeshInfo({ product: 'boreal-beacon', mode: 'relay', port: 1869 }), { mode: 'relay', port: 1869 })
  assert.deepEqual(parseMeshInfo({ product: 'boreal-beacon', mode: 'odd', port: 'x' }), { mode: 'beacon', port: 1869 })
  for (const b of [null, 'x', {}, { product: 'something-else', mode: 'beacon' }]) assert.equal(parseMeshInfo(b), null)
})

test('probe: answers, absent, slow, and cached', async () => {
  let delay = 0
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ product: 'boreal-beacon', mode: 'beacon', port: 1869 }))
    }, delay)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  const { port } = server.address() as { port: number }
  const url = `http://127.0.0.1:${port}`

  clearMeshCache()
  assert.deepEqual(await probeMesh(url), { mode: 'beacon', port: 1869 })

  clearMeshCache()
  delay = 300
  assert.equal(await probeMesh(url, { timeoutMs: 50 }), null, 'a slow Beacon does not hold up the home page')

  clearMeshCache()
  assert.equal(await probeMesh('http://127.0.0.1:1'), null, 'nothing listening')
  assert.equal(await probeMesh(''), null, 'check turned off')

  // Cached for 15 s: a second call does not fetch.
  clearMeshCache()
  let calls = 0
  const fakeFetch = (async () => {
    calls++
    return new Response(JSON.stringify({ product: 'boreal-beacon', mode: 'beacon', port: 1869 }), { status: 200 })
  }) as typeof fetch
  await probeMesh('http://x', { fetchImpl: fakeFetch, now: 1000 })
  await probeMesh('http://x', { fetchImpl: fakeFetch, now: 5000 })
  await probeMesh('http://x', { fetchImpl: fakeFetch, now: 20000 })
  assert.equal(calls, 2)
  server.close()
})

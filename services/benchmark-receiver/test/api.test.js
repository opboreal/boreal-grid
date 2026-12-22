// Runs against a real Postgres when TEST_DATABASE_URL is set; skipped otherwise.
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { createDb } from '../src/db.js'
import { createServer } from '../src/server.js'
import { systemSubmission, fullSubmission } from './fixtures.js'

const DB_URL = process.env.TEST_DATABASE_URL
const ADMIN = 'a'.repeat(40)
let db, server, base

before(async () => {
  if (!DB_URL) return
  db = createDb(DB_URL)
  await db.pool.query('DROP TABLE IF EXISTS benchmark_results')
  await db.migrate()
  await db.migrate() // twice: the schema must be safe to rerun
  server = createServer({ db, adminToken: ADMIN, corsOrigins: ['https://opboreal.ca'], limits: { perAddressPerHour: 6, perNodePerDay: 100 } })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (!DB_URL) return
  await new Promise((r) => server.close(r))
  await db.close()
})

const post = (body, headers = {}) =>
  fetch(`${base}/api/v1/results`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

test('share, list, rank, hide and delete', { skip: !DB_URL && 'TEST_DATABASE_URL not set' }, async () => {
  const r1 = await post(systemSubmission())
  assert.equal(r1.status, 201)
  const j1 = await r1.json()
  assert.equal(j1.success, true)
  assert.equal(j1.rank, 1)
  assert.equal(j1.total, 1)
  assert.ok(j1.score > 0)

  // Same run again is refused.
  assert.equal((await post(systemSubmission())).status, 409)

  const r2 = await post(fullSubmission({ node_id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' }))
  assert.equal(r2.status, 201)
  const fullId = (await r2.json()).id

  // Bad input is a 400 with a reason.
  const bad = await post(systemSubmission({ cpu_events_multi: -5, ran_at: '2026-12-21T00:00:00Z' }))
  assert.equal(bad.status, 400)
  assert.match((await bad.json()).error, /cpu_events_multi/)

  // Public list: no node_id, no admin fields.
  const list = await (await fetch(`${base}/api/v1/results?type=system`, { headers: { Origin: 'https://opboreal.ca' } })).json()
  assert.equal(list.total, 1)
  assert.equal(list.results[0].node_id, undefined)
  assert.equal(list.results[0].admin_note, undefined)
  assert.equal(list.results[0].hidden, undefined)

  const stats = await (await fetch(`${base}/api/v1/stats`)).json()
  assert.equal(stats.total, 2)
  assert.equal(stats.by_type.full.count, 1)

  // Admin needs the token.
  assert.equal((await fetch(`${base}/api/v1/admin/results`)).status, 401)
  assert.equal((await fetch(`${base}/api/v1/admin/results`, { headers: { Authorization: 'Bearer wrong' } })).status, 401)
  const auth = { Authorization: `Bearer ${ADMIN}`, 'Content-Type': 'application/json' }

  const patched = await fetch(`${base}/api/v1/admin/results/${fullId}`, {
    method: 'PATCH', headers: auth, body: JSON.stringify({ hidden: true, label: 'Test row', admin_note: 'checking' }),
  })
  assert.equal(patched.status, 200)
  assert.equal((await patched.json()).hidden, true)
  assert.equal((await fetch(`${base}/api/v1/results/${fullId}`)).status, 404)
  const adminList = await (await fetch(`${base}/api/v1/admin/results?include_hidden=1`, { headers: auth })).json()
  assert.equal(adminList.total, 2)
  assert.ok(adminList.results.some((r) => r.node_id))

  // Admin may not change scores or measurements.
  const refused = await fetch(`${base}/api/v1/admin/results/${fullId}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ score: 99999 }) })
  assert.equal(refused.status, 400)

  const del = await fetch(`${base}/api/v1/admin/results/${fullId}`, { method: 'DELETE', headers: auth })
  assert.equal(del.status, 200)
  assert.equal((await (await fetch(`${base}/api/v1/stats`)).json()).total, 1)
})

test('large bodies, wrong content type and rate limits', { skip: !DB_URL && 'TEST_DATABASE_URL not set' }, async () => {
  assert.equal((await post('x'.repeat(20000))).status, 413)
  assert.equal((await fetch(`${base}/api/v1/results`, { method: 'POST', body: '{}' })).status, 400)
  // The address limit is 6 an hour in this test; earlier posts already used some.
  let last
  for (let i = 0; i < 8; i++) last = await post(systemSubmission({ ran_at: `2026-12-0${(i % 9) + 1}T00:00:00Z` }))
  assert.equal(last.status, 429)
})

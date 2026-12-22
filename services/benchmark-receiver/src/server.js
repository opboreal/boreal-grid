// Op BOREAL benchmark service.
//
// Receives benchmark results that Op BOREAL nodes choose to share, stores them in
// Postgres, and serves them to opboreal.ca. Stores no IP addresses: the client
// address is used only in memory, for rate limits. See README.md.
import http from 'node:http'
import { timingSafeEqual, createHash } from 'node:crypto'
import { createDb } from './db.js'
import { validateSubmission, validateAdminPatch, ValidationError } from './validate.js'
import { scoreSubmission } from './score.js'
import { RateLimiter } from './ratelimit.js'

const MAX_BODY = 16 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function createServer({ db, adminToken, corsOrigins = [], trustProxy = false, limits = {} }) {
  const byAddress = new RateLimiter(limits.perAddressPerHour ?? 10, 3600 * 1000)
  const byNode = new RateLimiter(limits.perNodePerDay ?? 20, 24 * 3600 * 1000)
  const adminHash = adminToken ? createHash('sha256').update(adminToken).digest() : null

  function send(res, status, body, headers = {}) {
    const json = JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    })
    res.end(json)
  }

  function clientAddress(req) {
    if (trustProxy) {
      const fwd = req.headers['x-forwarded-for']
      if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim()
    }
    return req.socket.remoteAddress ?? 'unknown'
  }

  function isAdmin(req) {
    if (!adminHash) return false
    const header = req.headers.authorization ?? ''
    const m = /^Bearer (.+)$/.exec(header)
    if (!m) return false
    const given = createHash('sha256').update(m[1]).digest()
    return timingSafeEqual(given, adminHash)
  }

  function cors(req) {
    const origin = req.headers.origin
    if (origin && corsOrigins.includes(origin)) {
      return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
    }
    return {}
  }

  async function readJson(req) {
    const type = req.headers['content-type'] ?? ''
    if (!type.startsWith('application/json')) throw new ValidationError('Send JSON (Content-Type: application/json)')
    let size = 0
    const chunks = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > MAX_BODY) {
        const err = new ValidationError('The body is too large')
        err.statusCode = 413
        throw err
      }
      chunks.push(chunk)
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      throw new ValidationError('The body is not valid JSON')
    }
  }

  function listParams(url, admin) {
    const type = url.searchParams.get('type')
    const sort = url.searchParams.get('sort') ?? 'score'
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') ?? '50', 10) || 50, 1), 200)
    const offset = Math.max(parseInt(url.searchParams.get('offset') ?? '0', 10) || 0, 0)
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100) || null
    if (type && type !== 'full' && type !== 'system') throw new ValidationError('type must be full or system')
    if (!['score', 'recent'].includes(sort)) throw new ValidationError('sort must be score or recent')
    return {
      type,
      sort,
      limit,
      offset,
      q,
      admin,
      includeHidden: admin && url.searchParams.get('include_hidden') === '1',
    }
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const method = req.method ?? 'GET'

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        ...cors(req),
        'Access-Control-Allow-Methods': 'GET',
        'Access-Control-Max-Age': '86400',
      })
      return res.end()
    }

    if (path === '/healthz' && method === 'GET') {
      await db.ping()
      return send(res, 200, { ok: true })
    }

    // ---- Nodes share a result ----------------------------------------------
    if (path === '/api/v1/results' && method === 'POST') {
      const address = clientAddress(req)
      if (!byAddress.take(address)) {
        return send(res, 429, { success: false, error: 'Too many results from this address. Try again later.' })
      }
      const body = await readJson(req)
      const sub = validateSubmission(body)
      if (!byNode.take(sub.node_id)) {
        return send(res, 429, { success: false, error: 'Too many results from this node today. Try again tomorrow.' })
      }
      sub.score = scoreSubmission(sub)
      const { id, duplicate } = await db.insert(sub)
      if (duplicate) {
        return send(res, 409, { success: false, error: 'This result has already been shared.' })
      }
      const { rank, total } = await db.rank(sub.benchmark_type, sub.score)
      return send(res, 201, { success: true, id, score: sub.score, rank, total })
    }

    // ---- Public reading (opboreal.ca) ---------------------------------------
    if (path === '/api/v1/results' && method === 'GET') {
      return send(res, 200, await db.list(listParams(url, false)), cors(req))
    }
    if (path === '/api/v1/stats' && method === 'GET') {
      return send(res, 200, await db.stats(), cors(req))
    }
    let m = /^\/api\/v1\/results\/([^/]+)$/.exec(path)
    if (m && method === 'GET') {
      if (!UUID.test(m[1])) return send(res, 404, { error: 'Not found' })
      const row = await db.get(m[1])
      return row ? send(res, 200, row, cors(req)) : send(res, 404, { error: 'Not found' }, cors(req))
    }

    // ---- Admin (the website's admin, server to server) ----------------------
    if (path.startsWith('/api/v1/admin/')) {
      if (!isAdmin(req)) return send(res, 401, { error: 'Not authorised' })
      if (path === '/api/v1/admin/results' && method === 'GET') {
        return send(res, 200, await db.list(listParams(url, true)))
      }
      m = /^\/api\/v1\/admin\/results\/([^/]+)$/.exec(path)
      if (m && UUID.test(m[1])) {
        if (method === 'GET') {
          const row = await db.get(m[1], { admin: true })
          return row ? send(res, 200, row) : send(res, 404, { error: 'Not found' })
        }
        if (method === 'PATCH') {
          const patch = validateAdminPatch(await readJson(req))
          const row = await db.update(m[1], patch)
          return row ? send(res, 200, row) : send(res, 404, { error: 'Not found' })
        }
        if (method === 'DELETE') {
          return (await db.remove(m[1])) ? send(res, 200, { success: true }) : send(res, 404, { error: 'Not found' })
        }
      }
    }

    return send(res, 404, { error: 'Not found' })
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (err instanceof ValidationError || err?.statusCode === 413) {
        return send(res, err.statusCode ?? 400, { success: false, error: err.message })
      }
      console.error('[benchmark-receiver]', err?.message ?? err)
      if (!res.headersSent) send(res, 500, { success: false, error: 'Something went wrong. Try again later.' })
    })
  })
}

// Started directly (npm start / Docker).
if (import.meta.url === `file://${process.argv[1]}`) {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }
  const adminToken = process.env.ADMIN_TOKEN ?? ''
  if (adminToken && adminToken.length < 32) {
    console.error('ADMIN_TOKEN must be at least 32 characters')
    process.exit(1)
  }
  const db = createDb(databaseUrl)
  await db.migrate()
  const server = createServer({
    db,
    adminToken: adminToken || null,
    corsOrigins: (process.env.CORS_ORIGINS ?? 'https://opboreal.ca,https://www.opboreal.ca')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    trustProxy: process.env.TRUST_PROXY === '1',
    limits: {
      perAddressPerHour: Number(process.env.LIMIT_PER_ADDRESS_PER_HOUR ?? 10),
      perNodePerDay: Number(process.env.LIMIT_PER_NODE_PER_DAY ?? 20),
    },
  })
  const port = Number(process.env.PORT ?? 3000)
  server.listen(port, () => console.log(`[benchmark-receiver] listening on ${port}`))
  const stop = () => server.close(() => db.close().then(() => process.exit(0)))
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}

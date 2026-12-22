// Postgres access for the benchmark service. Every query is parameterised.
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')

// Columns anyone may read. node_id, admin_note and hidden stay private.
export const PUBLIC_COLUMNS = [
  'id', 'received_at', 'ran_at', 'benchmark_type', 'score', 'boreal_version', 'benchmark_version',
  'cpu_model', 'cpu_cores', 'cpu_threads', 'cpu_architecture', 'ram_gb', 'disk_type',
  'gpu_model', 'gpu_compute_detected', 'os_name', 'os_version', 'run_environment', 'storage_path_type',
  'cpu_events_single', 'cpu_events_multi', 'memory_ops_per_sec',
  'disk_read_mb_per_sec', 'disk_write_mb_per_sec',
  'ai_tokens_per_second', 'ai_time_to_first_token_ms', 'ai_model', 'ollama_version',
  'builder_tag', 'label', 'featured',
]
const ADMIN_COLUMNS = [...PUBLIC_COLUMNS, 'node_id', 'hidden', 'admin_note', 'client_score', 'updated_at']

const INSERT_COLUMNS = [
  'schema_version', 'node_id', 'boreal_version', 'benchmark_version', 'benchmark_type', 'ran_at',
  'cpu_model', 'cpu_cores', 'cpu_threads', 'cpu_architecture', 'ram_gb', 'disk_type', 'gpu_model',
  'gpu_compute_detected', 'os_name', 'os_version', 'run_environment', 'storage_path_type',
  'cpu_events_single', 'cpu_events_multi', 'cpu_benchmark_threads', 'cpu_total_events', 'cpu_total_time',
  'memory_ops_per_sec', 'memory_threads', 'disk_read_mb_per_sec', 'disk_write_mb_per_sec',
  'ai_tokens_per_second', 'ai_time_to_first_token_ms', 'ai_model',
  'sysbench_digest', 'ollama_version', 'client_score', 'builder_tag', 'score',
]

const SORTS = {
  score: 'score DESC, received_at DESC',
  recent: 'received_at DESC',
}

export function createDb(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 5 })

  return {
    pool,

    async migrate() {
      await pool.query(SCHEMA)
    },

    async ping() {
      await pool.query('SELECT 1')
    },

    /** Insert a validated, scored submission. Returns { id, duplicate }. */
    async insert(sub) {
      const id = randomUUID()
      const cols = ['id', ...INSERT_COLUMNS]
      const values = [id, ...INSERT_COLUMNS.map((c) => sub[c] ?? null)]
      const params = values.map((_, i) => `$${i + 1}`)
      const res = await pool.query(
        `INSERT INTO benchmark_results (${cols.join(', ')}) VALUES (${params.join(', ')})
         ON CONFLICT (node_id, benchmark_type, ran_at) DO NOTHING RETURNING id`,
        values
      )
      return res.rowCount === 1 ? { id, duplicate: false } : { id: null, duplicate: true }
    },

    /** Place of a score among visible results of the same type (1 = best). */
    async rank(type, score) {
      const res = await pool.query(
        `SELECT
           count(*) FILTER (WHERE score > $2)::int + 1 AS rank,
           count(*)::int AS total
         FROM benchmark_results WHERE benchmark_type = $1 AND NOT hidden`,
        [type, score]
      )
      return res.rows[0]
    },

    async list({ type, sort = 'score', limit = 50, offset = 0, admin = false, includeHidden = false, q = null }) {
      const where = []
      const args = []
      if (type) {
        args.push(type)
        where.push(`benchmark_type = $${args.length}`)
      }
      if (!(admin && includeHidden)) where.push('NOT hidden')
      if (q) {
        args.push(`%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`)
        const n = args.length
        where.push(`(cpu_model ILIKE $${n} OR coalesce(gpu_model, '') ILIKE $${n} OR coalesce(builder_tag, '') ILIKE $${n} OR coalesce(label, '') ILIKE $${n})`)
      }
      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
      const cols = (admin ? ADMIN_COLUMNS : PUBLIC_COLUMNS).join(', ')
      const order = SORTS[sort] ?? SORTS.score
      const total = await pool.query(`SELECT count(*)::int AS n FROM benchmark_results ${whereSql}`, args)
      args.push(limit, offset)
      const rows = await pool.query(
        `SELECT ${cols} FROM benchmark_results ${whereSql}
         ORDER BY featured DESC, ${order} LIMIT $${args.length - 1} OFFSET $${args.length}`,
        args
      )
      return { total: total.rows[0].n, results: rows.rows }
    },

    async get(id, { admin = false } = {}) {
      const cols = (admin ? ADMIN_COLUMNS : PUBLIC_COLUMNS).join(', ')
      const res = await pool.query(
        `SELECT ${cols} FROM benchmark_results WHERE id = $1 ${admin ? '' : 'AND NOT hidden'}`,
        [id]
      )
      return res.rows[0] ?? null
    },

    async stats() {
      const res = await pool.query(
        `SELECT benchmark_type,
                count(*)::int AS count,
                percentile_cont(0.5) WITHIN GROUP (ORDER BY score) AS median_score,
                max(score) AS top_score
         FROM benchmark_results WHERE NOT hidden GROUP BY benchmark_type`
      )
      const byType = {}
      let total = 0
      for (const r of res.rows) {
        total += r.count
        byType[r.benchmark_type] = {
          count: r.count,
          median_score: r.median_score === null ? null : Math.round(r.median_score * 10) / 10,
          top_score: r.top_score,
        }
      }
      return { total, by_type: byType }
    },

    async update(id, patch) {
      const keys = Object.keys(patch)
      const sets = keys.map((k, i) => `${k} = $${i + 2}`)
      const res = await pool.query(
        `UPDATE benchmark_results SET ${sets.join(', ')}, updated_at = now() WHERE id = $1
         RETURNING ${ADMIN_COLUMNS.join(', ')}`,
        [id, ...keys.map((k) => patch[k])]
      )
      return res.rows[0] ?? null
    },

    async remove(id) {
      const res = await pool.query('DELETE FROM benchmark_results WHERE id = $1', [id])
      return res.rowCount === 1
    },

    async close() {
      await pool.end()
    },
  }
}

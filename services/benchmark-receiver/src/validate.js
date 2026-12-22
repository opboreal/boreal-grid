// Checks one shared benchmark result before it is stored.
//
// Keep in step with admin/app/boreal/benchmark_share.ts, which builds the
// submission on the node. Unknown fields are dropped, not stored.
//
// These checks keep out broken and impossible results. They are not proof that
// a result is honest: the dashboard is open source, so anyone can send a
// well-formed result. Admins can hide or delete any result.

export const SCHEMA_VERSION = 1

const NODE_ID = /^[a-f0-9-]{16,64}$/
const BUILDER_TAG = /^[A-Za-z]+-[A-Za-z]+-\d{4}$/
const VERSION = /^[0-9A-Za-z.+_-]{1,32}$/

export class ValidationError extends Error {
  constructor(message) {
    super(message)
    this.statusCode = 400
  }
}

function fail(message) {
  throw new ValidationError(message)
}

function text(body, key, { max = 200, nullable = false } = {}) {
  const v = body[key]
  if (v === null || v === undefined || v === '') {
    if (nullable) return null
    fail(`${key} is required`)
  }
  if (typeof v !== 'string') fail(`${key} must be text`)
  // Printable text only; no control characters.
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(v)) fail(`${key} has characters that are not allowed`)
  const trimmed = v.trim()
  if (trimmed.length > max) fail(`${key} is too long`)
  return trimmed
}

function num(body, key, { min = 0, max, integer = false, nullable = false, positive = true } = {}) {
  const v = body[key]
  if (v === null || v === undefined) {
    if (nullable) return null
    fail(`${key} is required`)
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${key} must be a number`)
  if (integer && !Number.isInteger(v)) fail(`${key} must be a whole number`)
  if (positive && !(v > 0)) fail(`${key} must be above zero`)
  if (v < min || (max !== undefined && v > max)) fail(`${key} is out of range`)
  return v
}

function bool(body, key) {
  const v = body[key]
  if (v === null || v === undefined) return null
  if (typeof v !== 'boolean') fail(`${key} must be true or false`)
  return v
}

/**
 * Returns a clean submission with only the known fields, or throws ValidationError.
 */
export function validateSubmission(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('The body must be a JSON object')
  if (body.schema_version !== SCHEMA_VERSION) fail(`schema_version must be ${SCHEMA_VERSION}`)

  const nodeId = text(body, 'node_id', { max: 64 }).toLowerCase()
  if (!NODE_ID.test(nodeId)) fail('node_id must be a random hexadecimal ID')

  const type = body.benchmark_type
  if (type !== 'full' && type !== 'system') fail('benchmark_type must be full or system')
  const isFull = type === 'full'

  let ranAt = null
  if (body.ran_at !== null && body.ran_at !== undefined) {
    const s = text(body, 'ran_at', { max: 40 })
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) fail('ran_at must be a date')
    // A little allowance for clocks that run fast.
    if (d.getTime() > Date.now() + 24 * 3600 * 1000) fail('ran_at is in the future')
    ranAt = d.toISOString()
  }

  const borealVersion = text(body, 'boreal_version', { max: 32 })
  if (!VERSION.test(borealVersion)) fail('boreal_version is not a version')
  const benchmarkVersion = text(body, 'benchmark_version', { max: 32 })
  if (!VERSION.test(benchmarkVersion)) fail('benchmark_version is not a version')

  let builderTag = text(body, 'builder_tag', { max: 40, nullable: true })
  if (builderTag !== null && !BUILDER_TAG.test(builderTag)) fail('builder_tag is not a Builder Tag')

  const diskType = text(body, 'disk_type', { max: 20 })
  if (!/^[a-z0-9_-]+$/i.test(diskType)) fail('disk_type is not a disk type')

  const out = {
    schema_version: SCHEMA_VERSION,
    node_id: nodeId,
    boreal_version: borealVersion,
    benchmark_version: benchmarkVersion,
    benchmark_type: type,
    ran_at: ranAt,

    cpu_model: text(body, 'cpu_model', { max: 200 }),
    cpu_cores: num(body, 'cpu_cores', { min: 1, max: 1024, integer: true }),
    cpu_threads: num(body, 'cpu_threads', { min: 1, max: 4096, integer: true }),
    cpu_architecture: text(body, 'cpu_architecture', { max: 32, nullable: true }),
    ram_gb: num(body, 'ram_gb', { min: 0, max: 65536, integer: true, positive: false }),
    disk_type: diskType,
    gpu_model: text(body, 'gpu_model', { max: 200, nullable: true }),
    gpu_compute_detected: bool(body, 'gpu_compute_detected'),
    os_name: text(body, 'os_name', { max: 100, nullable: true }),
    os_version: text(body, 'os_version', { max: 100, nullable: true }),
    run_environment: text(body, 'run_environment', { max: 50, nullable: true }),
    storage_path_type: text(body, 'storage_path_type', { max: 50, nullable: true }),

    cpu_events_single: num(body, 'cpu_events_single', { max: 1e7 }),
    cpu_events_multi: num(body, 'cpu_events_multi', { max: 1e9 }),
    cpu_benchmark_threads: num(body, 'cpu_benchmark_threads', { max: 4096, integer: true }),
    cpu_total_events: num(body, 'cpu_total_events', { max: 1e13 }),
    cpu_total_time: num(body, 'cpu_total_time', { max: 1e6 }),
    memory_ops_per_sec: num(body, 'memory_ops_per_sec', { max: 1e12 }),
    memory_threads: num(body, 'memory_threads', { max: 4096, integer: true }),
    disk_read_mb_per_sec: num(body, 'disk_read_mb_per_sec', { max: 1e6 }),
    disk_write_mb_per_sec: num(body, 'disk_write_mb_per_sec', { max: 1e6 }),

    ai_tokens_per_second: num(body, 'ai_tokens_per_second', { max: 1e5, nullable: !isFull }),
    ai_time_to_first_token_ms: num(body, 'ai_time_to_first_token_ms', { max: 3.6e6, nullable: !isFull }),
    ai_model: text(body, 'ai_model', { max: 200, nullable: true }),

    sysbench_digest: text(body, 'sysbench_digest', { max: 100 }),
    ollama_version: text(body, 'ollama_version', { max: 32, nullable: true }),
    client_score: num(body, 'client_score', { max: 1e7, nullable: true }),
    builder_tag: builderTag,
  }

  if (out.cpu_threads < out.cpu_cores) fail('cpu_threads is below cpu_cores')
  if (!isFull) {
    // A System benchmark has no AI part; ignore anything sent for it.
    out.ai_tokens_per_second = null
    out.ai_time_to_first_token_ms = null
    out.ai_model = null
    out.ollama_version = null
    out.client_score = null
  }
  return out
}

/** Fields an admin may change, with their checks. */
export function validateAdminPatch(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('The body must be a JSON object')
  const out = {}
  if ('hidden' in body) {
    if (typeof body.hidden !== 'boolean') fail('hidden must be true or false')
    out.hidden = body.hidden
  }
  if ('featured' in body) {
    if (typeof body.featured !== 'boolean') fail('featured must be true or false')
    out.featured = body.featured
  }
  if ('label' in body) out.label = text(body, 'label', { max: 120, nullable: true })
  if ('admin_note' in body) out.admin_note = text(body, 'admin_note', { max: 2000, nullable: true })
  if ('builder_tag' in body) {
    const tag = text(body, 'builder_tag', { max: 40, nullable: true })
    if (tag !== null && !BUILDER_TAG.test(tag)) fail('builder_tag is not a Builder Tag')
    out.builder_tag = tag
  }
  if ('cpu_model' in body) out.cpu_model = text(body, 'cpu_model', { max: 200 })
  if ('gpu_model' in body) out.gpu_model = text(body, 'gpu_model', { max: 200, nullable: true })
  if (Object.keys(out).length === 0) fail('Nothing to change')
  return out
}

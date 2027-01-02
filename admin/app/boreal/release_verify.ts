/*
 * Op BOREAL signed releases (ADR 0008), added 2027-01-01; not part of upstream NOMAD.
 *
 * Checks a release manifest's minisign stamp and its files, in the dashboard, with
 * Node's own crypto (Ed25519 and BLAKE2b-512). Same rules as release/manifest/lib.mjs
 * and bench/verify-release.sh in boreal-dev; tests/unit/boreal_release_verify.spec.ts
 * runs it against stamps made by the real minisign program.
 */
import { createHash, createPublicKey, verify as edVerify } from 'node:crypto'
import { createReadStream } from 'node:fs'

export type ManifestFile = { path: string; sha256: string; size: number }
export type ManifestImage = { service: string; ref: string; digest: string; platforms?: string[] }
export type ReleaseManifest = {
  format: number
  product: string
  version: string
  created: string
  source_commit: string | null
  install: { archive_url: string }
  next_public_key: string | null
  images: ManifestImage[]
  files: ManifestFile[]
}

const lines = (text: string) =>
  String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('untrusted comment:'))

export function parsePublicKey(text: string): { keyId: Buffer; publicKey: Buffer; line: string } {
  const line = lines(text)[0] ?? ''
  const raw = Buffer.from(line, 'base64')
  if (raw.length !== 42 || raw.subarray(0, 2).toString('latin1') !== 'Ed') {
    throw new Error('not a minisign Ed25519 public key')
  }
  return { keyId: raw.subarray(2, 10), publicKey: raw.subarray(10, 42), line }
}

export const isPlaceholderKey = (text: string) => /REPLACE_WITH_OP_BOREAL_PUBLIC_KEY/.test(text)

const keyIdHex = (id: Buffer) => Buffer.from(id).reverse().toString('hex').toUpperCase()

/**
 * Check a minisign stamp over `data` with any of the trusted keys. Returns the
 * trusted comment. Throws a plain reason when it does not check out.
 */
export function verifyMinisign(data: Buffer, signatureText: string, trustedKeys: string[]): string {
  const l = lines(signatureText)
  if (l.length < 3 || !l[1].startsWith('trusted comment: ')) throw new Error('not a minisign stamp')
  const raw = Buffer.from(l[0], 'base64')
  const alg = raw.subarray(0, 2).toString('latin1')
  if (raw.length !== 74 || (alg !== 'ED' && alg !== 'Ed')) throw new Error('unknown stamp type')
  const keyId = raw.subarray(2, 10)
  const signature = raw.subarray(10, 74)
  const comment = l[1].slice('trusted comment: '.length)
  const globalSig = Buffer.from(l[2], 'base64')
  if (globalSig.length !== 64) throw new Error('bad stamp comment signature')

  const usable = trustedKeys.filter((k) => k && !isPlaceholderKey(k)).map(parsePublicKey)
  if (!usable.length) throw new Error('this node has no Op BOREAL release key yet')
  const pk = usable.find((k) => k.keyId.equals(keyId))
  if (!pk) throw new Error(`stamped with key ${keyIdHex(keyId)}, which this node does not trust`)
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: pk.publicKey.toString('base64url') },
    format: 'jwk',
  })
  const message = alg === 'ED' ? createHash('blake2b512').update(data).digest() : data
  if (!edVerify(null, message, key, signature))
    throw new Error('the stamp does not match the manifest')
  if (!edVerify(null, Buffer.concat([signature, Buffer.from(comment, 'utf8')]), key, globalSig)) {
    throw new Error('the stamp comment was changed')
  }
  return comment
}

export function isSafeRelativePath(p: unknown): p is string {
  if (typeof p !== 'string' || p === '' || /[\\\0"\r\n]/.test(p)) return false
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false
  return p.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

const VERSION = /^\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/

/** Parse and check a stamped manifest's shape. Throws a plain reason. */
export function parseManifest(data: Buffer): ReleaseManifest {
  let m: any
  try {
    m = JSON.parse(data.toString('utf8'))
  } catch {
    throw new Error('the manifest is not valid JSON')
  }
  if (!m || typeof m !== 'object') throw new Error('the manifest is not an object')
  if (m.format !== 1) throw new Error(`manifest format ${m.format} is newer than this node reads`)
  if (typeof m.version !== 'string' || !VERSION.test(m.version))
    throw new Error('the manifest has no valid version')
  if (!Array.isArray(m.files) || !m.files.length) throw new Error('the manifest lists no files')
  const seen = new Set<string>()
  for (const f of m.files) {
    if (!isSafeRelativePath(f?.path) || seen.has(f.path))
      throw new Error(`the manifest lists an unsafe path`)
    seen.add(f.path)
    if (!/^[0-9a-f]{64}$/.test(f?.sha256 ?? '') || !Number.isSafeInteger(f?.size) || f.size < 0) {
      throw new Error(`the manifest entry for ${f.path} is not valid`)
    }
  }
  if (!Array.isArray(m.images)) throw new Error('the manifest lists no images')
  for (const i of m.images) {
    if (
      typeof i?.service !== 'string' ||
      typeof i?.ref !== 'string' ||
      i.ref.includes('@') ||
      !/^sha256:[0-9a-f]{64}$/.test(i?.digest ?? '')
    ) {
      throw new Error('the manifest lists an image that is not pinned by digest')
    }
  }
  if (typeof m.install?.archive_url !== 'string')
    throw new Error('the manifest has no download address')
  return m as ReleaseManifest
}

/**
 * Check a manifest and its stamp together: stamp first, then shape, then that
 * the stamp comment names the same version. Returns the manifest.
 */
export function verifyManifest(
  data: Buffer,
  signatureText: string,
  trustedKeys: string[]
): ReleaseManifest {
  const comment = verifyMinisign(data, signatureText, trustedKeys)
  const m = parseManifest(data)
  if (!comment.startsWith(`opboreal-grid ${m.version} `))
    throw new Error('the stamp names another version')
  return m
}

export async function sha256File(path: string): Promise<{ sha256: string; size: number }> {
  const h = createHash('sha256')
  let size = 0
  await new Promise<void>((resolve, reject) => {
    createReadStream(path)
      .on('data', (c) => {
        h.update(c)
        size += c.length
      })
      .on('error', reject)
      .on('end', () => resolve())
  })
  return { sha256: h.digest('hex'), size }
}

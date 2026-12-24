#!/usr/bin/env node
// Fill in `sha256` for catalog packs that Kiwix publishes a checksum for
// (Op BOREAL, 2026-12-22). Run it on a machine that can reach download.kiwix.org:
//
//   node catalog/tools/fill-sha256.mjs            # fill missing checksums
//   node catalog/tools/fill-sha256.mjs --check    # report only, change nothing
//   node catalog/tools/fill-sha256.mjs --refresh  # also re-fetch existing ones
//   node catalog/tools/fill-sha256.mjs --latest   # also fix dead links (see below)
//
// No Node.js on the machine? With Docker, from the repository folder:
//   docker run --rm -v "$PWD/catalog:/catalog" node:22-alpine node /catalog/tools/fill-sha256.mjs
//
// For each pack or Wikipedia option whose `url` is on download.kiwix.org, it
// reads `<url>.sha256` (Kiwix publishes one next to each file) and writes the
// value into every entry with that same url, in en/ and fr/. A pack whose
// checksum can't be fetched (missing file, wrong name) is reported and left as
// it is. Review the diff before committing: a checksum pins installs of that
// pack to that exact file (admin/app/utils/zim_download_resolution.ts).
//
// --latest (added 2026-12-22): when a pack's file is gone from Kiwix (404),
// read Kiwix's folder listing, take the newest file with the same name and
// update the entry's url, version, size_mb and sha256 together. Packs whose
// file still exists are left on their current version. When no file with that
// name is in the folder, it lists files whose names start the same way, so you
// can fix the entry by hand.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const files = ['en', 'fr'].flatMap((l) =>
  ['kiwix-categories.json', 'wikipedia.json', 'maps.json'].map((f) => join(root, l, f))
)
const args = new Set(process.argv.slice(2))
const checkOnly = args.has('--check')
const refresh = args.has('--refresh')
const latest = args.has('--latest')
const UA = { 'User-Agent': 'OpBOREAL-catalog-tool/1.0' }
const HEX = /^[0-9a-f]{64}$/

/** Every object in the file that has a url (packs, Wikipedia options). */
function entries(doc) {
  const out = []
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') {
      if (typeof v.url === 'string' && ('size_mb' in v || 'version' in v)) out.push(v)
      Object.values(v).forEach(walk)
    }
  }
  walk(doc)
  return out
}

/** Copy of `entry` with sha256 placed right after size_mb (or url). */
function withSha(entry, sha) {
  const anchor = 'size_mb' in entry ? 'size_mb' : 'url'
  const next = {}
  for (const [k, v] of Object.entries(entry)) {
    if (k === 'sha256') continue
    next[k] = v
    if (k === anchor) next.sha256 = sha
  }
  return next
}

async function fetchSha(url) {
  const res = await fetch(`${url}.sha256`, { headers: UA })
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`)
    err.status = res.status
    throw err
  }
  const text = (await res.text()).trim().split(/\s+/)[0].toLowerCase()
  if (!HEX.test(text)) throw new Error('reply is not a SHA-256')
  return text
}

const docs = files.map((f) => ({ file: f, doc: JSON.parse(readFileSync(f, 'utf8')) }))
const urls = new Set()
for (const { doc } of docs) {
  for (const e of entries(doc)) {
    let host
    try {
      host = new URL(e.url).hostname
    } catch {
      continue
    }
    if (host === 'download.kiwix.org' && (refresh || !e.sha256)) urls.add(e.url)
  }
}

/** `name_2026-10.zim` -> { stem: 'name', version: '2026-10' }, or null. */
function splitName(file) {
  const m = /^(.+)_(\d{4}-\d{2})\.zim$/.exec(file)
  return m ? { stem: m[1], version: m[2] } : null
}

/** File names in a Kiwix folder listing (an HTML index page). */
async function folderFiles(folderUrl) {
  const res = await fetch(folderUrl, { headers: UA })
  if (!res.ok) throw new Error(`folder listing HTTP ${res.status}`)
  const html = await res.text()
  const names = new Set()
  for (const m of html.matchAll(/href="([^"?#/]+\.zim)"/g)) names.add(decodeURIComponent(m[1]))
  return [...names]
}

/** Size in bytes of a file (HEAD, following Kiwix's redirect to a mirror). */
async function fileSize(url) {
  const res = await fetch(url, { method: 'HEAD', headers: UA, redirect: 'follow' })
  if (!res.ok) throw new Error(`HEAD HTTP ${res.status}`)
  const n = Number(res.headers.get('content-length'))
  if (!Number.isFinite(n) || n <= 0) throw new Error('no file size')
  return n
}

/** Newest file in the same folder with the same name; null when there is none. */
async function newestReplacement(url) {
  const folder = url.slice(0, url.lastIndexOf('/') + 1)
  const current = splitName(url.split('/').pop())
  if (!current) return { candidates: [] }
  const files = await folderFiles(folder)
  const same = files
    .map((f) => ({ f, p: splitName(f) }))
    .filter((x) => x.p && x.p.stem === current.stem)
    .sort((a, b) => (a.p.version < b.p.version ? 1 : -1))
  if (same.length === 0) {
    const prefix = current.stem.split('_')[0]
    return { candidates: files.filter((f) => f.startsWith(prefix)).sort().slice(-10) }
  }
  const newUrl = folder + same[0].f
  const sha = await fetchSha(newUrl)
  const bytes = await fileSize(newUrl)
  return { url: newUrl, version: same[0].p.version, size_mb: Math.round(bytes / 1024 / 1024), sha256: sha }
}

const found = new Map()
const moved = new Map() // old url -> { url, version, size_mb, sha256 }
let failed = 0
for (const url of urls) {
  const file = url.split('/').pop()
  try {
    const sha = await fetchSha(url)
    found.set(url, sha)
    console.log(`ok    ${file}  ${sha}`)
  } catch (err) {
    if (latest && err.status === 404) {
      try {
        const r = await newestReplacement(url)
        if (r.url) {
          moved.set(url, r)
          console.log(`NEW   ${file}  ->  ${r.url.split('/').pop()}  (${r.size_mb} MB)  ${r.sha256}`)
          continue
        }
        failed++
        console.log(`MISS  ${file}  (no file with this name in Kiwix's folder)`)
        if (r.candidates.length) console.log(`      similar names: ${r.candidates.join(', ')}`)
        continue
      } catch (err2) {
        failed++
        console.log(`MISS  ${file}  (${err2.message})`)
        continue
      }
    }
    failed++
    console.log(`MISS  ${file}  (${err.message})${err.status === 404 ? '  try --latest' : ''}`)
  }
}

let changed = 0
for (const d of docs) {
  let touched = false
  const replace = (v) => {
    if (Array.isArray(v)) return v.map(replace)
    if (v && typeof v === 'object') {
      const mapped = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, replace(x)]))
      if (typeof v.url === 'string' && moved.has(v.url)) {
        const r = moved.get(v.url)
        touched = true
        changed++
        return withSha({ ...mapped, url: r.url, version: r.version, size_mb: r.size_mb }, r.sha256)
      }
      if (typeof v.url === 'string' && found.has(v.url) && v.sha256 !== found.get(v.url)) {
        touched = true
        changed++
        return withSha(mapped, found.get(v.url))
      }
      return mapped
    }
    return v
  }
  const next = replace(d.doc)
  if (touched && !checkOnly) writeFileSync(d.file, JSON.stringify(next, null, 2) + '\n')
}

console.log(
  `\n${found.size} checksum(s) fetched, ${moved.size} dead link(s) moved to a newer file, ${failed} missing, ` +
    `${changed} entr${changed === 1 ? 'y' : 'ies'} ` +
    (checkOnly ? 'would change (--check: nothing written).' : 'updated.')
)
process.exit(failed > 0 ? 2 : 0)

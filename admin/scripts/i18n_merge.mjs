#!/usr/bin/env node
// Added by Op BOREAL (ADR 0006, decision 14): fold a "Download my changes" file
// from Settings > Language > Edit interface text into the shipped language files.
// Usage: npm run i18n:merge -- <export.json> [--locale fr]
// Only keys that exist in English are merged, and only when the placeholders match.
// Review the git diff before committing.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'lang')
const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
const flag = args.indexOf('--locale')
if (!file) {
  console.error('Usage: npm run i18n:merge -- <export.json> [--locale <code>]')
  process.exit(2)
}
const data = JSON.parse(readFileSync(file, 'utf8'))
const code = flag >= 0 ? args[flag + 1] : data?._export?.locale
if (!code || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(code) || !existsSync(join(root, code))) {
  console.error(`No language folder for "${code}". Pass --locale <code>.`)
  process.exit(2)
}

const markers = (s) =>
  [
    ...new Set([
      ...[...s.matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/g)].map((m) => `{{${m[1]}}}`),
      ...[...s.matchAll(/<\/?(\d+)\s*\/?>/g)].map((m) => `<${m[1]}>`),
    ]),
  ]
    .sort()
    .join(' ')

function walk(tree, prefix, out) {
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, key, out)
    else if (typeof v === 'string') out.push([key, v])
  }
  return out
}
function get(obj, parts) {
  for (const p of parts) obj = obj && typeof obj === 'object' ? obj[p] : undefined
  return obj
}
function set(obj, parts, value) {
  for (const p of parts.slice(0, -1)) obj = obj[p] && typeof obj[p] === 'object' ? obj[p] : (obj[p] = {})
  obj[parts[parts.length - 1]] = value
}

let merged = 0
let skipped = 0
for (const [ns, tree] of Object.entries(data)) {
  if (ns.startsWith('_') || !tree || typeof tree !== 'object') continue
  const enPath = join(root, 'en', `${ns}.json`)
  if (!/^[\w-]+$/.test(ns) || !existsSync(enPath)) {
    console.warn(`skip namespace ${ns}: not in English`)
    skipped += walk(tree, '', []).length
    continue
  }
  const english = JSON.parse(readFileSync(enPath, 'utf8'))
  const target = join(root, code, `${ns}.json`)
  const current = existsSync(target) ? JSON.parse(readFileSync(target, 'utf8')) : {}
  let changed = false
  for (const [key, text] of walk(tree, '', [])) {
    const parts = key.split('.')
    const en = get(english, parts)
    if (typeof en !== 'string') {
      console.warn(`skip ${ns}:${key}: not in English`)
      skipped++
    } else if (!text.trim() || markers(en) !== markers(text)) {
      console.warn(`skip ${ns}:${key}: placeholders differ from English`)
      skipped++
    } else if (get(current, parts) !== text) {
      set(current, parts, text)
      changed = true
      merged++
    }
  }
  if (changed) writeFileSync(target, JSON.stringify(current, null, 2) + '\n')
}
console.log(`${code}: ${merged} merged, ${skipped} skipped. Run npm run i18n:check, then review the diff.`)

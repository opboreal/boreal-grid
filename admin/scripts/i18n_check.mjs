#!/usr/bin/env node
// Added by Op BOREAL (ADR 0006): compare every language's message files with English.
// Usage: node scripts/i18n_check.mjs   (exit code 1 if anything is missing or broken)
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'lang')
const base = 'en'
let problems = 0

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out)
    else out[key] = v
  }
  return out
}
// Plural suffixes differ by language; compare on the stem.
const stem = (k) => k.replace(/_(zero|one|two|few|many|other)$/, '')
const placeholders = (s) => (typeof s === 'string' ? [...s.matchAll(/\{\{\s*(\w+)/g)].map((m) => m[1]).sort().join(',') : '')

function load(code) {
  const out = {}
  for (const f of readdirSync(join(root, code))) {
    if (!f.endsWith('.json') || f.startsWith('_')) continue
    try {
      out[f.slice(0, -5)] = flatten(JSON.parse(readFileSync(join(root, code, f), 'utf8')))
    } catch (e) {
      console.log(`${code}/${f}: invalid JSON (${e.message})`)
      problems++
    }
  }
  return out
}

const langs = readdirSync(root).filter((d) => existsSync(join(root, d, '_meta.json')))
const en = load(base)
for (const code of langs.filter((c) => c !== base)) {
  const other = load(code)
  for (const ns of new Set([...Object.keys(en), ...Object.keys(other)])) {
    const a = en[ns] ?? {}
    const b = other[ns] ?? {}
    const aStems = new Map(Object.keys(a).map((k) => [stem(k), k]))
    const bStems = new Map(Object.keys(b).map((k) => [stem(k), k]))
    for (const [s, k] of aStems) {
      if (!bStems.has(s)) { console.log(`${code}/${ns}: missing ${k}`); problems++ }
      else if (placeholders(a[k]) !== placeholders(b[bStems.get(s)])) {
        console.log(`${code}/${ns}: ${s} uses different {{placeholders}} than English`); problems++
      }
    }
    for (const [s, k] of bStems) if (!aStems.has(s)) { console.log(`${code}/${ns}: extra ${k} (not in English)`); problems++ }
  }
}
console.log(problems ? `${problems} problem(s)` : `OK: ${langs.join(', ')} match English`)
process.exit(problems ? 1 : 0)

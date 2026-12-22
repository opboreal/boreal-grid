/*
 * Local string overrides (added by Op BOREAL; ADR 0006, decision 14).
 *
 * A node owner can correct interface text from Settings > Language > Edit text.
 * Corrections are kept in their own file per language on the storage volume,
 * never in resources/lang/, so an update replaces the shipped files and leaves
 * local corrections in place. Each entry remembers the shipped text it replaced,
 * so the editor can flag entries whose shipped text has changed since.
 *
 * File: <BOREAL_LANG_OVERRIDES_DIR>/<code>.json (default /app/storage/boreal/lang-overrides, on the node's storage volume)
 *   { "version": 1, "strings": { "<namespace>:<key>": { "text", "base", "updatedAt" } } }
 * Keys use dots for nesting, as in code: "medical:disclaimer.title".
 *
 * Nothing here imports the app, so unit tests can load it.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type OverrideEntry = { text: string; base: string | null; updatedAt: string }
export type OverrideFile = { version: 1; strings: Record<string, OverrideEntry> }

export function overridesDir(): string {
  return process.env.BOREAL_LANG_OVERRIDES_DIR?.trim() || '/app/storage/boreal/lang-overrides'
}

function fileFor(code: string, dir = overridesDir()): string {
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code)) throw new Error('bad language code')
  return join(dir, `${code}.json`)
}

export function readOverrides(code: string, dir = overridesDir()): OverrideFile {
  try {
    const path = fileFor(code, dir)
    if (!existsSync(path)) return { version: 1, strings: {} }
    const data = JSON.parse(readFileSync(path, 'utf8'))
    const strings: Record<string, OverrideEntry> = {}
    for (const [key, v] of Object.entries<any>(data?.strings ?? {})) {
      if (typeof v?.text === 'string') {
        strings[key] = {
          text: v.text,
          base: typeof v.base === 'string' ? v.base : null,
          updatedAt: String(v.updatedAt ?? ''),
        }
      }
    }
    return { version: 1, strings }
  } catch {
    // A damaged file must never stop the dashboard; it is treated as empty.
    return { version: 1, strings: {} }
  }
}

export function writeOverrides(code: string, file: OverrideFile, dir = overridesDir()): void {
  mkdirSync(dir, { recursive: true })
  const path = fileFor(code, dir)
  const tmp = `${path}.tmp`
  writeFileSync(tmp, JSON.stringify(file, null, 2) + '\n', 'utf8')
  renameSync(tmp, path)
}

/** `{{name}}` placeholders and `<1>…</1>` tags used in a string, sorted. */
export function markersOf(text: string): string[] {
  const found = [
    ...[...text.matchAll(/\{\{\s*([^}\s,]+)[^}]*\}\}/g)].map((m) => `{{${m[1]}}}`),
    ...[...text.matchAll(/<\/?(\d+)\s*\/?>/g)].map((m) => `<${m[1]}>`),
  ]
  return [...new Set(found)].sort()
}

/** Null when `text` uses exactly the placeholders and tags of `english`, else what differs. */
export function markerProblem(english: string, text: string): { missing: string[]; extra: string[] } | null {
  const want = markersOf(english)
  const have = markersOf(text)
  const missing = want.filter((m) => !have.includes(m))
  const extra = have.filter((m) => !want.includes(m))
  return missing.length || extra.length ? { missing, extra } : null
}

/** Flatten nested message objects to "a.b.c" → text. */
export function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(out, flatten(v as any, key))
    else if (typeof v === 'string') out[key] = v
  }
  return out
}

/** Build an export: `{ "<namespace>": { nested keys } }`, the layout of resources/lang/<code>/<namespace>.json. */
export function toExport(strings: Record<string, OverrideEntry>): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {}
  for (const [full, entry] of Object.entries(strings).sort(([a], [b]) => a.localeCompare(b))) {
    const i = full.indexOf(':')
    if (i < 1) continue
    const ns = full.slice(0, i)
    const parts = full.slice(i + 1).split('.')
    let node: any = (out[ns] ??= {})
    for (const p of parts.slice(0, -1)) node = node[p] ??= {}
    node[parts[parts.length - 1]] = entry.text
  }
  return out
}

/** Read an export back into "namespace:key" → text. */
export function fromExport(data: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!data || typeof data !== 'object') return out
  for (const [ns, tree] of Object.entries(data as Record<string, unknown>)) {
    if (ns.startsWith('_') || !tree || typeof tree !== 'object') continue
    for (const [key, text] of Object.entries(flatten(tree as any))) out[`${ns}:${key}`] = text
  }
  return out
}

/*
 * Op BOREAL interface language (added by Op BOREAL; not part of upstream NOMAD).
 * Design: Op BOREAL decision record ADR 0006; developer guide in docs/boreal/I18N.md.
 *
 * Messages live in `resources/lang/<code>/<namespace>.json`. Each language
 * folder also holds `_meta.json` ({ name, intl, order }). Adding a language is
 * adding a folder: nothing here lists languages by hand.
 *
 * The language for a request is, first match wins:
 *   1. the `boreal_lang` cookie (this device's own choice),
 *   2. the browser's Accept-Language, if it names a language we have,
 *   3. the node default (settings key `ui.defaultLocale`, chosen in setup),
 *   4. BOREAL_DEFAULT_LOCALE (or the older BOREAL_CATALOG_LOCALE) from the environment,
 *   5. English.
 */
import i18next, { type TOptions } from 'i18next'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import KVStore from '#models/kv_store'
import { flatten, readOverrides } from './lang_overrides.js'

export const LOCALE_COOKIE = 'boreal_lang'
export const FALLBACK_LOCALE = 'en'

export type LocaleInfo = { code: string; name: string; intl: string; order: number }

type Resources = Record<string, Record<string, Record<string, unknown>>>

function langDir(): string {
  return app.makePath('resources', 'lang')
}

function loadAll(): { locales: LocaleInfo[]; resources: Resources; namespaces: string[] } {
  const dir = langDir()
  const locales: LocaleInfo[] = []
  const resources: Resources = {}
  const namespaces = new Set<string>()
  if (!existsSync(dir)) return { locales: [], resources, namespaces: [] }

  for (const code of readdirSync(dir)) {
    if (!/^[a-z]{2,3}(-[A-Za-z0-9]+)?$/.test(code)) continue
    const folder = join(dir, code)
    const metaPath = join(folder, '_meta.json')
    if (!existsSync(metaPath)) continue
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    locales.push({
      code,
      name: String(meta.name ?? code),
      intl: String(meta.intl ?? code),
      order: Number(meta.order ?? 99),
    })
    resources[code] = {}
    for (const file of readdirSync(folder)) {
      if (!file.endsWith('.json') || file.startsWith('_')) continue
      const ns = file.slice(0, -5)
      namespaces.add(ns)
      resources[code][ns] = JSON.parse(readFileSync(join(folder, file), 'utf8'))
    }
  }
  locales.sort((a, b) => a.order - b.order || a.code.localeCompare(b.code))
  return { locales, resources, namespaces: [...namespaces] }
}

// Loaded on first use, not at import, so modules that import this file can be
// loaded (e.g. in unit tests) before the Adonis app has booted.
let state: { loaded: ReturnType<typeof loadAll>; instance: typeof i18next } | null = null

function i18n() {
  if (state) return state
  const loaded = loadAll()
  const instance = i18next.createInstance()
  instance.init({
    // A copy: i18next writes overrides into its store, and loaded.resources must stay the shipped text.
    resources: structuredClone(loaded.resources),
    lng: FALLBACK_LOCALE,
    fallbackLng: FALLBACK_LOCALE,
    ns: loaded.namespaces.length ? loaded.namespaces : ['common'],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
    initAsync: false,
    showSupportNotice: false,
  } as any)
  state = { loaded, instance }
  for (const l of loaded.locales) applyOverrides(l.code)
  return state
}

/** Lay a language's local overrides (lang_overrides.ts) over the shipped text. */
function applyOverrides(code: string) {
  const s = state!
  for (const [full, entry] of Object.entries(readOverrides(code).strings)) {
    const i = full.indexOf(':')
    if (i < 1) continue
    s.instance.addResource(code, full.slice(0, i), full.slice(i + 1), entry.text)
  }
}

/** Shipped text of one language, flat: "namespace:key" → text (no local overrides). */
export function shippedStrings(code: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [ns, tree] of Object.entries(i18n().loaded.resources[code] ?? {})) {
    for (const [key, text] of Object.entries(flatten(tree as any))) out[`${ns}:${key}`] = text
  }
  return out
}

/** Re-read overrides after the editor saves: restore shipped text, then lay overrides on again. */
export function reloadOverrides(code: string) {
  const s = i18n()
  for (const [ns, tree] of Object.entries(s.loaded.resources[code] ?? {})) {
    s.instance.addResourceBundle(code, ns, structuredClone(tree), true, true)
  }
  applyOverrides(code)
}

/** Overrides for one language as "namespace:key" → text, for the pages (shared prop). */
export function overrideTexts(code: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(readOverrides(code).strings).map(([k, v]) => [k, v.text])
  )
}

/** Languages that have a folder in resources/lang, in display order. */
export function availableLocales(): LocaleInfo[] {
  const { loaded } = i18n()
  return loaded.locales.length
    ? loaded.locales
    : [{ code: FALLBACK_LOCALE, name: 'English', intl: 'en-CA', order: 1 }]
}

/** Returns the code if we have that language, matching `fr-CA` to `fr`. */
export function normalizeLocale(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const wanted = value.trim().toLowerCase()
  const codes = availableLocales().map((l) => l.code)
  const exact = codes.find((c) => c.toLowerCase() === wanted)
  if (exact) return exact
  const base = wanted.split(/[-_]/)[0]
  return codes.find((c) => c.toLowerCase() === base) ?? null
}

export function intlLocale(code: string): string {
  return availableLocales().find((l) => l.code === code)?.intl ?? code
}

function fromCookieHeader(header: string | undefined): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === LOCALE_COOKIE) return normalizeLocale(decodeURIComponent(rest.join('=')))
  }
  return null
}

function fromAcceptLanguage(header: string | undefined): string | null {
  if (!header) return null
  const ranked = header
    .split(',')
    .map((entry) => {
      const [tag, ...params] = entry.trim().split(';')
      const q = params.find((p) => p.trim().startsWith('q='))
      return { tag, q: q ? Number(q.trim().slice(2)) : 1 }
    })
    .filter((e) => e.tag && e.q > 0)
    .sort((a, b) => b.q - a.q)
  for (const { tag } of ranked) {
    const match = normalizeLocale(tag)
    if (match) return match
  }
  return null
}

/** The node's default language: settings, then environment, then English. */
export async function nodeDefaultLocale(): Promise<string> {
  try {
    const stored = normalizeLocale(await KVStore.getValue('ui.defaultLocale'))
    if (stored) return stored
  } catch {
    // Settings table not ready (first boot, migrations); fall through.
  }
  return (
    normalizeLocale(process.env.BOREAL_DEFAULT_LOCALE) ??
    // Older images set the catalog language only; treat it as the default too.
    normalizeLocale(process.env.BOREAL_CATALOG_LOCALE) ??
    FALLBACK_LOCALE
  )
}

/** The language for this request (see the order at the top of this file). */
export async function resolveLocale(ctx: HttpContext): Promise<string> {
  return (
    fromCookieHeader(ctx.request.header('cookie')) ??
    fromAcceptLanguage(ctx.request.header('accept-language')) ??
    (await nodeDefaultLocale())
  )
}

/** Translate on the server. Missing keys fall back to English, then to the key. */
export function t(locale: string, key: string, options?: TOptions): string {
  return i18n().instance.getFixedT(normalizeLocale(locale) ?? FALLBACK_LOCALE)(key, options as any) as string
}

/** Translate a request-scoped message in the language the person is using. */
export async function tr(ctx: HttpContext, key: string, options?: TOptions): Promise<string> {
  return t(await resolveLocale(ctx), key, options)
}

/** Translate a background message (jobs, broadcasts) in the node's default language. */
export async function tNode(key: string, options?: TOptions): Promise<string> {
  return t(await nodeDefaultLocale(), key, options)
}

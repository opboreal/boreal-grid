/*
 * Op BOREAL interface language, browser side (added by Op BOREAL; ADR 0006).
 *
 * Every `resources/lang/<code>/<namespace>.json` file is bundled here, so a new
 * language is a new folder (plus its `_meta.json`) and nothing in this file
 * changes. The server decides the language for each page (see
 * app/boreal/i18n.ts) and sends it as the `locale` page prop.
 */
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { router } from '@inertiajs/react'

export const LOCALE_COOKIE = 'boreal_lang'
export const FALLBACK_LOCALE = 'en'

type Resources = Record<string, Record<string, Record<string, unknown>>>

const files = import.meta.glob('../../resources/lang/*/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Record<string, unknown>>

const resources: Resources = {}
const metas: Record<string, { name: string; intl: string; order: number }> = {}
for (const [path, data] of Object.entries(files)) {
  const match = path.match(/resources\/lang\/([^/]+)\/([^/]+)\.json$/)
  if (!match) continue
  const [, code, ns] = match
  if (ns === '_meta') {
    metas[code] = data as any
    continue
  }
  resources[code] ??= {}
  resources[code][ns] = data
}

let initialised = false

export function initI18n(locale: string) {
  if (initialised) {
    if (i18n.language !== locale) void i18n.changeLanguage(locale)
    return i18n
  }
  initialised = true
  void i18n.use(initReactI18next).init({
    // A copy, so local corrections never touch the shipped text kept in `resources`.
    resources: structuredClone(resources),
    lng: locale,
    fallbackLng: FALLBACK_LOCALE,
    defaultNS: 'common',
    ns: Object.keys(resources[FALLBACK_LOCALE] ?? { common: {} }),
    interpolation: { escapeValue: false },
    initAsync: false,
    showSupportNotice: false,
    react: { useSuspense: false },
  } as any)
  document.documentElement.lang = locale
  return i18n
}

function shipped(code: string, ns: string, key: string): string | undefined {
  let node: unknown = resources[code]?.[ns]
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : undefined
}

const applied: Record<string, Set<string>> = {}

/**
 * Apply this node's local text corrections ("ns:key" → text) for one language
 * (ADR 0006, decision 14). Corrections removed since the last page go back to
 * the shipped text, so a reset shows up without a full reload.
 */
export function applyOverrides(code: string, overrides: Record<string, string> | undefined) {
  if (!initialised) return
  const next = overrides ?? {}
  const before = applied[code] ?? new Set<string>()
  for (const id of before) {
    if (id in next) continue
    const [ns, key] = splitId(id)
    const text = shipped(code, ns, key)
    if (text !== undefined) i18n.addResource(code, ns, key, text)
    else dropKey(code, ns, key)
  }
  for (const [id, text] of Object.entries(next)) {
    const [ns, key] = splitId(id)
    i18n.addResource(code, ns, key, text)
  }
  applied[code] = new Set(Object.keys(next))
}

// No shipped text in this language: remove the correction so English shows again.
function dropKey(code: string, ns: string, key: string) {
  const parts = key.split('.')
  let node = (i18n.store.data as Resources)[code]?.[ns] as Record<string, unknown> | undefined
  for (const part of parts.slice(0, -1)) {
    if (!node || typeof node[part] !== 'object') return
    node = node[part] as Record<string, unknown>
  }
  if (node) delete node[parts[parts.length - 1]]
}

function splitId(id: string): [string, string] {
  const at = id.indexOf(':')
  return [id.slice(0, at), id.slice(at + 1)]
}

/** The Intl locale (for dates and numbers) of a language code, e.g. 'fr' → 'fr-CA'. */
export function intlLocale(code: string = i18n.language || FALLBACK_LOCALE): string {
  return metas[code]?.intl ?? code
}

/** Switch this device's language: remember it in a cookie and reload the page's data. */
export function setLocale(code: string) {
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(code)}; Path=/; Max-Age=31536000; SameSite=Lax`
  document.documentElement.lang = code
  void i18n.changeLanguage(code)
  // Server-built text (pack names, messages) follows on the next load.
  router.reload()
}

/** Format a number in the interface language. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(), options).format(value)
}

/** Format a date (Date, ms timestamp or ISO string) in the interface language. */
export function formatDate(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value)
  return new Intl.DateTimeFormat(intlLocale(), options ?? { dateStyle: 'medium' }).format(date)
}

/** Format a date and time in the interface language. */
export function formatDateTime(value: Date | number | string, options?: Intl.DateTimeFormatOptions): string {
  return formatDate(value, options ?? { dateStyle: 'medium', timeStyle: 'short' })
}

export default i18n

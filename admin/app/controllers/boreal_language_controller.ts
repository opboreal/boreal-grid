// Added by Op BOREAL: local interface text editor (ADR 0006, decision 14).
import type { HttpContext } from '@adonisjs/core/http'
import {
  FALLBACK_LOCALE,
  availableLocales,
  normalizeLocale,
  reloadOverrides,
  shippedStrings,
  tr,
} from '../boreal/i18n.js'
import {
  fromExport,
  markerProblem,
  readOverrides,
  toExport,
  writeOverrides,
} from '../boreal/lang_overrides.js'

const MAX_TEXT = 4000
const MAX_IMPORT_KEYS = 5000

export default class BorealLanguageController {
  async editor({ inertia }: HttpContext) {
    return inertia.render('settings/language-strings')
  }

  /** Every key with its English, shipped and local text for one language. */
  async strings(ctx: HttpContext) {
    const code = this.code(ctx.request.input('locale'))
    if (!code) return this.bad(ctx, 'server:language.unknown')
    const english = shippedStrings(FALLBACK_LOCALE)
    const shipped = shippedStrings(code)
    const local = readOverrides(code).strings
    const keys = Object.keys(english).sort()
    return {
      locale: code,
      rows: keys.map((key) => {
        const o = local[key]
        const ship = shipped[key] ?? null
        return {
          key,
          english: english[key],
          shipped: ship,
          override: o?.text ?? null,
          changedUpstream: o ? o.base !== ship : false,
        }
      }),
      // Overrides whose key no longer exists in English (renamed or removed upstream).
      orphans: Object.keys(local).filter((k) => !(k in english)),
    }
  }

  async save(ctx: HttpContext) {
    const code = this.code(ctx.request.input('locale'))
    const key = String(ctx.request.input('key') ?? '')
    const text = ctx.request.input('text')
    if (!code) return this.bad(ctx, 'server:language.unknown')
    const english = shippedStrings(FALLBACK_LOCALE)[key]
    if (english === undefined) return this.bad(ctx, 'server:language.unknownKey')
    if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT) {
      return this.bad(ctx, 'server:language.badText')
    }
    const problem = markerProblem(english, text)
    if (problem) {
      return this.bad(ctx, 'server:language.placeholders', {
        missing: problem.missing.join(' ') || '—',
        extra: problem.extra.join(' ') || '—',
      })
    }
    const file = readOverrides(code)
    file.strings[key] = {
      text,
      base: shippedStrings(code)[key] ?? null,
      updatedAt: new Date().toISOString(),
    }
    writeOverrides(code, file)
    reloadOverrides(code)
    return { success: true, message: await tr(ctx, 'server:language.saved') }
  }

  async reset(ctx: HttpContext) {
    const code = this.code(ctx.request.input('locale'))
    const key = String(ctx.request.input('key') ?? '')
    if (!code) return this.bad(ctx, 'server:language.unknown')
    const file = readOverrides(code)
    delete file.strings[key]
    writeOverrides(code, file)
    reloadOverrides(code)
    return { success: true, message: await tr(ctx, 'server:language.reset') }
  }

  /** Download local text in the layout of resources/lang/<code>/<namespace>.json. */
  async export(ctx: HttpContext) {
    const code = this.code(ctx.request.input('locale'))
    if (!code) return this.bad(ctx, 'server:language.unknown')
    const body = {
      _export: {
        locale: code,
        exportedAt: new Date().toISOString(),
        howTo: 'Each top-level key is a file in admin/resources/lang/<locale>/. Merge with: npm run i18n:merge -- <this file>',
      },
      ...toExport(readOverrides(code).strings),
    }
    ctx.response.header('Content-Type', 'application/json; charset=utf-8')
    ctx.response.header('Content-Disposition', `attachment; filename="op-boreal-text-${code}.json"`)
    return JSON.stringify(body, null, 2)
  }

  /** Load an export (from this node or another) as local text. Checks every entry first. */
  async import(ctx: HttpContext) {
    const code = this.code(ctx.request.input('locale'))
    if (!code) return this.bad(ctx, 'server:language.unknown')
    const entries = Object.entries(fromExport(ctx.request.input('data')))
    if (!entries.length || entries.length > MAX_IMPORT_KEYS) return this.bad(ctx, 'server:language.importEmpty')
    const english = shippedStrings(FALLBACK_LOCALE)
    const shipped = shippedStrings(code)
    const rejected: string[] = []
    const file = readOverrides(code)
    let added = 0
    for (const [key, text] of entries) {
      if (english[key] === undefined || !text.trim() || text.length > MAX_TEXT || markerProblem(english[key], text)) {
        rejected.push(key)
        continue
      }
      if (text === shipped[key]) continue // same as shipped: nothing to keep
      file.strings[key] = { text, base: shipped[key] ?? null, updatedAt: new Date().toISOString() }
      added++
    }
    writeOverrides(code, file)
    reloadOverrides(code)
    return {
      success: true,
      added,
      rejected,
      message: await tr(ctx, 'server:language.imported', { count: added, rejected: rejected.length }),
    }
  }

  private code(value: unknown): string | null {
    const code = normalizeLocale(value)
    return code && availableLocales().some((l) => l.code === code) ? code : null
  }

  private async bad(ctx: HttpContext, key: string, params?: Record<string, unknown>) {
    return ctx.response.status(400).send({ success: false, message: await tr(ctx, key, params as any) })
  }
}

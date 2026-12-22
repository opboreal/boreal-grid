// Added by Op BOREAL: local interface text editor (ADR 0006, decision 14).
// Corrections are kept on this node, on top of the shipped language files.
import { Head, router, usePage } from '@inertiajs/react'
import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import { useNotifications } from '~/context/NotificationContext'
import api from '~/lib/api'
import { FALLBACK_LOCALE } from '~/lib/i18n'
import { LanguageStringRow, UsePageProps } from '../../../types/system'

const PAGE_SIZE = 40

type Filter = 'all' | 'local' | 'changedUpstream' | 'missing'

function errorMessage(error: any, fallback: string) {
  return error?.response?.data?.message || fallback
}

export default function LanguageStringsPage() {
  const { t } = useTranslation('language')
  const { addNotification } = useNotifications()
  const queryClient = useQueryClient()
  const { locales, locale: pageLocale } = usePage().props as unknown as UsePageProps
  const firstOther = locales.find((l) => l.code !== FALLBACK_LOCALE)?.code ?? FALLBACK_LOCALE
  const [code, setCode] = useState(pageLocale !== FALLBACK_LOCALE ? pageLocale : firstOther)
  const [namespace, setNamespace] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)

  const strings = useQuery({
    queryKey: ['language-strings', code],
    queryFn: () => api.getLanguageStrings(code),
  })

  const rows = strings.data?.rows ?? []
  const namespaces = useMemo(
    () => Array.from(new Set(rows.map((r) => r.key.slice(0, r.key.indexOf(':'))))).sort(),
    [rows]
  )
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (namespace && !r.key.startsWith(`${namespace}:`)) return false
      if (filter === 'local' && r.override === null) return false
      if (filter === 'changedUpstream' && !r.changedUpstream) return false
      if (filter === 'missing' && (r.shipped !== null || r.override !== null)) return false
      if (!needle) return true
      return [r.key, r.english, r.shipped ?? '', r.override ?? ''].some((s) => s.toLowerCase().includes(needle))
    })
  }, [rows, namespace, search, filter])
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const pageRows = shown.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const localCount = rows.filter((r) => r.override !== null).length

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['language-strings', code] })
    // Pick up the change in this page's own text too.
    router.reload({ only: ['langOverrides'] })
  }

  const onImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text())
      const result = await api.importLanguageOverrides(code, data)
      addNotification({ message: result.message, type: result.rejected.length ? 'info' : 'success' })
      refresh()
    } catch (error: any) {
      addNotification({ message: errorMessage(error, t('editor.importFailed')), type: 'error' })
    }
  }

  return (
    <SettingsLayout>
      <Head title={t('editor.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-12 py-6">
          <h1 className="text-4xl font-semibold mb-4">{t('editor.pageTitle')}</h1>
          <p className="text-text-muted mb-2">{t('editor.intro')}</p>
          <p className="text-sm text-text-muted mb-6">{t('editor.contentNote')}</p>

          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-4 mb-4 flex flex-wrap gap-4 items-end">
            <label className="flex flex-col text-sm">
              <span className="mb-1 text-text-secondary">{t('editor.language')}</span>
              <select
                className="border border-border-default rounded px-2 py-1 bg-surface-primary"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value)
                  setPage(0)
                }}
              >
                {locales.map((l) => (
                  <option key={l.code} value={l.code} lang={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-sm">
              <span className="mb-1 text-text-secondary">{t('editor.section')}</span>
              <select
                className="border border-border-default rounded px-2 py-1 bg-surface-primary"
                value={namespace}
                onChange={(e) => {
                  setNamespace(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">{t('editor.allSections')}</option>
                {namespaces.map((ns) => (
                  <option key={ns} value={ns}>
                    {ns}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-sm">
              <span className="mb-1 text-text-secondary">{t('editor.show')}</span>
              <select
                className="border border-border-default rounded px-2 py-1 bg-surface-primary"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value as Filter)
                  setPage(0)
                }}
              >
                <option value="all">{t('editor.filterAll')}</option>
                <option value="local">{t('editor.filterLocal')}</option>
                <option value="changedUpstream">{t('editor.filterChanged')}</option>
                <option value="missing">{t('editor.filterMissing')}</option>
              </select>
            </label>
            <label className="flex flex-col text-sm flex-1 min-w-48">
              <span className="mb-1 text-text-secondary">{t('editor.search')}</span>
              <input
                type="search"
                className="border border-border-default rounded px-2 py-1 bg-surface-primary"
                placeholder={t('editor.searchPlaceholder')}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
              />
            </label>
            <div className="flex gap-2">
              <a
                className="text-sm underline text-text-secondary self-center"
                href={`/api/i18n/overrides/export?locale=${encodeURIComponent(code)}`}
              >
                {t('editor.export')}
              </a>
              <StyledButton variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                {t('editor.import')}
              </StyledButton>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void onImport(file)
                }}
              />
            </div>
          </div>

          <p className="text-sm text-text-muted mb-4">
            {t('editor.counts', { shown: shown.length, total: rows.length, local: localCount })}
          </p>

          {strings.isLoading && <p>{t('editor.loading')}</p>}
          {strings.isError && <p className="text-red-600">{t('editor.loadFailed')}</p>}
          {!!strings.data?.orphans.length && (
            <p className="text-sm text-text-muted mb-4">
              {t('editor.orphans', { count: strings.data.orphans.length })}
            </p>
          )}

          <div className="space-y-3">
            {pageRows.map((row) => (
              <StringRow key={`${code}|${row.key}`} code={code} row={row} onChanged={refresh} />
            ))}
          </div>

          {pages > 1 && (
            <div className="flex items-center gap-3 mt-6">
              <StyledButton variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
                {t('editor.previous')}
              </StyledButton>
              <span className="text-sm">{t('editor.pageOf', { page: current + 1, pages })}</span>
              <StyledButton
                variant="outline"
                size="sm"
                disabled={current >= pages - 1}
                onClick={() => setPage(current + 1)}
              >
                {t('editor.next')}
              </StyledButton>
            </div>
          )}
        </main>
      </div>
    </SettingsLayout>
  )
}

function StringRow({ code, row, onChanged }: { code: string; row: LanguageStringRow; onChanged: () => void }) {
  const { t } = useTranslation('language')
  const { addNotification } = useNotifications()
  const start = row.override ?? row.shipped ?? ''
  const [text, setText] = useState(start)
  const isEnglish = code === FALLBACK_LOCALE

  const save = useMutation({
    mutationFn: () => api.saveLanguageOverride(code, row.key, text),
    onSuccess: (data) => {
      addNotification({ message: data.message, type: 'success' })
      onChanged()
    },
    onError: (error: any) => addNotification({ message: errorMessage(error, t('editor.saveFailed')), type: 'error' }),
  })
  const reset = useMutation({
    mutationFn: () => api.resetLanguageOverride(code, row.key),
    onSuccess: (data) => {
      setText(row.shipped ?? '')
      addNotification({ message: data.message, type: 'success' })
      onChanged()
    },
    onError: (error: any) => addNotification({ message: errorMessage(error, t('editor.saveFailed')), type: 'error' }),
  })

  return (
    <div className="bg-surface-primary rounded-lg border border-border-subtle p-4">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <code className="text-xs text-text-muted break-all">{row.key}</code>
        {row.override !== null && <Badge>{t('editor.badgeLocal')}</Badge>}
        {row.changedUpstream && <Badge tone="warning">{t('editor.badgeChanged')}</Badge>}
        {row.shipped === null && row.override === null && <Badge tone="warning">{t('editor.badgeMissing')}</Badge>}
      </div>
      {!isEnglish && (
        <p className="text-sm mb-1" lang="en">
          <span className="text-text-muted">{t('editor.english')} </span>
          {row.english}
        </p>
      )}
      {row.override !== null && row.shipped !== null && (
        <p className="text-sm mb-1" lang={code}>
          <span className="text-text-muted">{t('editor.shipped')} </span>
          {row.shipped}
        </p>
      )}
      <textarea
        className="w-full border border-border-default rounded px-2 py-1 bg-surface-primary text-sm"
        rows={Math.min(6, Math.max(1, Math.ceil(text.length / 90)))}
        lang={code}
        aria-label={row.key}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex gap-2 mt-2">
        <StyledButton
          size="sm"
          variant="primary"
          disabled={!text.trim() || text === start || save.isPending}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {t('editor.save')}
        </StyledButton>
        {row.override !== null && (
          <StyledButton size="sm" variant="outline" disabled={reset.isPending} onClick={() => reset.mutate()}>
            {t('editor.reset')}
          </StyledButton>
        )}
      </div>
    </div>
  )
}

function Badge({ children, tone }: { children: React.ReactNode; tone?: 'warning' }) {
  const cls = tone === 'warning' ? 'bg-amber-100 text-amber-900' : 'bg-surface-secondary text-text-secondary'
  return <span className={`text-xs rounded px-2 py-0.5 ${cls}`}>{children}</span>
}

// Added by Op BOREAL: language choice on the first setup screen (ADR 0006).
// Picking a language switches this device and saves it as the node's default,
// so background messages and new devices start in it. Settings > Language can
// change either later.
import { usePage } from '@inertiajs/react'
import { useTranslation } from 'react-i18next'
import api from '~/lib/api'
import { setLocale } from '~/lib/i18n'
import { UsePageProps } from '../../types/system'

export default function SetupLanguagePicker() {
  const { t, i18n } = useTranslation('language')
  const { locales } = usePage().props as unknown as UsePageProps
  if (!locales || locales.length < 2) return null

  const choose = async (code: string) => {
    try {
      await api.updateSetting('ui.defaultLocale', code)
    } catch {
      // The device choice still applies; the node default can be set in Settings > Language.
    }
    setLocale(code)
  }

  return (
    <div className="rounded-lg border border-border-subtle bg-surface-secondary p-4 text-center">
      <p className="mb-3 font-medium text-text-primary">{t('setup.heading')}</p>
      <div className="flex flex-wrap justify-center gap-3" role="group" aria-label={t('setup.heading')}>
        {locales.map((l) => {
          const current = l.code === i18n.language
          return (
            <button
              key={l.code}
              type="button"
              lang={l.code}
              aria-pressed={current}
              onClick={() => !current && choose(l.code)}
              className={
                current
                  ? 'rounded-md bg-desert-green px-4 py-2 font-semibold text-white'
                  : 'rounded-md border border-border-subtle px-4 py-2 text-text-primary hover:bg-surface-primary'
              }
            >
              {l.name}
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-sm text-text-muted">{t('setup.help')}</p>
    </div>
  )
}

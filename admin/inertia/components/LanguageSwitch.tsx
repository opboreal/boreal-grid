// Added by Op BOREAL: interface language switch (ADR 0006).
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'
import { UsePageProps } from '../../types/system'
import { setLocale } from '~/lib/i18n'

/**
 * One button per installed language, each name written in its own language
 * ("English | Français"). Shown on every page, top right.
 *
 * It sits beside the Inertia page, not inside it, so it can't use usePage():
 * app.tsx passes the language list in (it only changes when the node restarts).
 */
export default function LanguageSwitch({
  className,
  locales,
}: {
  className?: string
  locales: UsePageProps['locales'] | undefined
}) {
  const { t, i18n } = useTranslation()
  if (!locales || locales.length < 2) return null
  const current = i18n.language

  return (
    <nav
      aria-label={t('language.label')}
      className={classNames(
        'flex items-center gap-1 rounded-md bg-surface-primary/90 px-2 py-1 text-sm shadow-sm',
        className
      )}
    >
      {locales.map((locale, index) => (
        <span key={locale.code} className="flex items-center gap-1">
          {index > 0 && <span className="text-text-muted" aria-hidden="true">|</span>}
          {locale.code === current ? (
            <span lang={locale.code} aria-current="true" className="font-semibold text-desert-green">
              {locale.name}
            </span>
          ) : (
            <button
              type="button"
              lang={locale.code}
              onClick={() => setLocale(locale.code)}
              title={t('language.switchTo', { name: locale.name, lng: locale.code })}
              className="cursor-pointer text-text-secondary hover:text-desert-green hover:underline"
            >
              {locale.name}
            </button>
          )}
        </span>
      ))}
    </nav>
  )
}

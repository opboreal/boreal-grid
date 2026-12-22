// Added by Op BOREAL: interface language settings (ADR 0006).
import { Head, router, usePage } from '@inertiajs/react'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import { useNotifications } from '~/context/NotificationContext'
import api from '~/lib/api'
import { setLocale } from '~/lib/i18n'
import { UsePageProps } from '../../../types/system'

export default function LanguageSettingsPage() {
  const { t, i18n } = useTranslation('language')
  const { addNotification } = useNotifications()
  const { locales, defaultLocale } = usePage().props as unknown as UsePageProps
  const [selected, setSelected] = useState(defaultLocale)

  const saveDefault = useMutation({
    mutationFn: (code: string) => api.updateSetting('ui.defaultLocale', code),
    onSuccess: () => {
      addNotification({ message: t('settings.saved'), type: 'success' })
      router.reload()
    },
    onError: (error: any) => {
      addNotification({
        message: error?.response?.data?.message || t('settings.saveFailed'),
        type: 'error',
      })
    },
  })

  return (
    <SettingsLayout>
      <Head title={t('settings.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-12 py-6">
          <h1 className="text-4xl font-semibold mb-4">{t('settings.pageTitle')}</h1>
          <p className="text-text-muted mb-4">{t('settings.intro')}</p>

          <StyledSectionHeader title={t('settings.thisDevice')} className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">{t('settings.thisDeviceHelp')}</p>
            <div className="flex flex-wrap gap-3">
              {locales.map((locale) => (
                <StyledButton
                  key={locale.code}
                  variant={locale.code === i18n.language ? 'primary' : 'outline'}
                  onClick={() => setLocale(locale.code)}
                >
                  <span lang={locale.code}>{locale.name}</span>
                </StyledButton>
              ))}
            </div>
          </div>

          <StyledSectionHeader title={t('settings.nodeDefault')} className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">{t('settings.nodeDefaultHelp')}</p>
            <fieldset className="space-y-2 mb-4">
              <legend className="sr-only">{t('settings.nodeDefault')}</legend>
              {locales.map((locale) => (
                <label key={locale.code} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="defaultLocale"
                    value={locale.code}
                    checked={selected === locale.code}
                    onChange={() => setSelected(locale.code)}
                  />
                  <span lang={locale.code}>{locale.name}</span>
                  {locale.code === defaultLocale && (
                    <span className="text-xs text-text-muted">({t('settings.current')})</span>
                  )}
                </label>
              ))}
            </fieldset>
            <StyledButton
              variant="primary"
              disabled={selected === defaultLocale || saveDefault.isPending}
              loading={saveDefault.isPending}
              onClick={() => saveDefault.mutate(selected)}
            >
              {t('settings.save')}
            </StyledButton>
          </div>

          <StyledSectionHeader title={t('editor.openEditor')} className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">{t('editor.openEditorHelp')}</p>
            <StyledButton variant="outline" onClick={() => router.visit('/settings/language/strings')}>
              {t('editor.openEditor')}
            </StyledButton>
          </div>
        </main>
      </div>
    </SettingsLayout>
  )
}

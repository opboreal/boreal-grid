// Modified by Op BOREAL: BOREAL name and logo (see inertia/lib/brand.ts); ADR 0006: strings moved to language files.
import { Head } from '@inertiajs/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import Alert from '~/components/Alert'
import Input from '~/components/inputs/Input'
import { useNotifications } from '~/context/NotificationContext'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import api from '~/lib/api'

export default function AdvancedPage(props: {
  advanced: {
    internetStatusTestUrl: string
    internetStatusTestUrlEnvOverride: boolean
    serviceLogsUrl: string
  }
}) {
  const { t } = useTranslation('system')
  const { addNotification } = useNotifications()
  const queryClient = useQueryClient()
  const { internetStatusTestUrlEnvOverride } = props.advanced

  const [internetStatusTestUrl, setInternetStatusTestUrl] = useState(
    props.advanced.internetStatusTestUrl ?? ''
  )
  const [testUrlError, setTestUrlError] = useState<string | null>(null)

  const [serviceLogsUrl, setServiceLogsUrl] = useState(props.advanced.serviceLogsUrl ?? '')
  const [serviceLogsUrlError, setServiceLogsUrlError] = useState<string | null>(null)

  // Mirror the backend validation (admin/app/validators/settings.ts) for instant
  // feedback. The backend remains the source of truth and returns 422 on failure.
  function validateTestUrl(value: string): string | null {
    if (value.trim() === '') return null // empty clears the setting
    try {
      const url = new URL(value)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return t('advanced.validation.testUrlProtocol')
      }
    } catch {
      return t('advanced.validation.testUrlInvalid')
    }
    return null
  }

  const updateTestUrlMutation = useMutation({
    mutationFn: async (value: string) => {
      return await api.updateSetting('system.internetStatusTestUrl', value)
    },
    onSuccess: () => {
      addNotification({ message: t('common.settingUpdated'), type: 'success' })
    },
    onError: (error: any) => {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        t('common.settingUpdateFailed')
      setTestUrlError(msg)
      addNotification({ message: msg, type: 'error' })
    },
  })

  function handleSaveTestUrl() {
    const trimmed = internetStatusTestUrl.trim()
    const validationError = validateTestUrl(trimmed)
    if (validationError) {
      setTestUrlError(validationError)
      return
    }
    setTestUrlError(null)
    updateTestUrlMutation.mutate(trimmed)
  }

  // Mirrors the backend's `ui.serviceLogsUrl` validation
  // (admin/app/validators/settings.ts). A bare host is accepted — normalizeCustomUrl
  // prepends http:// before it reaches an href.
  function validateServiceLogsUrl(value: string): string | null {
    if (value.trim() === '') return null // empty clears the override
    const trimmed = value.trim()
    const isHttpUrl = /^https?:\/\//i.test(trimmed)
    if (!isHttpUrl && /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
      return t('advanced.validation.logsUrlProtocol')
    }
    try {
      const url = new URL(isHttpUrl ? trimmed : `http://${trimmed}`)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return t('advanced.validation.logsUrlProtocol')
      }
    } catch {
      return t('advanced.validation.logsUrlInvalid')
    }
    return null
  }

  const updateServiceLogsUrlMutation = useMutation({
    mutationFn: async (value: string) => {
      return await api.updateSetting('ui.serviceLogsUrl', value)
    },
    onSuccess: () => {
      // The sidebar reads this setting through useSystemSetting; refresh it so the
      // link picks up the new address without a page reload.
      queryClient.invalidateQueries({ queryKey: ['system-setting', 'ui.serviceLogsUrl'] })
      addNotification({ message: t('common.settingUpdated'), type: 'success' })
    },
    onError: (error: any) => {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        t('common.settingUpdateFailed')
      setServiceLogsUrlError(msg)
      addNotification({ message: msg, type: 'error' })
    },
  })

  function handleSaveServiceLogsUrl() {
    const trimmed = serviceLogsUrl.trim()
    const validationError = validateServiceLogsUrl(trimmed)
    if (validationError) {
      setServiceLogsUrlError(validationError)
      return
    }
    setServiceLogsUrlError(null)
    updateServiceLogsUrlMutation.mutate(trimmed)
  }

  return (
    <SettingsLayout>
      <Head title={t('advanced.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-12 py-6">
          <h1 className="text-4xl font-semibold mb-4">{t('advanced.heading')}</h1>
          <p className="text-text-muted mb-4">
            {t('advanced.intro')}
          </p>

          <StyledSectionHeader title={t('advanced.connectivity.heading')} className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">
              {t('advanced.connectivity.text')}
            </p>

            {internetStatusTestUrlEnvOverride && (
              <Alert
                type="info"
                variant="bordered"
                title={t('advanced.connectivity.envTitle')}
                message={t('advanced.connectivity.envMessage')}
                className="!mb-4"
              />
            )}

            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Input
                  name="internetStatusTestUrl"
                  label={t('advanced.connectivity.label')}
                  helpText={t('advanced.connectivity.help')}
                  placeholder="https://1.1.1.1/cdn-cgi/trace"
                  value={internetStatusTestUrl}
                  disabled={internetStatusTestUrlEnvOverride}
                  error={Boolean(testUrlError)}
                  onChange={(e) => {
                    setInternetStatusTestUrl(e.target.value)
                    setTestUrlError(null)
                  }}
                />
                {testUrlError && <p className="text-sm text-red-600 mt-1">{testUrlError}</p>}
              </div>
              <StyledButton
                variant="primary"
                onClick={handleSaveTestUrl}
                loading={updateTestUrlMutation.isPending}
                disabled={updateTestUrlMutation.isPending || internetStatusTestUrlEnvOverride}
                className="mb-0.5"
              >
                {t('common.save')}
              </StyledButton>
            </div>
          </div>

          <StyledSectionHeader title={t('advanced.proxy.heading')} className="mt-8 mb-4" />
          <div className="bg-surface-primary rounded-lg border-2 border-border-subtle p-6">
            <p className="text-sm text-text-secondary mb-4">
              {t('advanced.proxy.text')}
            </p>

            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Input
                  name="serviceLogsUrl"
                  label={t('advanced.proxy.label')}
                  helpText={t('advanced.proxy.help')}
                  placeholder="https://logs.example.com"
                  value={serviceLogsUrl}
                  error={Boolean(serviceLogsUrlError)}
                  onChange={(e) => {
                    setServiceLogsUrl(e.target.value)
                    setServiceLogsUrlError(null)
                  }}
                />
                {serviceLogsUrlError && (
                  <p className="text-sm text-red-600 mt-1">{serviceLogsUrlError}</p>
                )}
              </div>
              <StyledButton
                variant="primary"
                onClick={handleSaveServiceLogsUrl}
                loading={updateServiceLogsUrlMutation.isPending}
                disabled={updateServiceLogsUrlMutation.isPending}
                className="mb-0.5"
              >
                {t('common.save')}
              </StyledButton>
            </div>
          </div>
        </main>
      </div>
    </SettingsLayout>
  )
}

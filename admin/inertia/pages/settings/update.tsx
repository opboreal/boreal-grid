// Modified by Op BOREAL: BOREAL name and logo (see inertia/lib/brand.ts); ADR 0006: strings moved to language files.
import { Head } from '@inertiajs/react'
import { useTranslation } from 'react-i18next'
import { formatDateTime } from '~/lib/i18n'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import Alert from '~/components/Alert'
import { useEffect, useRef, useState } from 'react'
import { IconAlertCircle, IconArrowBigUpLines, IconCheck, IconCircleCheck, IconReload } from '@tabler/icons-react'
import { SystemUpdateStatus } from '../../../types/system'
import api from '~/lib/api'
import Input from '~/components/inputs/Input'
import Switch from '~/components/inputs/Switch'
import { useMutation } from '@tanstack/react-query'
import { useNotifications } from '~/context/NotificationContext'
import { useSystemSetting } from '~/hooks/useSystemSetting'
import CoreAutoUpdateSection from '~/components/updates/CoreAutoUpdateSection'
import AppAutoUpdateSection from '~/components/updates/AppAutoUpdateSection'
import ContentAutoUpdateSection from '~/components/updates/ContentAutoUpdateSection'
import ContentUpdatesSection from '~/components/updates/ContentUpdatesSection'

type Props = {
  updateAvailable: boolean
  latestVersion: string
  currentVersion: string
  earlyAccess: boolean
  // Op BOREAL: answers from Op BOREAL's own release file (app/boreal/release_check.ts).
  source?: 'boreal' | 'upstream'
  lastCheckedAt?: string | null
  checkFailed?: boolean
  releaseNotesUrl?: string | null
  releaseSummary?: { en: string | null; fr: string | null } | null
  // Op BOREAL (ADR 0008): installed with the Op BOREAL installer; version Roll back returns to.
  managed?: boolean
  rollbackTo?: string | null
}

// Translation keys (system namespace) for each update stage.
const STAGE_LABELS: Record<SystemUpdateStatus['stage'], string> = {
  idle: 'update.stages.idle',
  starting: 'update.stages.starting',
  pulling: 'update.stages.pulling',
  pulled: 'update.stages.pulled',
  recreating: 'update.stages.recreating',
  complete: 'update.stages.complete',
  error: 'update.stages.error',
}

const ADVANCED_STAGES: ReadonlySet<SystemUpdateStatus['stage']> = new Set([
  'pulling',
  'pulled',
  'recreating',
  'complete',
])

export default function SystemUpdatePage(props: { system: Props }) {
  const { t, i18n } = useTranslation('system')
  const { addNotification } = useNotifications()
  // Op BOREAL: updates come from Op BOREAL's release file and are done by hand.
  const borealMode = props.system.source === 'boreal'

  const [isUpdating, setIsUpdating] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<SystemUpdateStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState<string>('')
  const [email, setEmail] = useState('')
  const [versionInfo, setVersionInfo] = useState<Omit<Props, 'earlyAccess'>>(props.system)
  const [showConnectionLostNotice, setShowConnectionLostNotice] = useState(false)
  const [pin, setPin] = useState('')
  const managed = borealMode && props.system.managed === true
  // Tracks whether this update session has progressed past 'idle'/'starting'.
  // The sidecar sits on 'complete' for ~5s before resetting to 'idle' (see
  // install/sidecar-updater/update-watcher.sh), and the SPA can miss that
  // window across the admin container restart. If we resurface to 'idle'
  // after seeing an advanced stage, treat it as the missed completion.
  const seenAdvancedStageRef = useRef(false)

  const earlyAccessSetting = useSystemSetting({
    key: 'system.earlyAccess', initialData: {
      key: 'system.earlyAccess',
      value: props.system.earlyAccess,
    }
  })

  useEffect(() => {
    if (!isUpdating) return

    const interval = setInterval(async () => {
      try {
        const response = await api.getSystemUpdateStatus()
        if (!response) {
          throw new Error('Failed to fetch update status')
        }
        setUpdateStatus(response)

        if (ADVANCED_STAGES.has(response.stage)) {
          seenAdvancedStageRef.current = true
        }

        // If we can connect again, hide the connection lost notice
        setShowConnectionLostNotice(false)

        // Check if update is complete or errored. We also treat a return to
        // 'idle' as completion if we previously saw an advanced stage — this
        // catches the race where the sidecar's brief 'complete' window passes
        // while we're disconnected during the admin container restart.
        const isComplete =
          response.stage === 'complete' ||
          (response.stage === 'idle' && seenAdvancedStageRef.current)

        if (isComplete) {
          // Re-check version so the KV store clears the stale "update available" flag
          // before we reload, otherwise the banner shows "current → current"
          try {
            await api.checkLatestVersion(true)
          } catch {
            // Non-critical - page reload will still work
          }
          setTimeout(() => {
            window.location.reload()
          }, 2000)
        } else if (response.stage === 'error') {
          setIsUpdating(false)
          setError(response.message)
        }
      } catch (err) {
        // During container restart, we'll lose connection - this is expected
        // Show a notice to inform the user that this is normal
        setShowConnectionLostNotice(true)
        // Continue polling to detect when the container comes back up
        console.log('Polling update status (container may be restarting)...')
      }
    }, 2000)

    return () => clearInterval(interval)
  }, [isUpdating])

  const handleStartUpdate = async () => {
    try {
      setError(null)
      seenAdvancedStageRef.current = false
      setIsUpdating(true)
      const response = await api.startSystemUpdate(managed ? pin : undefined)
      if (!response || !response.success) {
        throw new Error(t('update.errors.startFailed'))
      }
    } catch (err: any) {
      setIsUpdating(false)
      setError(err.response?.data?.error || err.message || t('update.errors.startFailed'))
    }
  }

  // Op BOREAL (ADR 0008): back to the version before the last update.
  const handleRollback = async () => {
    if (!window.confirm(t('update.boreal.rollbackConfirm', { version: props.system.rollbackTo }))) return
    try {
      setError(null)
      seenAdvancedStageRef.current = false
      setIsUpdating(true)
      const response = await api.rollbackSystemUpdate(pin)
      if (!response || !response.success) throw new Error(t('update.errors.startFailed'))
    } catch (err: any) {
      setIsUpdating(false)
      setError(err.response?.data?.error || err.message || t('update.errors.startFailed'))
    }
  }

  const handleViewLogs = async () => {
    try {
      const response = await api.getSystemUpdateLogs()
      if (!response) {
        throw new Error(t('update.errors.fetchLogsFailed'))
      }
      setLogs(response.logs)
      setShowLogs(true)
    } catch (err) {
      setError(t('update.errors.fetchLogsFailed'))
    }
  }

  const checkVersionMutation = useMutation({
    mutationKey: ['checkLatestVersion'],
    mutationFn: () => api.checkLatestVersion(true),
    onSuccess: (data) => {
      if (data) {
        setVersionInfo({
          updateAvailable: data.updateAvailable,
          latestVersion: data.latestVersion,
          currentVersion: data.currentVersion,
          source: data.source,
          lastCheckedAt: data.lastCheckedAt ?? null,
          checkFailed: data.checkFailed ?? false,
          releaseNotesUrl: data.releaseNotesUrl ?? null,
          releaseSummary: data.releaseSummary ?? null,
        })
        if (data.checkFailed) {
          addNotification({ type: 'error', message: t('update.boreal.couldNotCheck') })
        } else if (data.updateAvailable) {
          addNotification({
            type: 'success',
            message: t('update.notify.available', { version: data.latestVersion }),
          })
        } else {
          addNotification({ type: 'success', message: t('update.notify.upToDate') })
        }
        setError(null)
      }
    },
    onError: (error: any) => {
      const errorMessage = error?.message || t('update.errors.checkFailed')
      setError(errorMessage)
      addNotification({ type: 'error', message: errorMessage })
    },
  })

  const getProgressBarColor = () => {
    if (updateStatus?.stage === 'error') return 'bg-desert-red'
    if (updateStatus?.stage === 'complete') return 'bg-desert-olive'
    return 'bg-desert-green'
  }

  const getStatusIcon = () => {
    if (updateStatus?.stage === 'complete')
      return <IconCheck className="h-12 w-12 text-desert-olive" />
    if (updateStatus?.stage === 'error')
      return <IconAlertCircle className="h-12 w-12 text-desert-red" />
    if (isUpdating) return <IconReload className="h-12 w-12 text-desert-green animate-spin" />
    if (versionInfo.updateAvailable)
      return <IconArrowBigUpLines className="h-16 w-16 text-desert-green" />
    if (borealMode && (versionInfo.checkFailed || !versionInfo.lastCheckedAt))
      return <IconAlertCircle className="h-16 w-16 text-desert-stone" />
    return <IconCircleCheck className="h-16 w-16 text-desert-olive" />
  }

  const updateSettingMutation = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: boolean }) => {
      return await api.updateSetting(key, value)
    },
    onSuccess: () => {
      addNotification({ message: t('common.settingUpdated'), type: 'success' })
      earlyAccessSetting.refetch()
      // Toggling Early Access changes which versions are eligible, so re-evaluate
      // immediately rather than making the user click Check Again.
      checkVersionMutation.mutate()
    },
    onError: (error) => {
      console.error('Error updating setting:', error)
      addNotification({ message: t('common.settingUpdateFailed'), type: 'error' })
    },
  })

  const subscribeToReleaseNotesMutation = useMutation({
    mutationKey: ['subscribeToReleaseNotes'],
    mutationFn: (email: string) => api.subscribeToReleaseNotes(email),
    onSuccess: (data) => {
      if (data && data.success) {
        addNotification({ type: 'success', message: t('update.notify.subscribed') })
        setEmail('')
      } else {
        addNotification({
          type: 'error',
          message: t('update.notify.subscribeFailed', { error: data?.message || t('common.unknownError') }),
        })
      }
    },
    onError: (error: any) => {
      addNotification({
        type: 'error',
        message: t('update.notify.subscribeError', { error: error.message || t('common.unknownError') }),
      })
    },
  })

  return (
    <SettingsLayout>
      <Head title={t('update.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-6 lg:px-12 py-6 lg:py-8">
          <div className="mb-8">
            <h1 className="text-4xl font-bold text-desert-green mb-2">{t('update.pageTitle')}</h1>
            <p className="text-desert-stone-dark">
              {t('update.intro')}
            </p>
          </div>

          {error && (
            <div className="mb-6">
              <Alert
                type="error"
                title={t('update.alerts.failedTitle')}
                message={error}
                variant="bordered"
                dismissible
                onDismiss={() => setError(null)}
              />
            </div>
          )}
          {isUpdating && updateStatus?.stage === 'recreating' && (
            <div className="mb-6">
              <Alert
                type="info"
                title={t('update.alerts.restartingTitle')}
                message={t('update.alerts.restartingMessage')}
                variant="solid"
              />
            </div>
          )}
          {isUpdating && showConnectionLostNotice && (
            <div className="mb-6">
              <Alert
                type="info"
                title={t('update.alerts.connectionLostTitle')}
                message={t('update.alerts.connectionLostMessage')}
                variant="solid"
              />
            </div>
          )}
          <div className="bg-surface-primary rounded-lg border shadow-md overflow-hidden">
            <div className="p-8 text-center">
              <div className="flex justify-center mb-4">{getStatusIcon()}</div>

              {!isUpdating && borealMode && (
                <>
                  <h2 className="text-2xl font-bold text-desert-green mb-2">
                    {versionInfo.updateAvailable
                      ? t('update.status.available')
                      : !versionInfo.lastCheckedAt
                        ? t('update.boreal.notCheckedTitle')
                        : versionInfo.checkFailed
                          ? t('update.boreal.couldNotCheckTitle')
                          : t('update.status.upToDate')}
                  </h2>
                  <p className="text-desert-stone-dark mb-2">
                    {versionInfo.updateAvailable
                      ? t('update.status.availableMessage', { version: versionInfo.latestVersion })
                      : !versionInfo.lastCheckedAt
                        ? t('update.boreal.notCheckedMessage')
                        : versionInfo.checkFailed
                          ? t('update.boreal.couldNotCheck')
                          : t('update.status.upToDateMessage')}
                  </p>
                  {versionInfo.lastCheckedAt && (
                    <p className="text-sm text-desert-stone mb-2">
                      {t('update.boreal.lastChecked', { when: formatDateTime(versionInfo.lastCheckedAt) })}
                    </p>
                  )}
                  {versionInfo.updateAvailable && versionInfo.releaseSummary && (
                    <p className="text-desert-stone-dark mb-2">
                      {(i18n.language?.startsWith('fr') ? versionInfo.releaseSummary.fr : versionInfo.releaseSummary.en) ??
                        versionInfo.releaseSummary.en ??
                        versionInfo.releaseSummary.fr}
                    </p>
                  )}
                  <div className="mb-6" />
                </>
              )}
              {!isUpdating && !borealMode && (
                <>
                  <h2 className="text-2xl font-bold text-desert-green mb-2">
                    {versionInfo.updateAvailable ? t('update.status.available') : t('update.status.upToDate')}
                  </h2>
                  <p className="text-desert-stone-dark mb-6">
                    {versionInfo.updateAvailable
                      ? t('update.status.availableMessage', { version: versionInfo.latestVersion })
                      : t('update.status.upToDateMessage')}
                  </p>
                </>
              )}

              {isUpdating && updateStatus && (
                <>
                  <h2 className="text-2xl font-bold text-desert-green mb-2">
                    {STAGE_LABELS[updateStatus.stage] ? t(STAGE_LABELS[updateStatus.stage]) : updateStatus.stage}
                  </h2>
                  <p className="text-desert-stone-dark mb-6">{updateStatus.message}</p>
                </>
              )}

              <div className="flex justify-center gap-8 mb-6">
                <div className="text-center">
                  <p className="text-sm text-desert-stone mb-1">{t('update.status.currentVersion')}</p>
                  <p className="text-xl font-bold text-desert-green">
                    {versionInfo.currentVersion}
                  </p>
                </div>
                {versionInfo.updateAvailable && (
                  <>
                    <div className="flex items-center">
                      <svg
                        className="h-6 w-6 text-desert-stone"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 7l5 5m0 0l-5 5m5-5H6"
                        />
                      </svg>
                    </div>
                    <div className="text-center">
                      <p className="text-sm text-desert-stone mb-1">{t('update.status.latestVersion')}</p>
                      <p className="text-xl font-bold text-desert-olive">
                        {versionInfo.latestVersion}
                      </p>
                    </div>
                  </>
                )}
              </div>
              {isUpdating && updateStatus && (
                <div className="mb-4">
                  <div className="w-full bg-desert-stone-light rounded-full h-3 overflow-hidden">
                    <div
                      className={`${getProgressBarColor()} h-full transition-all duration-500 ease-out`}
                      style={{ width: `${updateStatus.progress}%` }}
                    />
                  </div>
                  <p className="text-sm text-desert-stone mt-2">
                    {t('update.status.progress', { percent: updateStatus.progress })}
                  </p>
                </div>
              )}
              {!isUpdating && (
                <div className="flex justify-center gap-4">
                  {borealMode ? (
                    <>
                      {managed && versionInfo.updateAvailable && (
                        <div className="flex items-end gap-2">
                          <Input
                            name="update-pin"
                            label={t('update.boreal.pinLabel')}
                            type="password"
                            inputMode="numeric"
                            autoComplete="off"
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                            className="w-32"
                          />
                          <StyledButton
                            variant="primary"
                            size="lg"
                            icon="IconDownload"
                            onClick={handleStartUpdate}
                            disabled={pin.length < 4}
                          >
                            {t('update.boreal.install', { version: versionInfo.latestVersion })}
                          </StyledButton>
                        </div>
                      )}
                      {versionInfo.updateAvailable && versionInfo.releaseNotesUrl && (
                        <a href={versionInfo.releaseNotesUrl} target="_blank" rel="noopener noreferrer">
                          <StyledButton variant={managed ? 'ghost' : 'primary'} size="lg" icon="IconExternalLink">
                            {t('update.boreal.readNotes')}
                          </StyledButton>
                        </a>
                      )}
                    </>
                  ) : (
                  <StyledButton
                    variant="primary"
                    size="lg"
                    icon="IconDownload"
                    onClick={handleStartUpdate}
                    disabled={!versionInfo.updateAvailable}
                  >
                    {versionInfo.updateAvailable ? t('update.actions.start') : t('update.actions.noUpdate')}
                  </StyledButton>
                  )}
                  <StyledButton
                    variant="ghost"
                    size="lg"
                    icon="IconRefresh"
                    onClick={() => checkVersionMutation.mutate()}
                    loading={checkVersionMutation.isPending}
                  >
                    {t('update.actions.checkAgain')}
                  </StyledButton>
                </div>
              )}
            </div>
            {borealMode && (
              <div className="border-t bg-surface-primary p-6 text-left">
                <h3 className="text-lg font-semibold text-desert-green mb-2">{t('update.boreal.howHeading')}</h3>
                <p className="text-sm text-desert-stone-dark">
                  {managed ? t('update.boreal.howTextManaged') : t('update.boreal.howText')}
                </p>
                {managed && props.system.rollbackTo && !isUpdating && (
                  <div className="mt-4 flex flex-wrap items-end gap-2">
                    <p className="text-sm text-desert-stone-dark w-full">
                      {t('update.boreal.rollbackText', { version: props.system.rollbackTo })}
                    </p>
                    <Input
                      name="rollback-pin"
                      label={t('update.boreal.pinLabel')}
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                      className="w-32"
                    />
                    <StyledButton variant="ghost" icon="IconArrowBackUp" onClick={handleRollback} disabled={pin.length < 4}>
                      {t('update.boreal.rollback', { version: props.system.rollbackTo })}
                    </StyledButton>
                  </div>
                )}
              </div>
            )}
            {!borealMode && (
            <div className="border-t bg-surface-primary p-6">
              <h3 className="text-lg font-semibold text-desert-green mb-4">
                {t('update.steps.heading')}
              </h3>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-desert-green text-white flex items-center justify-center text-sm font-bold">
                    1
                  </div>
                  <div>
                    <p className="font-medium text-desert-stone-dark">{t('update.steps.pullTitle')}</p>
                    <p className="text-sm text-desert-stone">
                      {t('update.steps.pullText')}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-desert-green text-white flex items-center justify-center text-sm font-bold">
                    2
                  </div>
                  <div>
                    <p className="font-medium text-desert-stone-dark">{t('update.steps.recreateTitle')}</p>
                    <p className="text-sm text-desert-stone">
                      {t('update.steps.recreateText')}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="flex-shrink-0 w-6 h-6 rounded-full bg-desert-green text-white flex items-center justify-center text-sm font-bold">
                    3
                  </div>
                  <div>
                    <p className="font-medium text-desert-stone-dark">{t('update.steps.reloadTitle')}</p>
                    <p className="text-sm text-desert-stone">
                      {t('update.steps.reloadText')}
                    </p>
                  </div>
                </div>
              </div>

              {isUpdating && (
                <div className="mt-6 pt-6 border-t border-desert-stone-light">
                  <StyledButton
                    variant="ghost"
                    size="sm"
                    icon="IconLogs"
                    onClick={handleViewLogs}
                    fullWidth
                  >
                    {t('update.actions.viewLogs')}
                  </StyledButton>
                </div>
              )}
            </div>
            )}
          </div>
          {!borealMode && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <Alert
              type="info"
              title={t('update.alerts.backupTitle')}
              message={t('update.alerts.backupMessage')}
              variant="solid"
            />
            <Alert
              type="warning"
              title={t('update.alerts.downtimeTitle')}
              message={t('update.alerts.downtimeMessage')}
              variant="solid"
            />
          </div>
          )}
          {!borealMode && (
          <>
          <StyledSectionHeader title={t('update.earlyAccess.heading')} className="mt-8" />
          <div className="bg-surface-primary rounded-lg border shadow-md overflow-hidden mt-6 p-6">
            <Switch
              checked={earlyAccessSetting.data?.value || false}
              onChange={(newVal) => {
                updateSettingMutation.mutate({ key: 'system.earlyAccess', value: newVal })
              }}
              disabled={updateSettingMutation.isPending}
              label={t('update.earlyAccess.label')}
              description={t('update.earlyAccess.description')}
            />
          </div>
          <CoreAutoUpdateSection />
          </>
          )}
          <AppAutoUpdateSection />
          <ContentAutoUpdateSection />
          <ContentUpdatesSection />
          {!borealMode && (
          <div className="bg-surface-primary rounded-lg border shadow-md overflow-hidden py-6 mt-12">
            <div className="flex flex-col md:flex-row justify-between items-center p-8 gap-y-8 md:gap-y-0 gap-x-8">
              <div>
                <h2 className="max-w-xl text-lg font-bold text-desert-green sm:text-xl lg:col-span-7">
                  {t('update.newsletter.pitch')}
                </h2>
              </div>
              <div className="flex flex-col">
                <div className="flex gap-x-3">
                  <Input
                    name="email"
                    label=""
                    type="email"
                    placeholder={t('update.newsletter.emailPlaceholder')}
                    disabled={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full"
                    containerClassName="!mt-0"
                  />
                  <StyledButton
                    variant="primary"
                    disabled={!email}
                    onClick={() => subscribeToReleaseNotesMutation.mutateAsync(email)}
                    loading={subscribeToReleaseNotesMutation.isPending}
                  >
                    {t('update.newsletter.subscribe')}
                  </StyledButton>
                </div>
                <p className="mt-2 text-sm text-desert-stone-dark">
                  {t('update.newsletter.privacy')}
                </p>
              </div>
            </div>
          </div>
          )}

          {showLogs && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-surface-primary rounded-lg shadow-2xl max-w-4xl w-full max-h-[80vh] flex flex-col">
                <div className="p-6 border-b border-desert-stone-light flex justify-between items-center">
                  <h3 className="text-xl font-bold text-desert-green">{t('update.logs.title')}</h3>
                  <button
                    onClick={() => setShowLogs(false)}
                    className="text-desert-stone hover:text-desert-green transition-colors"
                  >
                    <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
                <div className="p-6 overflow-auto flex-1">
                  <pre className="bg-black text-green-400 p-4 rounded text-xs font-mono whitespace-pre-wrap">
                    {logs || t('update.logs.empty')}
                  </pre>
                </div>
                <div className="p-6 border-t border-desert-stone-light">
                  <StyledButton variant="secondary" onClick={() => setShowLogs(false)} fullWidth>
                    {t('common.close')}
                  </StyledButton>
                </div>
              </div>
            </div>
          )}
        </main>
      </div >
    </SettingsLayout >
  )
}

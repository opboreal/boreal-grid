// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Alert from '~/components/Alert'
import StyledModal from '~/components/StyledModal'
import Input from '~/components/inputs/Input'
import { useNotifications } from '~/context/NotificationContext'
import { useModals } from '~/context/ModalContext'
import api from '~/lib/api'
import { SERVICE_NAMES } from '../../constants/service_names'
import type { GpuHealthStatus } from '../../types/system'

const DISMISS_KEY = 'nomad:gpu-banner-dismissed'
const HSA_OVERRIDE_PATTERN = /^\d{1,2}\.\d{1,2}\.\d{1,2}$/

/**
 * Banner for gpuHealth.status === 'passthrough_failed'.
 *
 * NVIDIA, and AMD whose container differs from what a reinstall would create, get
 * the one-click reinstall. AMD whose container already matches gets an HSA override
 * prompt instead: reinstalling it rebuilds the same CPU-bound container (#1344).
 */
export default function GpuPassthroughAlert({
  gpuHealth,
  assistantName,
  className,
}: {
  gpuHealth: GpuHealthStatus | undefined
  assistantName: string
  className?: string
}) {
  const { t } = useTranslation('apps')
  const { addNotification } = useNotifications()
  const { openModal, closeAllModals } = useModals()
  const [reinstalling, setReinstalling] = useState(false)
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === 'true'
    } catch {
      return false
    }
  })

  if (gpuHealth?.status !== 'passthrough_failed' || dismissed) return null

  const isAmd = gpuHealth.gpuVendor === 'amd'
  const needsHsaOverride = isAmd && gpuHealth.amdReinstallWouldChange === false

  const handleDismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, 'true')
    } catch {}
  }

  const reinstall = async () => {
    setReinstalling(true)
    try {
      const response = await api.forceReinstallService(SERVICE_NAMES.OLLAMA)
      if (!response || !response.success) {
        throw new Error(response?.message || t('gpu.forceReinstallFailed'))
      }
      addNotification({
        message: t('gpu.reinstallQueued', { name: assistantName }),
        type: 'success',
      })
      try {
        localStorage.removeItem(DISMISS_KEY)
      } catch {}
      setTimeout(() => window.location.reload(), 5000)
    } catch (error) {
      addNotification({
        message: t('gpu.reinstallFailed', {
          message: error instanceof Error ? error.message : t('common.unknownError'),
        }),
        type: 'error',
      })
      setReinstalling(false)
    }
  }

  const openReinstallModal = () => {
    openModal(
      <StyledModal
        title={t('gpu.reinstallModal.title', { name: assistantName })}
        onConfirm={() => {
          closeAllModals()
          reinstall()
        }}
        onCancel={closeAllModals}
        open={true}
        confirmText={t('gpu.reinstallModal.confirm')}
        cancelText={t('common.cancel')}
      >
        <p className="text-text-primary">
          {t('gpu.reinstallModal.body', { name: assistantName })}
        </p>
      </StyledModal>,
      'gpu-health-force-reinstall-modal'
    )
  }

  const openHsaOverrideModal = () => {
    openModal(
      <HsaOverrideModal
        gpuHealth={gpuHealth}
        assistantName={assistantName}
        onCancel={closeAllModals}
        onSaved={() => {
          closeAllModals()
          reinstall()
        }}
      />,
      'gpu-health-hsa-override-modal'
    )
  }

  const message = needsHsaOverride
    ? gpuHealth.amdGfxTarget
      ? t('gpu.messageHsaWithTarget', { name: assistantName, target: gpuHealth.amdGfxTarget })
      : t('gpu.messageHsa', { name: assistantName })
    : isAmd
      ? t('gpu.messageAmd', { name: assistantName })
      : t('gpu.messageNvidia', { name: assistantName })

  return (
    <Alert
      type="warning"
      variant="bordered"
      title={t('gpu.title', { name: assistantName })}
      message={message}
      className={className}
      dismissible={true}
      onDismiss={handleDismiss}
      buttonProps={{
        children: needsHsaOverride ? t('gpu.fixHsa') : t('gpu.fixReinstall', { name: assistantName }),
        icon: needsHsaOverride ? 'IconTool' : 'IconRefresh',
        variant: 'action',
        size: 'sm',
        onClick: needsHsaOverride ? openHsaOverrideModal : openReinstallModal,
        loading: reinstalling,
        disabled: reinstalling,
      }}
    />
  )
}

function HsaOverrideModal({
  gpuHealth,
  assistantName,
  onCancel,
  onSaved,
}: {
  gpuHealth: GpuHealthStatus
  assistantName: string
  onCancel: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation('apps')
  const { addNotification } = useNotifications()
  const [value, setValue] = useState(gpuHealth.suggestedHsaOverride ?? '')
  const [saving, setSaving] = useState(false)
  const valid = HSA_OVERRIDE_PATTERN.test(value.trim())

  const save = async () => {
    setSaving(true)
    try {
      const response = await api.updateSetting('ai.amdHsaOverride', value.trim())
      // catchInternal already notified on a request failure and returned undefined.
      if (!response) {
        setSaving(false)
        return
      }
      if (!response.success) throw new Error(response.message)
      onSaved()
    } catch (error) {
      addNotification({
        message: t('gpu.hsaModal.saveFailed', {
          message: error instanceof Error ? error.message : t('common.unknownError'),
        }),
        type: 'error',
      })
      setSaving(false)
    }
  }

  return (
    <StyledModal
      title={t('gpu.hsaModal.title')}
      onConfirm={save}
      onCancel={onCancel}
      open={true}
      confirmText={t('gpu.hsaModal.confirm')}
      cancelText={t('common.cancel')}
      confirmLoading={saving}
      confirmDisabled={!valid || saving}
    >
      <div className="space-y-4 text-text-primary">
        <p>{t('gpu.hsaModal.intro')}</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Radeon 780M / 760M (gfx1103): 11.0.0</li>
          <li>{t('gpu.hsaModal.rdna2')}</li>
        </ul>
        <p className="text-sm text-text-secondary">
          {t('gpu.hsaModal.detected', {
            gpu: gpuHealth.amdGfxTarget ?? t('gpu.hsaModal.notReported'),
            current: gpuHealth.currentHsaOverride ?? t('gpu.hsaModal.none'),
          })}
          {gpuHealth.suggestedHsaOverride
            ? ` ${t('gpu.hsaModal.recommended', { value: gpuHealth.suggestedHsaOverride })}`
            : ''}
        </p>
        <Input
          name="amdHsaOverride"
          label={t('gpu.hsaModal.label')}
          placeholder="11.0.0"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          error={value.trim() !== '' && !valid}
          helpText={t('gpu.hsaModal.help', { name: assistantName })}
        />
      </div>
    </StyledModal>
  )
}

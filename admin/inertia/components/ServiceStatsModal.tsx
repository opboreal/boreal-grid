// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import StyledModal from './StyledModal'
import { formatBytes } from '~/lib/util'
import { formatNumber } from '~/lib/i18n'
import api from '~/lib/api'

interface Stats {
  cpuPercent: number
  memUsageBytes: number
  memLimitBytes: number
  memPercent: number
}

interface ServiceStatsModalProps {
  serviceName: string
  friendlyName: string
  open: boolean
  onClose: () => void
}

function Bar({ percent, label, value }: { percent: number; label: string; value: string }) {
  const clamped = Math.min(100, Math.max(0, percent))
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="font-medium text-text-primary">{label}</span>
        <span className="text-text-muted font-mono">{value}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-surface-secondary overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            clamped > 90 ? 'bg-desert-red' : clamped > 70 ? 'bg-desert-orange' : 'bg-desert-green'
          }`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}

/** A 0–100 percentage with one decimal, in the interface language (e.g. 12.3% / 12,3 %). */
function formatPercent(percent: number): string {
  return formatNumber(percent / 100, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

/** Polls and displays live CPU/memory usage for a running service container. */
export default function ServiceStatsModal({
  serviceName,
  friendlyName,
  open,
  onClose,
}: ServiceStatsModalProps) {
  const { t } = useTranslation('apps')
  const [stats, setStats] = useState<Stats | null>(null)
  const [running, setRunning] = useState(true)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false

    async function poll() {
      const res = await api.getServiceStats(serviceName)
      if (cancelled || !res) return
      setRunning(res.running)
      setStats(res.stats)
      setLoading(false)
    }

    setLoading(true)
    poll()
    const id = setInterval(poll, 2000)
    return () => {
      cancelled = true
      clearInterval(id)
    }
  }, [open, serviceName])

  return (
    <StyledModal
      title={t('stats.title', { name: friendlyName })}
      open={open}
      onCancel={onClose}
      cancelText={t('common.close')}
    >
      <div className="space-y-4 text-sm">
        {!running ? (
          <p className="text-text-muted text-center py-6">
            {t('stats.notRunning')}
          </p>
        ) : !stats ? (
          <p className="text-text-muted text-center py-6">
            {loading ? t('common.loading') : t('stats.empty')}
          </p>
        ) : (
          <>
            <Bar label={t('stats.cpu')} percent={stats.cpuPercent} value={formatPercent(stats.cpuPercent)} />
            <Bar
              label={t('stats.memory')}
              percent={stats.memPercent}
              value={t('stats.memoryValue', {
                used: formatBytes(stats.memUsageBytes),
                limit: formatBytes(stats.memLimitBytes),
                percent: formatPercent(stats.memPercent),
              })}
            />
            <p className="text-xs text-text-muted">{t('stats.updatesEvery')}</p>
          </>
        )}
      </div>
    </StyledModal>
  )
}

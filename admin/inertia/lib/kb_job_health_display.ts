// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { computeJobHealth, type JobHealthStatus } from '../../app/utils/kb_job_health.js'
import i18n from '~/lib/i18n'

export { computeJobHealth, type JobHealthStatus } from '../../app/utils/kb_job_health.js'

/**
 * Visual presentation for each health status — pill color, dot color, and the
 * short label rendered alongside the dot. `label` and `ariaLabel` are `chat`
 * namespace keys, translated where rendered. Kept in one place so backend health
 * decisions (`computeJobHealth`) and frontend rendering stay in sync.
 */
export const JOB_HEALTH_DISPLAY: Record<
  JobHealthStatus,
  { dot: string; label: string; ariaLabel: string }
> = {
  waiting: {
    dot: 'bg-gray-400 dark:bg-gray-500',
    label: 'jobHealth.waiting.label',
    ariaLabel: 'jobHealth.waiting.ariaLabel',
  },
  healthy: {
    dot: 'bg-green-500',
    label: 'jobHealth.healthy.label',
    ariaLabel: 'jobHealth.healthy.ariaLabel',
  },
  slow: {
    dot: 'bg-yellow-500',
    label: 'jobHealth.slow.label',
    ariaLabel: 'jobHealth.slow.ariaLabel',
  },
  stalled: {
    dot: 'bg-red-500',
    label: 'jobHealth.stalled.label',
    ariaLabel: 'jobHealth.stalled.ariaLabel',
  },
  failed: {
    dot: 'bg-red-700',
    label: 'jobHealth.failed.label',
    ariaLabel: 'jobHealth.failed.ariaLabel',
  },
}

/**
 * Format a relative timestamp as "Xs ago", "Xm ago", "Xh ago" with sensible
 * thresholds for the KB Processing Queue's "Last activity" line.
 */
export function formatTimeAgo(timestampMs: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - timestampMs) / 1000))
  if (seconds < 5) return i18n.t('chat:timeAgo.justNow')
  if (seconds < 60) return i18n.t('chat:timeAgo.seconds', { count: seconds })
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return i18n.t('chat:timeAgo.minutes', { count: minutes })
  const hours = Math.floor(minutes / 60)
  return i18n.t('chat:timeAgo.hours', { count: hours })
}

/**
 * Convenience wrapper that resolves a job's health status without the caller
 * having to remember to pass `now`. Mostly for ergonomic frontend use.
 */
export function computeJobHealthNow(
  input: Omit<Parameters<typeof computeJobHealth>[0], 'now'>
): JobHealthStatus {
  return computeJobHealth({ ...input, now: Date.now() })
}

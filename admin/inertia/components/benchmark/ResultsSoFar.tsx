// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { IconCheck } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '~/lib/i18n'
import type { BenchmarkPartialResult } from '../../../types/benchmark'

/**
 * Horizontal strip of chips that fills in each stage's raw result as stages
 * complete during a live run. Renders nothing until the first result lands.
 */
// Units the server sends with each partial result, mapped to translated labels.
const UNIT_KEYS: Record<string, string> = {
  'tok/s': 'live.units.tokPerSec',
  'ops/s': 'live.units.opsPerSec',
  'MB/s': 'live.units.mbPerSec',
  'ev/s': 'live.units.evPerSec',
}

export default function ResultsSoFar({ partials }: { partials: BenchmarkPartialResult[] }) {
  const { t } = useTranslation('benchmark')
  if (partials.length === 0) return null

  return (
    <div className="bg-desert-white rounded-lg p-4 border border-desert-stone-light">
      <div className="text-xs font-semibold text-desert-stone-dark uppercase tracking-wide mb-3">
        {t('live.resultsSoFar')}
      </div>
      <div className="flex flex-wrap gap-2">
        {partials.map((p) => (
          <div
            key={p.status}
            className="flex items-center gap-2 rounded-md border border-desert-stone-light bg-desert-white px-3 py-1.5"
          >
            <IconCheck className="w-4 h-4 text-desert-green" />
            <span className="text-xs font-semibold text-desert-stone-dark uppercase tracking-wide">
              {t(`live.partials.${p.status}`, { defaultValue: p.label })}
            </span>
            <span className="text-sm font-bold font-mono tabular-nums text-desert-green">
              {formatNumber(p.value)}
              <span className="text-xs font-semibold text-desert-stone-dark ml-1">{UNIT_KEYS[p.unit] ? t(UNIT_KEYS[p.unit]) : p.unit}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

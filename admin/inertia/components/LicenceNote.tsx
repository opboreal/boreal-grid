/*
 * BOREAL licence note for a content pack (added by Op BOREAL).
 * Shows the credit line from the BOREAL catalog, and flags packs whose
 * licence bars commercial use: those are optional downloads, never in a kit.
 * Strings moved to language files (ADR 0006).
 */
import { useTranslation } from 'react-i18next'
import type { SpecResource } from '../../types/collections'

export default function LicenceNote({ resource }: { resource: SpecResource }) {
  const { t } = useTranslation('content')
  const licence = resource.license
  if (!licence) return null
  const nonCommercial = licence.commercial_use === false
  return (
    <div className="text-xs text-text-muted mt-0.5">
      {nonCommercial && (
        <span className="mr-1 rounded bg-desert-orange-lighter/40 px-1 py-0.5 text-desert-orange-dark">
          {t('licence.nonCommercial')}
        </span>
      )}
      <span title={licence.conditions ?? licence.name}>{licence.attribution}</span>
    </div>
  )
}

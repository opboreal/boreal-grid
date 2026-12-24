/*
 * Maple leaf badge for Canadian sources (added by Op BOREAL).
 * The leaf is Op BOREAL's own simple drawing in Maple Red (#C7433C), not the
 * flag's leaf, which is an official symbol.
 */
import { useTranslation } from 'react-i18next'
import classNames from 'classnames'

export function MapleLeaf({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title ? <title>{title}</title> : null}
      <path
        fill="#C7433C"
        d="M12 2l1.6 3.4 2.2-1-.6 4.2 3.3-2.6.9 2.1 2.6-.4-1.6 3.6 1.4 1-4.6 3.4.5 1.6-4.2-.6.1 4.3h-1.2l.1-4.3-4.2.6.5-1.6-4.6-3.4 1.4-1-1.6-3.6 2.6.4.9-2.1 3.3 2.6-.6-4.2 2.2 1z"
      />
    </svg>
  )
}

type Props = {
  /** 'icon' shows the leaf alone (with a tooltip); 'label' adds the words. */
  variant?: 'icon' | 'label'
  className?: string
  /** Light leaf background for use on dark cards. */
  onDark?: boolean
}

export default function CanadianBadge({ variant = 'icon', className, onDark }: Props) {
  const { t } = useTranslation('content')
  const label = t('origin.canadian')
  if (variant === 'icon') {
    return (
      <span
        className={classNames(
          'inline-flex items-center justify-center rounded-full align-middle',
          onDark ? 'bg-white p-0.5' : '',
          className
        )}
        title={label}
      >
        <MapleLeaf className="w-4 h-4" title={label} />
      </span>
    )
  }
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium align-middle',
        onDark ? 'bg-white text-[#C7433C]' : 'bg-[#C7433C]/10 text-[#C7433C]',
        className
      )}
      title={label}
    >
      <MapleLeaf className="w-3.5 h-3.5" />
      {label}
    </span>
  )
}

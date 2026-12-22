// Modified by Op BOREAL: user-facing text names BOREAL; strings moved to language files (ADR 0006).
import { useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import StyledModal from './StyledModal'
import Input from './inputs/Input'
import LinkTileIconPicker from './LinkTileIconPicker'
import DynamicIcon, { DynamicIconName } from './DynamicIcon'
import { normalizeCustomUrl } from '~/lib/navigation'
import { DEFAULT_LINK_TILE_ICON } from '../../constants/link_tile_icons'
import { DEFAULT_LINK_TILE_COLOR, LINK_TILE_COLORS } from '../../constants/link_tile_colors'
import { ServiceSlim } from '../../types/services'
import api from '~/lib/api'
import { PRODUCT_NAME } from '~/lib/brand'

interface LinkTileModalProps {
  open: boolean
  /** The tile being edited, or null when creating a new one. */
  tile: ServiceSlim | null
  onClose: () => void
  onSaved: () => void
  showError: (msg: string) => void
}

/**
 * Create or edit a dashboard link: a shortcut to something the user already runs.
 *
 * One URL field rather than separate host/port/path. People paste URLs, and it
 * gets https and sub-paths for free. A bare "192.168.1.50:8080" is accepted and
 * gains http:// automatically, which is what most LAN devices need.
 */
export default function LinkTileModal({
  open,
  tile,
  onClose,
  onSaved,
  showError,
}: LinkTileModalProps) {
  const { t } = useTranslation('ui')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [icon, setIcon] = useState<string>(DEFAULT_LINK_TILE_ICON)
  const [color, setColor] = useState<string>(DEFAULT_LINK_TILE_COLOR)
  const [submitting, setSubmitting] = useState(false)

  const isEdit = Boolean(tile)

  useEffect(() => {
    if (!open) return
    setName(tile?.friendly_name ?? '')
    setUrl(tile?.custom_url ?? '')
    setDescription(tile?.description ?? '')
    setIcon(tile?.icon ?? DEFAULT_LINK_TILE_ICON)
    setColor(tile?.link_color ?? DEFAULT_LINK_TILE_COLOR)
  }, [open, tile])

  const trimmedName = name.trim()
  const trimmedUrl = url.trim()
  const normalized = normalizeCustomUrl(url)
  const urlInvalid = trimmedUrl.length > 0 && !normalized
  const canSave = trimmedName.length > 0 && Boolean(normalized)

  async function handleSave() {
    if (!canSave) return
    setSubmitting(true)

    const payload = {
      friendly_name: trimmedName,
      url: trimmedUrl,
      description: description.trim() ? description.trim() : null,
      icon,
      link_color: color,
    }

    const result = isEdit
      ? await api.updateLinkTile({ ...payload, service_name: tile!.service_name })
      : await api.createLinkTile(payload)

    setSubmitting(false)

    if (!result?.success) {
      showError(
        isEdit
          ? t('linkTile.saveFailed')
          : t('linkTile.addFailed')
      )
      return
    }
    onSaved()
  }

  return (
    <StyledModal
      title={isEdit ? t('linkTile.editTitle') : t('linkTile.addTitle')}
      open={open}
      onCancel={onClose}
      onClose={onClose}
      cancelText={t('actions.cancel')}
      onConfirm={handleSave}
      confirmVariant="primary"
      confirmText={isEdit ? t('actions.save') : t('linkTile.addConfirm')}
      confirmIcon="IconCheck"
      confirmLoading={submitting}
      confirmDisabled={!canSave}
    >
      <div className="space-y-4 text-sm">
        <p className="text-text-muted">
          {t('linkTile.intro', { name: PRODUCT_NAME })}
        </p>

        <Input
          name="linkName"
          label={t('linkTile.nameLabel')}
          placeholder={t('linkTile.namePlaceholder')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
        />

        <div>
          <Input
            name="linkUrl"
            label={t('linkTile.urlLabel')}
            placeholder="192.168.1.50:8080"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            error={urlInvalid}
          />
          {urlInvalid ? (
            <p className="mt-1.5 text-xs text-red-500">
              {t('linkTile.urlInvalid', { example1: '192.168.1.50:8080', example2: 'https://nas.local' })}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-text-muted">
              <Trans
                t={t}
                i18nKey="linkTile.opensAs"
                values={{ url: normalized || t('linkTile.notSetYet') }}
                components={{ url: <span className="font-mono break-all text-text-primary" /> }}
              />
            </p>
          )}
        </div>

        <Input
          name="linkDescription"
          label={t('linkTile.descriptionLabel')}
          placeholder={t('linkTile.descriptionPlaceholder')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
        />

        <div>
          <p className="mb-1.5 flex items-center gap-2 font-medium text-text-primary">
            {t('linkTile.iconLabel')}
            <span className="text-text-secondary">
              <DynamicIcon icon={icon as DynamicIconName} className="!size-5" />
            </span>
          </p>
          <LinkTileIconPicker value={icon} onChange={setIcon} />
        </div>

        <div>
          <p className="mb-1.5 font-medium text-text-primary">{t('linkTile.colorLabel')}</p>
          <div className="flex items-center gap-2">
            {LINK_TILE_COLORS.map((option) => (
              <button
                key={option.id}
                type="button"
                title={t(`linkTile.colors.${option.id}`, { defaultValue: option.label })}
                aria-label={t(`linkTile.colors.${option.id}`, { defaultValue: option.label })}
                aria-pressed={color === option.id}
                onClick={() => setColor(option.id)}
                className={`h-7 w-7 rounded transition-transform ${option.swatch} ${
                  color === option.id
                    ? 'scale-110 ring-2 ring-offset-2 ring-text-primary'
                    : 'opacity-70 hover:opacity-100'
                }`}
              />
            ))}
          </div>
          <p className="mt-1.5 text-xs text-text-muted">
            {t('linkTile.colorHelp', { name: PRODUCT_NAME })}
          </p>
        </div>
      </div>
    </StyledModal>
  )
}

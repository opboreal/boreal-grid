/*
 * Places on the map (added by Op BOREAL, 2026-12-23): hospitals, clinics,
 * pharmacies, fire halls, water points and other useful places from the
 * installed Places layers, a "nearest hospital" button, a name search and the
 * list of layers that can be downloaded. Helpers in ~/lib/places.ts.
 */
import { Layer, Popup, Source } from 'react-map-gl/maplibre'
import type { MapRef } from 'react-map-gl/maplibre'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconBuildingHospital, IconChevronDown, IconChevronUp, IconMapPin } from '@tabler/icons-react'

import api, { type PlacesCatalogLayer, type PlacesLayerSummary } from '~/lib/api'
import {
  PLACE_COLOURS,
  PLACE_KIND_ORDER,
  nearestPlaces,
  searchPlaces,
  toPlaces,
  type Place,
  type PlaceFeature,
  type PlaceKind,
} from '~/lib/places'
import { MapleLeaf } from '~/components/CanadianBadge'

const HIDDEN_KINDS_KEY = 'boreal:places-hidden-kinds'
export const PLACES_LAYER_PREFIX = 'boreal-places-'

type LoadedLayer = { summary: PlacesLayerSummary; features: PlaceFeature[] }

function loadHiddenKinds(): PlaceKind[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KINDS_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((k) => PLACE_KIND_ORDER.includes(k)) : []
  } catch {
    return []
  }
}

/** Installed layers, their points, and the catalog's downloadable layers. */
export function usePlaces() {
  const [layers, setLayers] = useState<LoadedLayer[]>([])
  const [available, setAvailable] = useState<PlacesCatalogLayer[]>([])
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [hiddenKinds, setHiddenKinds] = useState<PlaceKind[]>(loadHiddenKinds)

  const refresh = useCallback(async () => {
    const index = await api.listPlacesLayers()
    if (!index) return
    setAvailable(index.available)
    setCatalogError(index.catalog_error)
    const loaded: LoadedLayer[] = []
    for (const summary of index.installed) {
      const data = await api.getPlacesLayer(summary.id)
      if (data?.features) loaded.push({ summary, features: data.features })
    }
    setLayers(loaded)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const toggleKind = useCallback((kind: PlaceKind) => {
    setHiddenKinds((prev) => {
      const next = prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind]
      try {
        localStorage.setItem(HIDDEN_KINDS_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const places = useMemo(() => layers.flatMap((l) => toPlaces(l.summary.id, l.features)), [layers])
  const kindCounts = useMemo(() => {
    const counts: Partial<Record<PlaceKind, number>> = {}
    for (const p of places) counts[p.kind] = (counts[p.kind] ?? 0) + 1
    return counts
  }, [places])

  return { layers, places, kindCounts, available, catalogError, hiddenKinds, toggleKind, refresh }
}

/** The circle layers. Render inside <Map>. */
export function PlacesSources({ layers, hiddenKinds }: { layers: LoadedLayer[]; hiddenKinds: PlaceKind[] }) {
  const { i18n } = useTranslation()
  const lang = i18n.language?.startsWith('fr') ? 'fr' : 'en'
  const shownKinds = PLACE_KIND_ORDER.filter((k) => !hiddenKinds.includes(k))
  const colour: any = ['match', ['get', 'kind']]
  for (const kind of PLACE_KIND_ORDER) colour.push(kind, PLACE_COLOURS[kind])
  colour.push('#666666')

  return (
    <>
      {layers.map(({ summary, features }) => (
        <Source
          key={summary.id}
          id={`${PLACES_LAYER_PREFIX}${summary.id}`}
          type="geojson"
          data={{ type: 'FeatureCollection', features } as any}
          attribution={summary.attribution[lang]}
        >
          <Layer
            id={`${PLACES_LAYER_PREFIX}${summary.id}`}
            type="circle"
            filter={['in', ['get', 'kind'], ['literal', shownKinds]]}
            paint={{
              'circle-color': colour,
              'circle-radius': [
                'interpolate', ['linear'], ['zoom'],
                3, ['case', ['==', ['get', 'kind'], 'hospital'], 3.5, 2],
                10, ['case', ['==', ['get', 'kind'], 'hospital'], 7, 4.5],
                15, ['case', ['==', ['get', 'kind'], 'hospital'], 10, 7],
              ],
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 3, 0.5, 12, 1.5],
            }}
          />
        </Source>
      ))}
    </>
  )
}

export function placeFromMapFeature(feature: any): Place | null {
  if (!feature?.layer?.id?.startsWith(PLACES_LAYER_PREFIX)) return null
  const [lon, lat] = feature.geometry?.coordinates ?? []
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null
  return { ...(feature.properties as any), lon, lat, layerId: feature.layer.id.slice(PLACES_LAYER_PREFIX.length) }
}

export function PlacePopup({
  place,
  km,
  layers,
  onClose,
}: {
  place: Place
  km?: number
  layers: LoadedLayer[]
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('maps')
  const lang = i18n.language?.startsWith('fr') ? 'fr' : 'en'
  const layer = layers.find((l) => l.summary.id === place.layerId)?.summary
  const address = [place.address, place.city, place.province, place.postal].filter(Boolean).join(', ')
  return (
    <Popup longitude={place.lon} latitude={place.lat} anchor="bottom" offset={12} onClose={onClose} closeOnClick={false} maxWidth="300px">
      <div className="text-sm text-gray-900">
        <div className="font-semibold">{place.name || t(`places.kinds.${place.kind}`)}</div>
        <div className="text-xs" style={{ color: PLACE_COLOURS[place.kind] }}>
          {t(`places.kinds.${place.kind}`)}
          {place.emergency ? ` · ${t('places.emergency')}` : ''}
        </div>
        {address && <div className="mt-1">{address}</div>}
        {place.phone && <div>{place.phone}</div>}
        {place.opening_hours && <div className="text-xs">{place.opening_hours}</div>}
        {km !== undefined && (
          <div className="mt-1 text-xs">{t('places.straightLine', { km: km < 10 ? km.toFixed(1) : Math.round(km) })}</div>
        )}
        <div className="mt-1 text-xs text-gray-600">
          {t('places.confirm')}
        </div>
        {layer && (
          <div className="mt-1 text-[10px] text-gray-500">
            {layer.title[lang]} · {t('places.dataDate', { date: layer.data_date })}
          </div>
        )}
      </div>
    </Popup>
  )
}

type PanelProps = {
  mapRef: React.RefObject<MapRef | null>
  state: ReturnType<typeof usePlaces>
  onSelect: (place: Place, km?: number) => void
  onMouseEnter?: () => void
}

export function PlacesPanel({ mapRef, state, onSelect, onMouseEnter }: PanelProps) {
  const { t, i18n } = useTranslation('maps')
  const lang = i18n.language?.startsWith('fr') ? 'fr' : 'en'
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [nearest, setNearest] = useState<{ place: Place; km: number }[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const hasHospitals = (state.kindCounts.hospital ?? 0) > 0
  const results = useMemo(() => searchPlaces(state.places, query), [state.places, query])
  const installedIds = new Set(state.layers.map((l) => l.summary.id))

  const flyTo = (place: Place, km?: number) => {
    mapRef.current?.flyTo({ center: [place.lon, place.lat], zoom: Math.max(mapRef.current.getZoom(), 13) })
    onSelect(place, km)
  }

  const findNearestHospital = () => {
    const centre = mapRef.current?.getCenter()
    if (!centre) return
    const found = nearestPlaces(state.places, { lat: centre.lat, lon: centre.lng }, ['hospital'], 3)
    setNearest(found)
    setOpen(true)
    if (found[0]) flyTo(found[0].place, found[0].km)
  }

  const install = async (id: string) => {
    setBusy(id)
    setMessage(null)
    try {
      await api.installPlacesLayer(id)
      await state.refresh()
    } catch (error: any) {
      setMessage(error?.response?.data?.detail ?? error?.response?.data?.message ?? String(error))
    } finally {
      setBusy(null)
    }
  }

  const remove = async (id: string) => {
    setBusy(id)
    await api.removePlacesLayer(id)
    await state.refresh()
    setBusy(null)
  }

  return (
    <div className="absolute left-4 bottom-14 z-40 flex flex-col items-start gap-2" onMouseEnter={onMouseEnter}>
      {hasHospitals && (
        <button
          type="button"
          onClick={findNearestHospital}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-white shadow-lg"
          style={{ background: PLACE_COLOURS.hospital }}
          title={t('places.nearestHint')}
        >
          <IconBuildingHospital size={18} />
          {t('places.nearestHospital')}
        </button>
      )}

      {open ? (
        <div className="w-80 max-h-[60vh] overflow-y-auto rounded-lg border border-border-subtle bg-surface-primary/95 p-3 text-sm text-text-primary shadow-lg backdrop-blur-sm">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold">{t('places.title')}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('places.close')}>
              <IconChevronDown size={18} />
            </button>
          </div>

          {nearest && (
            <div className="mb-3">
              <div className="text-xs font-semibold text-text-muted">{t('places.nearestTitle')}</div>
              {nearest.length === 0 && <div className="text-xs">{t('places.noneNear')}</div>}
              {nearest.map(({ place, km }) => (
                <button
                  key={`${place.layerId}-${place.id}`}
                  type="button"
                  className="block w-full text-left hover:underline"
                  onClick={() => flyTo(place, km)}
                >
                  {place.name} <span className="text-text-muted">· {km < 10 ? km.toFixed(1) : Math.round(km)} km</span>
                </button>
              ))}
              {nearest.length > 0 && <div className="mt-1 text-[11px] text-text-muted">{t('places.straightLineNote')}</div>}
            </div>
          )}

          {state.places.length > 0 && (
            <>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('places.searchPlaceholder')}
                className="mb-2 w-full rounded border border-border-subtle bg-surface-primary px-2 py-1"
              />
              {results.map((place) => (
                <button
                  key={`${place.layerId}-${place.id}`}
                  type="button"
                  className="block w-full text-left hover:underline"
                  onClick={() => flyTo(place)}
                >
                  <span style={{ color: PLACE_COLOURS[place.kind] }}>●</span> {place.name}
                  <span className="text-text-muted"> · {place.city}</span>
                </button>
              ))}

              <div className="mt-3 text-xs font-semibold text-text-muted">{t('places.show')}</div>
              <div className="grid grid-cols-2 gap-x-2">
                {PLACE_KIND_ORDER.filter((k) => state.kindCounts[k]).map((kind) => (
                  <label key={kind} className="flex cursor-pointer items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={!state.hiddenKinds.includes(kind)}
                      onChange={() => state.toggleKind(kind)}
                    />
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: PLACE_COLOURS[kind] }} />
                    {t(`places.kinds.${kind}`)} ({state.kindCounts[kind]})
                  </label>
                ))}
              </div>
            </>
          )}

          <div className="mt-3 text-xs font-semibold text-text-muted">{t('places.layers')}</div>
          {state.layers.length === 0 && <div className="text-xs">{t('places.noneInstalled')}</div>}
          {state.layers.map(({ summary }) => (
            <div key={summary.id} className="mt-1 flex items-start justify-between gap-2 text-xs">
              <span>
                {summary.origin === 'CA' && <MapleLeaf className="mr-1 inline h-3.5 w-3.5" />}
                {summary.title[lang]} ({summary.count})
                <span className="block text-text-muted">{t('places.dataDate', { date: summary.data_date })}</span>
              </span>
              <button type="button" disabled={busy === summary.id} className="text-text-muted hover:underline" onClick={() => remove(summary.id)}>
                {t('places.remove')}
              </button>
            </div>
          ))}
          {state.available
            .filter((layer) => !installedIds.has(layer.id))
            .map((layer) => (
              <div key={layer.id} className="mt-1 flex items-start justify-between gap-2 text-xs">
                <span>
                  {layer.boreal.origin === 'CA' && <MapleLeaf className="mr-1 inline h-3.5 w-3.5" />}
                  {layer.title[lang]}
                  <span className="block text-text-muted">{layer.description[lang]} · {layer.size_mb} MB</span>
                </span>
                <button type="button" disabled={busy !== null} className="font-semibold text-desert-green hover:underline" onClick={() => install(layer.id)}>
                  {busy === layer.id ? t('places.downloading') : t('places.download')}
                </button>
              </div>
            ))}
          {state.catalogError && state.layers.length === 0 && (
            <div className="mt-1 text-xs text-text-muted">{t('places.catalogOffline')}</div>
          )}
          {message && <div className="mt-1 text-xs text-red-700">{message}</div>}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-primary/95 px-3 py-2 text-sm text-text-primary shadow-lg backdrop-blur-sm hover:bg-surface-secondary"
        >
          <IconMapPin size={16} />
          {t('places.title')}
          <IconChevronUp size={16} />
        </button>
      )}
    </div>
  )
}

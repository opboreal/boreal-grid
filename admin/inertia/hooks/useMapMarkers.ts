// Modified by Op BOREAL (ADR 0006): strings moved to language files
// eslint-disable-next-line @unicorn/filename-case
import { useCallback, useEffect, useState } from 'react'

import api from '~/lib/api'
import i18n from '~/lib/i18n'
import type { MapMarkerResponse } from '../../types/maps'

// Op BOREAL (ADR 0006): `label` is a getter so it is translated when read, not at module load.
export const PIN_COLORS = [
  { id: 'orange', get label() { return i18n.t('ui:mapMarkers.colors.orange') }, hex: '#a84a12' },
  { id: 'red', get label() { return i18n.t('ui:mapMarkers.colors.red') }, hex: '#994444' },
  { id: 'green', get label() { return i18n.t('ui:mapMarkers.colors.green') }, hex: '#424420' },
  { id: 'blue', get label() { return i18n.t('ui:mapMarkers.colors.blue') }, hex: '#2563eb' },
  { id: 'purple', get label() { return i18n.t('ui:mapMarkers.colors.purple') }, hex: '#7c3aed' },
  { id: 'yellow', get label() { return i18n.t('ui:mapMarkers.colors.yellow') }, hex: '#ca8a04' },
] as const

export type PinColorId = (typeof PIN_COLORS)[number]['id']

export type MarkerIcon = 'pin' | 'circle' | 'star'

export interface MapMarker {
  id: number
  name: string
  longitude: number
  latitude: number
  color: PinColorId
  customColor?: string | null
  icon?: MarkerIcon | string | null
  iconColor?: string | null
  visible: boolean
  notes?: string | null
  createdAt: string
  updatedAt?: string
}

type CreateMapMarkerValues = {
  name: string
  longitude: number
  latitude: number
  color?: PinColorId
  customColor?: string | null
  icon?: MarkerIcon | string | null
  iconColor?: string | null
  visible?: boolean
  notes?: string | null
}

type UpdateMapMarkerValues = {
  name?: string
  color?: PinColorId
  customColor?: string | null
  icon?: MarkerIcon | string | null
  iconColor?: string | null
  visible?: boolean
  notes?: string | null
}

const mapMarkerResponse = (marker: MapMarkerResponse): MapMarker => ({
  id: marker.id,
  name: marker.name,
  longitude: marker.longitude,
  latitude: marker.latitude,
  color: marker.color as PinColorId,
  customColor: marker.custom_color ?? null,
  icon: marker.icon ?? null,
  iconColor: marker.icon_color ?? null,
  visible: marker.visible ?? true,
  notes: marker.notes ?? null,
  createdAt: marker.created_at,
  updatedAt: marker.updated_at,
})

export function useMapMarkers() {
  const [markers, setMarkers] = useState<MapMarker[]>([])
  const [loaded, setLoaded] = useState(false)

  // Load markers from API on mount
  useEffect(() => {
    api.listMapMarkers().then((data) => {
      if (data) {
        setMarkers(data.map(mapMarkerResponse))
      }

      setLoaded(true)
    })
  }, [])

  const addMarker = useCallback(async (values: CreateMapMarkerValues) => {
    const result = await api.createMapMarker({
      name: values.name,
      longitude: values.longitude,
      latitude: values.latitude,
      color: values.color ?? 'orange',
      custom_color: values.customColor ?? null,
      icon: values.icon ?? null,
      icon_color: values.iconColor ?? null,
      visible: values.visible ?? true,
      notes: values.notes ?? null,
    })

    if (result) {
      const marker = mapMarkerResponse(result)
      setMarkers((prev) => [...prev, marker])
      return marker
    }

    return null
  }, [])

  const updateMarker = useCallback(async (id: number, updates: UpdateMapMarkerValues) => {
    const result = await api.updateMapMarker(id, {
      name: updates.name,
      color: updates.color,
      custom_color: updates.customColor,
      icon: updates.icon,
      icon_color: updates.iconColor,
      visible: updates.visible,
      notes: updates.notes,
    })

    if (result) {
      const marker = mapMarkerResponse(result)

      setMarkers((prev) =>
        prev.map((existingMarker) => (existingMarker.id === id ? marker : existingMarker))
      )

      return marker
    }

    return null
  }, [])

  const deleteMarker = useCallback(async (id: number) => {
    await api.deleteMapMarker(id)
    setMarkers((prev) => prev.filter((marker) => marker.id !== id))
  }, [])

  return { markers, loaded, addMarker, updateMarker, deleteMarker }
}

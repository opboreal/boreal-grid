// Modified by Op BOREAL (ADR 0006): strings moved to language files
import {
  IconAlertTriangle,
  IconAmbulance,
  IconAntenna,
  IconBandage,
  IconBarrel,
  IconBattery,
  IconBed,
  IconBolt,
  IconBuildingHospital,
  IconCampfire,
  IconCar,
  IconDoor,
  IconDroplet,
  IconFirstAidKit,
  IconFish,
  IconFlag,
  IconGasStation,
  IconHome,
  IconMapPinFilled,
  IconMeat,
  IconMountain,
  IconPackage,
  IconPill,
  IconRadio,
  IconRoute,
  IconSeeding,
  IconSkull,
  IconSolarPanel,
  IconStethoscope,
  IconTent,
  IconTool,
  IconToolsKitchen2,
  IconTractor,
  IconTrees,
  IconTruck,
  IconWheat,
  IconWifi,
} from '@tabler/icons-react'
import type { IconProps } from '@tabler/icons-react'
import type { ComponentType } from 'react'

/**
 * The marker icon set: a curated 36, laid out as six rows of six.
 *
 * Deliberately named imports rather than `import * as TablerIcons`. The
 * namespace form pulls the entire icon library into the maps bundle -- when this
 * picker offered all of Tabler *and* all of Font Awesome it took the maps chunk
 * from 864 kB to 5,774 kB, and gave the user 160 pages to scroll through,
 * including brand logos and text-alignment glyphs. Neither is what someone
 * marking a water source needs.
 *
 * Adding an icon means adding it here, which is the point: the list stays
 * meaningful for marking a place on a map you are relying on offline.
 */
export type MarkerIconEntry = {
  /** Stored on the marker row, e.g. `tabler:IconDroplet`. */
  name: string
  /** Language-file key (maps namespace) of the button tooltip; translate with t() when shown. */
  labelKey: string
  Icon: ComponentType<IconProps>
}

const entry = (
  Icon: ComponentType<IconProps>,
  tablerName: string,
  labelKey: string
): MarkerIconEntry => ({ name: `tabler:${tablerName}`, labelKey, Icon })

export const MARKER_ICONS: MarkerIconEntry[] = [
  // Water and food
  entry(IconDroplet, 'IconDroplet', 'markerIcons.water'),
  entry(IconBarrel, 'IconBarrel', 'markerIcons.waterStorage'),
  entry(IconToolsKitchen2, 'IconToolsKitchen2', 'markerIcons.food'),
  entry(IconWheat, 'IconWheat', 'markerIcons.grainOrCrops'),
  entry(IconMeat, 'IconMeat', 'markerIcons.meatOrGame'),
  entry(IconFish, 'IconFish', 'markerIcons.fishing'),

  // Shelter and living
  entry(IconHome, 'IconHome', 'markerIcons.building'),
  entry(IconTent, 'IconTent', 'markerIcons.camp'),
  entry(IconBed, 'IconBed', 'markerIcons.shelter'),
  entry(IconDoor, 'IconDoor', 'markerIcons.entrance'),
  entry(IconCampfire, 'IconCampfire', 'markerIcons.fire'),
  entry(IconSeeding, 'IconSeeding', 'markerIcons.garden'),

  // Medical
  entry(IconFirstAidKit, 'IconFirstAidKit', 'markerIcons.firstAid'),
  entry(IconBuildingHospital, 'IconBuildingHospital', 'markerIcons.hospital'),
  entry(IconStethoscope, 'IconStethoscope', 'markerIcons.clinic'),
  entry(IconPill, 'IconPill', 'markerIcons.medication'),
  entry(IconBandage, 'IconBandage', 'markerIcons.medicalSupplies'),
  entry(IconAmbulance, 'IconAmbulance', 'markerIcons.ambulance'),

  // Power and communications
  entry(IconBolt, 'IconBolt', 'markerIcons.power'),
  entry(IconSolarPanel, 'IconSolarPanel', 'markerIcons.solar'),
  entry(IconBattery, 'IconBattery', 'markerIcons.battery'),
  entry(IconAntenna, 'IconAntenna', 'markerIcons.antenna'),
  entry(IconRadio, 'IconRadio', 'markerIcons.radio'),
  entry(IconWifi, 'IconWifi', 'markerIcons.network'),

  // Transport and supply
  entry(IconGasStation, 'IconGasStation', 'markerIcons.fuel'),
  entry(IconCar, 'IconCar', 'markerIcons.vehicle'),
  entry(IconTruck, 'IconTruck', 'markerIcons.truck'),
  entry(IconTractor, 'IconTractor', 'markerIcons.machinery'),
  entry(IconPackage, 'IconPackage', 'markerIcons.cacheOrSupplies'),
  entry(IconTool, 'IconTool', 'markerIcons.tools'),

  // Terrain, routes and hazards
  entry(IconMountain, 'IconMountain', 'markerIcons.highGround'),
  entry(IconTrees, 'IconTrees', 'markerIcons.woodland'),
  entry(IconRoute, 'IconRoute', 'markerIcons.route'),
  entry(IconFlag, 'IconFlag', 'markerIcons.rallyPoint'),
  entry(IconAlertTriangle, 'IconAlertTriangle', 'markerIcons.hazard'),
  entry(IconSkull, 'IconSkull', 'markerIcons.danger'),
]

/** The pin used when a marker has no icon, or names one no longer in the set. */
export const DEFAULT_MARKER_ICON = IconMapPinFilled

const BY_NAME = new Map(MARKER_ICONS.map((i) => [i.name, i.Icon]))

/**
 * Resolve a stored icon name to a component, falling back to the default pin.
 *
 * The fallback matters beyond bad data: a marker saved with an icon that is
 * later removed from the set must still render, rather than blanking the pin.
 */
export function resolveMarkerIcon(
  icon?: string | null,
  fallback: ComponentType<IconProps> = DEFAULT_MARKER_ICON
): ComponentType<IconProps> {
  if (!icon) return fallback
  return BY_NAME.get(icon) ?? fallback
}

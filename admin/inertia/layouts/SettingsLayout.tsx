// Modified by Op BOREAL (ADR 0006): strings moved to language files
import {
  IconAdjustments,
  IconArrowBigUpLines,
  IconBox,
  IconChartBar,
  IconCode,
  IconDashboard,
  IconFolder,
  IconGavel,
  IconLanguage,
  IconHeart,
  IconMapRoute,
  IconMovie,
  IconSettings,
  IconWand,
  IconZoom
} from '@tabler/icons-react'
import { usePage } from '@inertiajs/react'
import StyledSidebar from '~/components/StyledSidebar'
import { getServiceLink } from '~/lib/navigation'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import useCreatorPacks from '~/hooks/useCreatorPacks'
import { useSystemSetting } from '~/hooks/useSystemSetting'
import { SERVICE_NAMES } from '../../constants/service_names'
import { useTranslation } from 'react-i18next'

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props
  const { t } = useTranslation('ui')
  const aiAssistantInstallStatus = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)
  // Only show the Creator Packs entry on builds that can actually install packs
  // (release-injected key present) — a fork built from source has no key.
  const { configured: creatorPacksConfigured } = useCreatorPacks()
  // Dozzle is a management-compose container rather than a `services` row, so the
  // per-app custom_url override has nothing to attach to. Fall back to the override
  // set in Advanced settings so the link works behind a reverse proxy / local DNS.
  const { data: serviceLogsUrlSetting } = useSystemSetting({ key: 'ui.serviceLogsUrl' })

  const navigation = [
    ...(aiAssistantInstallStatus.isInstalled ? [{ name: aiAssistantName, href: '/settings/models', icon: IconWand, current: false }] : []),
    { name: t('settingsNav.supplyDepot'), href: '/supply-depot', icon: IconBox, current: false },
    { name: t('settingsNav.benchmark'), href: '/settings/benchmark', icon: IconChartBar, current: false },
    { name: t('settingsNav.contentExplorer'), href: '/settings/zim/remote-explorer', icon: IconZoom, current: false },
    { name: t('settingsNav.contentManager'), href: '/settings/zim', icon: IconFolder, current: false },
    ...(creatorPacksConfigured ? [{ name: t('settingsNav.creatorPacks'), href: '/settings/creator-packs', icon: IconMovie, current: false }] : []),
    { name: t('settingsNav.mapsManager'), href: '/settings/maps', icon: IconMapRoute, current: false },
    {
      name: t('settingsNav.serviceLogs'),
      // Modified by Op BOREAL: BOREAL's own Dozzle (bench/compose.yaml) on 19999, not NOMAD's 9999.
      href: getServiceLink('19999', serviceLogsUrlSetting?.value),
      icon: IconDashboard,
      current: false,
      target: '_blank',
    },
    {
      name: t('settingsNav.checkForUpdates'),
      href: '/settings/update',
      icon: IconArrowBigUpLines,
      current: false,
    },
    { name: t('settingsNav.system'), href: '/settings/system', icon: IconSettings, current: false },
    // Op BOREAL: interface language (ADR 0006)
    { name: t('language:settings.navLabel'), href: '/settings/language', icon: IconLanguage, current: false },
    { name: t('settingsNav.advanced'), href: '/settings/advanced', icon: IconAdjustments, current: false },
    { name: t('settingsNav.apiReference'), href: '/reference', icon: IconCode, current: false },
    { name: t('settingsNav.supportProject'), href: '/settings/support', icon: IconHeart, current: false },
    { name: t('settingsNav.legalNotices'), href: '/settings/legal', icon: IconGavel, current: false },
  ]

  return (
    <div className="min-h-screen flex flex-row bg-surface-secondary/90">
      <StyledSidebar title={t('settingsNav.title')} items={navigation} />
      {children}
    </div>
  )
}

// Modified by Op BOREAL: user-facing text names BOREAL; ADR 0006: strings moved to language files.
import { Head } from '@inertiajs/react'
import { useTranslation } from 'react-i18next'
import { formatDateTime, formatNumber } from '~/lib/i18n'
import SettingsLayout from '~/layouts/SettingsLayout'
import { SystemInformationResponse } from '../../../types/system'
import { formatBytes } from '~/lib/util'
import { getAllDiskDisplayItems } from '~/hooks/useDiskDisplayData'
import CircularGauge from '~/components/systeminfo/CircularGauge'
import HorizontalBarChart from '~/components/HorizontalBarChart'
import InfoCard from '~/components/systeminfo/InfoCard'
import Alert from '~/components/Alert'
import GpuPassthroughAlert from '~/components/GpuPassthroughAlert'
import { useSystemInfo } from '~/hooks/useSystemInfo'
import StatusCard from '~/components/systeminfo/StatusCard'
import { IconCpu, IconDatabase, IconServer, IconDeviceDesktop, IconComponents } from '@tabler/icons-react'

export default function SettingsPage(props: {
  system: { info: SystemInformationResponse | undefined }
}) {
  const { t } = useTranslation('system')
  const { data: info } = useSystemInfo({
    initialData: props.system.info,
  })

  // Use (total - available) to reflect actual memory pressure.
  // mem.used includes reclaimable buff/cache on Linux, which inflates the number.
  const memoryUsed = info?.mem.total && info?.mem.available != null
    ? info.mem.total - info.mem.available
    : info?.mem.used || 0
  const memoryUsagePercent = info?.mem.total
    ? ((memoryUsed / info.mem.total) * 100).toFixed(1)
    : 0

  const swapUsagePercent = info?.mem.swaptotal
    ? ((info.mem.swapused / info.mem.swaptotal) * 100).toFixed(1)
    : 0

  const uptimeSeconds = info?.uptime.uptime || 0
  const uptimeDays = Math.floor(uptimeSeconds / 86400)
  const uptimeHours = Math.floor((uptimeSeconds % 86400) / 3600)
  const uptimeMinutes = Math.floor((uptimeSeconds % 3600) / 60)
  const uptimeDisplay = uptimeDays > 0
    ? t('info.status.uptimeDays', { d: uptimeDays, h: uptimeHours, m: uptimeMinutes })
    : uptimeHours > 0
      ? t('info.status.uptimeHours', { h: uptimeHours, m: uptimeMinutes })
      : t('info.status.uptimeMinutes', { m: uptimeMinutes })

  // Build storage display items - fall back to fsSize when disk array is empty
  const storageItems = getAllDiskDisplayItems(info?.disk, info?.fsSize)

  return (
    <SettingsLayout>
      <Head title={t('info.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-6 lg:px-12 py-6 lg:py-8">
          <div className="mb-8">
            <h1 className="text-4xl font-bold text-desert-green mb-2">{t('info.pageTitle')}</h1>
            <p className="text-desert-stone-dark">
              {t('info.subtitle', { time: formatDateTime(new Date()) })}
            </p>
          </div>
          {Number(memoryUsagePercent) > 90 && (
            <div className="mb-6">
              <Alert
                type="error"
                title={t('info.highMemory.title')}
                message={t('info.highMemory.message')}
                variant="bordered"
              />
            </div>
          )}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('info.resources.heading')}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm hover:shadow-lg transition-shadow">
                <CircularGauge
                  value={info?.currentLoad.currentLoad || 0}
                  label={t('info.resources.cpu')}
                  size="lg"
                  variant="cpu"
                  subtext={t('info.resources.cores', { count: info?.cpu.cores || 0 })}
                  icon={<IconCpu className="w-8 h-8" />}
                />
              </div>
              <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm hover:shadow-lg transition-shadow">
                <CircularGauge
                  value={Number(memoryUsagePercent)}
                  label={t('info.resources.memory')}
                  size="lg"
                  variant="memory"
                  subtext={t('info.resources.usedOfTotal', { used: formatBytes(memoryUsed), total: formatBytes(info?.mem.total || 0) })}
                  icon={<IconDatabase className="w-8 h-8" />}
                />
              </div>
              <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm hover:shadow-lg transition-shadow">
                <CircularGauge
                  value={Number(swapUsagePercent)}
                  label={t('info.resources.swap')}
                  size="lg"
                  variant="disk"
                  subtext={t('info.resources.usedOfTotal', { used: formatBytes(info?.mem.swapused || 0), total: formatBytes(info?.mem.swaptotal || 0) })}
                  icon={<IconServer className="w-8 h-8" />}
                />
              </div>
            </div>
          </section>
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('info.details.heading')}
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <InfoCard
                title={t('info.details.os.title')}
                icon={<IconDeviceDesktop className="w-6 h-6" />}
                variant="elevated"
                data={[
                  { label: t('info.details.os.distribution'), value: info?.os.distro },
                  { label: t('info.details.os.kernel'), value: info?.os.kernel },
                  { label: t('info.details.os.architecture'), value: info?.os.arch },
                  { label: t('info.details.os.hostname'), value: info?.os.hostname },
                  { label: t('info.details.os.platform'), value: info?.os.platform },
                ]}
              />
              <InfoCard
                title={t('info.details.processor.title')}
                icon={<IconCpu className="w-6 h-6" />}
                variant="elevated"
                data={[
                  { label: t('info.details.processor.manufacturer'), value: info?.cpu.manufacturer },
                  { label: t('info.details.processor.brand'), value: info?.cpu.brand },
                  { label: t('info.details.processor.cores'), value: info?.cpu.cores },
                  { label: t('info.details.processor.physicalCores'), value: info?.cpu.physicalCores },
                  {
                    label: t('info.details.processor.virtualization'),
                    value: info?.cpu.virtualization ? t('common.enabled') : t('common.disabled'),
                  },
                ]}
              />
              {info?.gpuHealth?.status === 'unsupported' && (
                <div className="lg:col-span-2">
                  <Alert
                    type="info"
                    title={t('info.gpuUnsupported.title')}
                    message={
                      info.gpuHealth.gpuVendor === 'intel'
                        ? t('info.gpuUnsupported.messageIntel')
                        : t('info.gpuUnsupported.message')
                    }
                    variant="bordered"
                  />
                </div>
              )}
              {info?.gpuHealth?.status === 'passthrough_failed' && (
                <div className="lg:col-span-2">
                  <GpuPassthroughAlert gpuHealth={info.gpuHealth} assistantName={t('info.aiAssistant')} />
                </div>
              )}
              {info?.graphics?.controllers && info.graphics.controllers.length > 0 && (
                <InfoCard
                  title={t('info.details.graphics.title')}
                  icon={<IconComponents className="w-6 h-6" />}
                  variant="elevated"
                  data={info.graphics.controllers.map((gpu, i) => {
                    const numbered = info.graphics.controllers.length > 1
                    const gpuLabel = (key: string) => {
                      const label = t(`info.details.graphics.${key}`)
                      return numbered ? t('info.details.graphics.numbered', { n: i + 1, label }) : label
                    }
                    return [
                      { label: gpuLabel('model'), value: gpu.model },
                      { label: gpuLabel('vendor'), value: gpu.vendor },
                      {
                        label: gpuLabel('vram'),
                        value: gpu.vram
                          ? t('info.details.graphics.vramValue', { value: formatNumber(gpu.vram) })
                          : t('common.notAvailable'),
                      },
                    ]
                  }).flat()}
                />
              )}
            </div>
          </section>
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('info.memory.heading')}
            </h2>
            <div className="bg-desert-white rounded-lg p-8 border border-desert-stone-light shadow-sm hover:shadow-lg transition-shadow">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
                <div className="text-center">
                  <div className="text-3xl font-bold text-desert-green mb-1">
                    {formatBytes(info?.mem.total || 0)}
                  </div>
                  <div className="text-sm text-desert-stone-dark uppercase tracking-wide">
                    {t('info.memory.total')}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-desert-green mb-1">
                    {formatBytes(memoryUsed)}
                  </div>
                  <div className="text-sm text-desert-stone-dark uppercase tracking-wide">
                    {t('info.memory.used')}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold text-desert-green mb-1">
                    {formatBytes(info?.mem.available || 0)}
                  </div>
                  <div className="text-sm text-desert-stone-dark uppercase tracking-wide">
                    {t('info.memory.available')}
                  </div>
                </div>
              </div>
              <div className="relative h-12 bg-desert-stone-lighter rounded-lg overflow-hidden border border-desert-stone-light">
                <div
                  className="absolute left-0 top-0 h-full bg-desert-orange transition-all duration-1000"
                  style={{ width: `${memoryUsagePercent}%` }}
                ></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-sm font-bold text-white drop-shadow-md z-10">
                    {t('info.memory.utilized', {
                      percent: formatNumber(Number(memoryUsagePercent), { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
                    })}
                  </span>
                </div>
              </div>
            </div>
          </section>
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('info.storage.heading')}
            </h2>

            <div className="bg-desert-white rounded-lg p-8 border border-desert-stone-light shadow-sm hover:shadow-lg transition-shadow">
              {storageItems.length > 0 ? (
                <HorizontalBarChart
                  items={storageItems}
                  progressiveBarColor={true}
                  statuses={[
                    {
                      label: t('info.storage.normal'),
                      min_threshold: 0,
                      color_class: 'bg-desert-olive',
                    },
                    {
                      label: t('info.storage.warning'),
                      min_threshold: 75,
                      color_class: 'bg-desert-orange',
                    },
                    {
                      label: t('info.storage.critical'),
                      min_threshold: 90,
                      color_class: 'bg-desert-red',
                    },
                  ]}
                />
              ) : (
                <div className="text-center text-desert-stone-dark py-8">
                  {t('info.storage.none')}
                </div>
              )}
            </div>
          </section>
          <section>
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('info.status.heading')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatusCard title={t('info.status.uptime')} value={uptimeDisplay} />
              <StatusCard title={t('info.status.cpuCores')} value={info?.cpu.cores || 0} />
              <StatusCard title={t('info.status.storageDevices')} value={storageItems.length} />
            </div>
          </section>
        </main>
      </div>
    </SettingsLayout>
  )
}

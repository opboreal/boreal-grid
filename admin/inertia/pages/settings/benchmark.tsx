// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { Head, Link, usePage } from '@inertiajs/react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { formatDate, formatDateTime, formatNumber } from '~/lib/i18n'
import SettingsLayout from '~/layouts/SettingsLayout'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import CircularGauge from '~/components/systeminfo/CircularGauge'
import InfoCard from '~/components/systeminfo/InfoCard'
import Alert from '~/components/Alert'
import StyledButton from '~/components/StyledButton'
import InfoTooltip from '~/components/InfoTooltip'
import BuilderTagSelector from '~/components/BuilderTagSelector'
import {
  IconRobot,
  IconChartBar,
  IconCpu,
  IconDatabase,
  IconServer,
  IconChevronDown,
  IconClock,
} from '@tabler/icons-react'
import { BenchmarkStatus } from '../../../types/benchmark'
import BenchmarkResult from '#models/benchmark_result'
import api from '~/lib/api'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import { SERVICE_NAMES } from '../../../constants/service_names'
import { useBenchmarkRun } from '~/hooks/useBenchmarkRun'
import BenchmarkRunView from '~/components/benchmark/BenchmarkRunView'
import ScoreReveal from '~/components/benchmark/ScoreReveal'
import { getScoreDisplay } from '~/lib/benchmarkScore'

export default function BenchmarkPage(props: {
  benchmark: {
    latestResult: BenchmarkResult | null
    status: BenchmarkStatus
    currentBenchmarkId: string | null
  }
}) {
  const { t } = useTranslation('benchmark')
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props
  // One decimal place in the interface language (replaces toFixed(1) for display).
  const fmt1 = (value: number) =>
    formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const typeLabel = (type: string) => t(`types.${type}`, { defaultValue: type })
  const queryClient = useQueryClient()
  const aiInstalled = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)
  const [isRunning, setIsRunning] = useState(props.benchmark.status !== 'idle')
  const [revealing, setRevealing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showAIRequiredAlert, setShowAIRequiredAlert] = useState(false)
  const [shareAnonymously, setShareAnonymously] = useState(false)
  const [currentBuilderTag, setCurrentBuilderTag] = useState<string | null>(
    props.benchmark.latestResult?.builder_tag || null
  )

  // Fetch latest result
  const { data: latestResult, refetch: refetchLatest } = useQuery({
    queryKey: ['benchmark', 'latest'],
    queryFn: async () => {
      const res = await api.getLatestBenchmarkResult()
      if (res && res.result) {
        return res.result
      }
      return null
    },
    initialData: props.benchmark.latestResult,
  })

  // Live run state: owns the progress + telemetry SSE subscriptions.
  const run = useBenchmarkRun({
    onFinished: (status, message) => {
      setIsRunning(false)
      if (status === 'completed') {
        refetchLatest()
        setRevealing(true)
      } else {
        setErrorMsg(message || t('run.failedFallback'))
      }
    },
  })

  // Fetch all benchmark results for history
  const { data: benchmarkHistory } = useQuery({
    queryKey: ['benchmark', 'history'],
    queryFn: async () => {
      const res = await api.getBenchmarkResults()
      if (res && res.results && Array.isArray(res.results)) {
        return res.results
      }
      return []
    },
  })

  // Run benchmark mutation (async: dispatched to the queue worker; live progress
  // and completion arrive over SSE via useBenchmarkRun).
  const runBenchmark = useMutation({
    mutationFn: async (type: 'full' | 'system' | 'ai') => {
      setErrorMsg(null)
      run.reset()
      setIsRunning(true)

      // Op BOREAL (2026-12-27): run in the queue worker, not inside this request.
      // NOMAD's page used sync mode, which holds one HTTP request open for the
      // whole run; when that request drops (a long run, a reload), the page says
      // it failed while the run goes on, and the next click starts a second one.
      // Progress still arrives over SSE (transmit uses Redis across processes).
      return await api.runBenchmark(type, false)
    },
    onSuccess: (data) => {
      // Dispatch only confirms the job started; the 'completed'/'error' SSE event
      // drives the rest (see useBenchmarkRun's onFinished).
      if (!data?.success) {
        setIsRunning(false)
        // Op BOREAL: show the server's reason (e.g. a benchmark is already running).
        setErrorMsg(data?.error || t('run.startFailed'))
      }
    },
    onError: (error) => {
      setIsRunning(false)
      setErrorMsg(error.message || t('run.startFailed'))
    },
  })

  // Update builder tag mutation
  const updateBuilderTag = useMutation({
    mutationFn: async ({
      benchmarkId,
      builderTag,
    }: {
      benchmarkId: string
      builderTag: string
      invalidate?: boolean
    }) => {
      const res = await api.updateBuilderTag(benchmarkId, builderTag)
      if (!res || !res.success) {
        throw new Error(res?.error || t('share.updateTagFailed'))
      }
      return res
    },
    onSuccess: (_, variables) => {
      if (variables.invalidate) {
        refetchLatest()
        queryClient.invalidateQueries({ queryKey: ['benchmark', 'history'] })
      }
    },
  })

  // Submit to repository mutation
  const [submitError, setSubmitError] = useState<string | null>(null)
  const submitResult = useMutation({
    mutationFn: async ({ benchmarkId, anonymous }: { benchmarkId: string; anonymous: boolean }) => {
      setSubmitError(null)

      // First, save the current builder tag to the benchmark (don't refetch yet)
      if (currentBuilderTag && !anonymous) {
        await updateBuilderTag.mutateAsync({
          benchmarkId,
          builderTag: currentBuilderTag,
          invalidate: false,
        })
      }

      const res = await api.submitBenchmark(benchmarkId, anonymous, 'nomad')
      if (!res || !res.success) {
        throw new Error(res?.error || t('share.submitFailed'))
      }
      return res
    },
    onSuccess: () => {
      refetchLatest()
      queryClient.invalidateQueries({ queryKey: ['benchmark', 'history'] })
    },
    onError: (error: any) => {
      // Check if this is a 409 Conflict error (already submitted)
      if (error.status === 409) {
        setSubmitError(t('share.alreadySubmitted'))
      } else {
        setSubmitError(error.message)
      }
    },
  })

  // Op BOREAL: benchmark settings (sharing switch, results page, hidden NOMAD option).
  const { data: benchmarkSettings, refetch: refetchSettings } = useQuery({
    queryKey: ['benchmark', 'settings'],
    queryFn: async () => (await api.getBenchmarkSettings()) ?? null,
  })
  const shareSwitch = useMutation({
    mutationFn: async (on: boolean) => api.setShareWithBoreal(on),
    onSuccess: () => refetchSettings(),
  })
  const [sharePreview, setSharePreview] = useState<string | null>(null)
  const [borealError, setBorealError] = useState<string | null>(null)
  const previewShare = useMutation({
    mutationFn: async ({ benchmarkId, anonymous }: { benchmarkId: string; anonymous: boolean }) =>
      api.previewBenchmarkShare(benchmarkId, anonymous),
    onSuccess: (res) => {
      if (res && res.success) setSharePreview(JSON.stringify(res.submission, null, 2))
      else if (res) setBorealError(res.error)
    },
    onError: (error: any) => setBorealError(error.message),
  })
  const shareWithBoreal = useMutation({
    mutationFn: async ({ benchmarkId, anonymous }: { benchmarkId: string; anonymous: boolean }) => {
      setBorealError(null)
      if (currentBuilderTag && !anonymous) {
        await updateBuilderTag.mutateAsync({ benchmarkId, builderTag: currentBuilderTag, invalidate: false })
      }
      const res = await api.submitBenchmark(benchmarkId, anonymous, 'boreal')
      if (!res || !res.success) throw new Error(res && !res.success ? res.error : t('share.submitFailed'))
      return res
    },
    onSuccess: () => {
      setSharePreview(null)
      refetchLatest()
      queryClient.invalidateQueries({ queryKey: ['benchmark', 'history'] })
    },
    onError: (error: any) => setBorealError(error.message),
  })

  // Op BOREAL: Full (with AI) and System results can be shared with Op BOREAL.
  const canShareBoreal =
    latestResult &&
    !latestResult.boreal_submitted_at &&
    ((latestResult.benchmark_type === 'full' &&
      latestResult.ai_tokens_per_second !== null &&
      latestResult.ai_tokens_per_second > 0) ||
      latestResult.benchmark_type === 'system')

  // Check if the latest result is a full benchmark with AI data (eligible for sharing)
  // Op BOREAL: NOMAD's leaderboard, only when the node runs with the hidden switch on.
  const canShareBenchmark =
    benchmarkSettings?.nomad_leaderboard === true &&
    latestResult &&
    latestResult.benchmark_type === 'full' &&
    latestResult.ai_tokens_per_second !== null &&
    latestResult.ai_tokens_per_second > 0 &&
    !latestResult.submitted_to_repository

  // How to present the headline score: partial (System/AI Only) runs are NOT the
  // NOMAD Score and are relabelled + flagged so users don't mistake them for it.
  const scoreInfo = latestResult ? getScoreDisplay(latestResult.benchmark_type) : null

  // Handle Full Benchmark click with pre-flight check
  const handleFullBenchmarkClick = () => {
    if (!aiInstalled) {
      setShowAIRequiredAlert(true)
      return
    }
    setShowAIRequiredAlert(false)
    runBenchmark.mutate('full')
  }

  const formatBytes = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024)
    return t('common.gb', { value: fmt1(gb) })
  }

  const getScoreColor = (score: number) => {
    if (score >= 70) return 'text-green-600'
    if (score >= 40) return 'text-yellow-600'
    return 'text-red-600'
  }

  // Calculate AI score from tokens per second (normalized to 0-100)
  // Reference: 30 tok/s = 50 score, 60 tok/s = 100 score
  const getAIScore = (tokensPerSecond: number | null): number => {
    if (!tokensPerSecond) return 0
    const score = (tokensPerSecond / 60) * 100
    return Math.min(100, Math.max(0, score))
  }

  return (
    <SettingsLayout>
      <Head title={t('page.title')} />
      <div className="xl:pl-72 w-full">
        <main className="px-6 lg:px-12 py-6 lg:py-8">
          <div className="mb-8">
            <h1 className="text-4xl font-bold text-desert-green mb-2">{t('page.title')}</h1>
            <p className="text-desert-stone-dark">
              {t('page.subtitle')}
            </p>
          </div>

          {/* Run Benchmark Section */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
              <div className="w-1 h-6 bg-desert-green" />
              {t('run.heading')}
            </h2>

            {isRunning ? (
              <BenchmarkRunView run={run} />
            ) : revealing ? (
              // Reveal slot: wait for the refetched latest result to be the one
              // from this run, then hand it to the score reveal.
              (() => {
                const ready =
                  latestResult && latestResult.benchmark_id === run.progress?.benchmark_id
                return ready ? (
                  <ScoreReveal result={latestResult} onDone={() => setRevealing(false)} />
                ) : (
                  <div className="bg-desert-white rounded-lg p-8 border border-desert-stone-light shadow-sm">
                    <div className="flex items-center justify-center gap-3 text-desert-green animate-pulse">
                      <div className="animate-spin h-6 w-6 border-2 border-desert-green border-t-transparent rounded-full" />
                      <span className="text-lg font-medium">{t('run.compiling')}</span>
                    </div>
                  </div>
                )
              })()
            ) : (
              <div className="bg-desert-white rounded-lg p-8 border border-desert-stone-light shadow-sm">
                <div className="space-y-6">
                  {errorMsg && (
                    <Alert
                      type="error"
                      title={t('run.failedTitle')}
                      message={errorMsg}
                      variant="bordered"
                      dismissible
                      onDismiss={() => setErrorMsg(null)}
                    />
                  )}
                  {showAIRequiredAlert && (
                    <Alert
                      type="warning"
                      title={t('run.aiRequiredTitle', { name: aiAssistantName })}
                      message={t('run.aiRequiredMessage', { name: aiAssistantName })}
                      variant="bordered"
                      dismissible
                      onDismiss={() => setShowAIRequiredAlert(false)}
                    >
                      <Link
                        href="/settings/apps"
                        className="text-sm text-desert-green hover:underline mt-2 inline-block font-medium"
                      >
                        {t('run.goToApps', { name: aiAssistantName })}
                      </Link>
                    </Alert>
                  )}
                  <p className="text-desert-stone-dark">
                    {t('run.intro')}
                  </p>
                  <div className="flex flex-wrap gap-4">
                    <StyledButton
                      onClick={handleFullBenchmarkClick}
                      disabled={runBenchmark.isPending}
                      icon="IconPlayerPlay"
                    >
                      {t('run.full')}
                    </StyledButton>
                    <StyledButton
                      variant="secondary"
                      onClick={() => runBenchmark.mutate('system')}
                      disabled={runBenchmark.isPending}
                      icon="IconCpu"
                    >
                      {t('run.systemOnly')}
                    </StyledButton>
                    <StyledButton
                      variant="secondary"
                      onClick={() => runBenchmark.mutate('ai')}
                      disabled={runBenchmark.isPending || !aiInstalled}
                      icon="IconWand"
                      title={
                        !aiInstalled
                          ? t('run.aiOnlyDisabled', { name: aiAssistantName })
                          : undefined
                      }
                    >
                      {t('run.aiOnly')}
                    </StyledButton>
                  </div>
                  {!aiInstalled && (
                    <p className="text-sm text-desert-stone-dark">
                      <Trans
                        t={t}
                        i18nKey="run.notInstalled"
                        values={{ name: aiAssistantName }}
                        components={{
                          note: <span className="text-amber-600" />,
                          link: (
                            <Link
                              href="/settings/apps"
                              className="text-desert-green hover:underline ml-1"
                            />
                          ),
                        }}
                      />
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Results Section */}
          {latestResult && (
            <>
              <section className="mb-12">
                <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                  <div className="w-1 h-6 bg-desert-green" />
                  {scoreInfo?.label ?? t('score.nomadScore')}
                  {scoreInfo?.isPartial && (
                    <span className="ml-1 px-2 py-0.5 rounded-full bg-desert-stone-light text-desert-stone-dark text-xs font-semibold uppercase tracking-wide">
                      {t('score.partial')}
                    </span>
                  )}
                </h2>

                <div className="bg-desert-white rounded-lg p-8 border border-desert-stone-light shadow-sm">
                  <div className="flex flex-col md:flex-row items-center gap-8">
                    <div className="shrink-0">
                      <CircularGauge
                        value={latestResult.nomad_score}
                        label={latestResult.nomad_score_v2 != null ? t('score.legacyScore') : t('score.nomadScore')}
                        size="lg"
                        variant="cpu"
                        subtext={t('score.outOf100')}
                        muted={scoreInfo?.isPartial}
                        icon={<IconChartBar className="w-8 h-8" />}
                      />
                    </div>
                    <div className="flex-1 space-y-4">
                      {latestResult.nomad_score_v2 != null ? (
                        <>
                          <div className="flex items-baseline gap-3">
                            <div className="text-5xl font-bold text-desert-green">
                              {fmt1(latestResult.nomad_score_v2)}
                            </div>
                            <div className="text-sm text-desert-stone-dark flex items-center gap-1">
                              {t('score.nomadScore')}
                              <InfoTooltip text={t('score.v2Tooltip')} />
                            </div>
                          </div>
                          <p className="text-sm text-desert-stone-dark">
                            {t('score.referenceBuild')}{' '}
                            <span className="text-desert-stone">
                              {t('score.legacyScale', { score: fmt1(latestResult.nomad_score) })}
                            </span>
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-3">
                        <div
                              className={`text-5xl font-bold ${
                            scoreInfo?.isPartial
                              ? 'text-desert-stone-dark'
                              : getScoreColor(latestResult.nomad_score)
                          }`}
                            >
                              {fmt1(latestResult.nomad_score)}
                            </div>
                        {scoreInfo?.isPartial && (
                          <span className="px-2 py-1 rounded-md bg-desert-stone-light text-desert-stone-dark text-xs font-semibold uppercase tracking-wide">
                            {t('score.partial')}
                          </span>
                        )}
                      </div>
                          <p className="text-desert-stone-dark">
                            {scoreInfo?.isPartial
                          ? scoreInfo.cta
                          : t('score.composite')}
                          </p>
                        </>
                      )}

                      {/* Op BOREAL: share with Op BOREAL's own benchmark service (opt-in) */}
                      {canShareBoreal && (
                        <div className="space-y-4 mt-6 pt-6 border-t border-desert-stone-light">
                          <h3 className="font-semibold text-desert-green">{t('boreal.heading')}</h3>
                          <p className="text-sm text-desert-stone-dark">{t('boreal.text')}</p>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={benchmarkSettings?.share_with_boreal === true}
                              onChange={(e) => shareSwitch.mutate(e.target.checked)}
                              disabled={shareSwitch.isPending || !benchmarkSettings}
                              className="w-4 h-4 rounded border-desert-stone-light text-desert-green focus:ring-desert-green"
                            />
                            <span className="text-sm text-desert-stone-dark">{t('boreal.allow')}</span>
                          </label>

                          {benchmarkSettings?.share_with_boreal === true && (
                            <>
                              <div className="space-y-2">
                                <label className="block text-sm font-medium text-desert-stone-dark">
                                  {t('share.builderTag')}
                                </label>
                                <BuilderTagSelector
                                  value={currentBuilderTag}
                                  onChange={setCurrentBuilderTag}
                                  disabled={shareAnonymously || shareWithBoreal.isPending}
                                />
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={shareAnonymously}
                                  onChange={(e) => {
                                    setShareAnonymously(e.target.checked)
                                    setSharePreview(null)
                                  }}
                                  disabled={shareWithBoreal.isPending}
                                  className="w-4 h-4 rounded border-desert-stone-light text-desert-green focus:ring-desert-green"
                                />
                                <span className="text-sm text-desert-stone-dark">{t('boreal.anonymous')}</span>
                              </label>

                              <div className="flex flex-wrap gap-3">
                                <StyledButton
                                  variant="secondary"
                                  onClick={() =>
                                    previewShare.mutate({
                                      benchmarkId: latestResult.benchmark_id,
                                      anonymous: shareAnonymously,
                                    })
                                  }
                                  disabled={previewShare.isPending}
                                  icon="IconCode"
                                >
                                  {t('boreal.preview')}
                                </StyledButton>
                                <StyledButton
                                  onClick={() =>
                                    shareWithBoreal.mutate({
                                      benchmarkId: latestResult.benchmark_id,
                                      anonymous: shareAnonymously,
                                    })
                                  }
                                  disabled={shareWithBoreal.isPending}
                                  icon="IconCloudUpload"
                                >
                                  {shareWithBoreal.isPending ? t('share.submitting') : t('boreal.button')}
                                </StyledButton>
                              </div>

                              {sharePreview && (
                                <div className="space-y-2">
                                  <p className="text-sm text-desert-stone-dark">{t('boreal.previewText')}</p>
                                  <pre className="text-xs bg-desert-stone-light text-desert-stone-dark p-3 rounded-md overflow-x-auto max-h-80">
                                    {sharePreview}
                                  </pre>
                                </div>
                              )}
                            </>
                          )}

                          {borealError && (
                            <Alert
                              type="error"
                              title={t('share.failedTitle')}
                              message={borealError}
                              variant="bordered"
                              dismissible
                              onDismiss={() => setBorealError(null)}
                            />
                          )}
                        </div>
                      )}

                      {latestResult.boreal_submitted_at && (
                        <Alert
                          type="success"
                          title={t('boreal.sharedTitle')}
                          message={t('boreal.sharedMessage')}
                          variant="bordered"
                        >
                          {benchmarkSettings?.boreal_page_url && (
                            <a
                              href={benchmarkSettings.boreal_page_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-desert-green hover:underline mt-2 inline-block"
                            >
                              {t('boreal.viewResults')}
                            </a>
                          )}
                        </Alert>
                      )}

                      {/* Share with Community - Only for full benchmarks with AI data.
                          Op BOREAL: NOMAD's leaderboard, shown only with BOREAL_NOMAD_LEADERBOARD on. */}
                      {canShareBenchmark && (
                        <div className="space-y-4 mt-6 pt-6 border-t border-desert-stone-light">
                          <h3 className="font-semibold text-desert-green">{t('share.heading')}</h3>
                          <p className="text-sm text-desert-stone-dark">
                            {t('share.text')}
                          </p>

                          {/* Builder Tag Selector */}
                          <div className="space-y-2">
                            <label className="block text-sm font-medium text-desert-stone-dark">
                              {t('share.builderTag')}
                            </label>
                            <BuilderTagSelector
                              value={currentBuilderTag}
                              onChange={setCurrentBuilderTag}
                              disabled={shareAnonymously || submitResult.isPending}
                            />
                          </div>

                          {/* Anonymous checkbox */}
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={shareAnonymously}
                              onChange={(e) => setShareAnonymously(e.target.checked)}
                              disabled={submitResult.isPending}
                              className="w-4 h-4 rounded border-desert-stone-light text-desert-green focus:ring-desert-green"
                            />
                            <span className="text-sm text-desert-stone-dark">
                              {t('share.anonymous')}
                            </span>
                          </label>

                          <StyledButton
                            onClick={() =>
                              submitResult.mutate({
                                benchmarkId: latestResult.benchmark_id,
                                anonymous: shareAnonymously,
                              })
                            }
                            disabled={submitResult.isPending}
                            icon="IconCloudUpload"
                          >
                            {submitResult.isPending ? t('share.submitting') : t('share.button')}
                          </StyledButton>
                          {submitError && (
                            <Alert
                              type="error"
                              title={t('share.failedTitle')}
                              message={submitError}
                              variant="bordered"
                              dismissible
                              onDismiss={() => setSubmitError(null)}
                            />
                          )}
                        </div>
                      )}

                      {/* Show message for partial benchmarks */}
                      {latestResult &&
                        !latestResult.boreal_submitted_at &&
                        !canShareBoreal && (
                          <Alert
                            type="info"
                            title={t('share.partialTitle')}
                            message={t('share.partialMessage', {
                              type: typeLabel(latestResult.benchmark_type),
                              name: aiAssistantName,
                            })}
                            variant="bordered"
                          />
                        )}

                      {benchmarkSettings?.nomad_leaderboard === true && latestResult.submitted_to_repository && (
                        <Alert
                          type="success"
                          title={t('share.sharedTitle')}
                          message={t('share.sharedMessage')}
                          variant="bordered"
                        >
                          <a
                            href="https://benchmark.projectnomad.us"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-desert-green hover:underline mt-2 inline-block"
                          >
                            {t('share.viewLeaderboard')}
                          </a>
                        </Alert>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section className="mb-12">
                <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                  <div className="w-1 h-6 bg-desert-green" />
                  {t('performance.heading')}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                    <CircularGauge
                      value={latestResult.cpu_score * 100}
                      label={t('performance.cpu')}
                      size="md"
                      variant="cpu"
                      icon={<IconCpu className="w-6 h-6" />}
                    />
                  </div>
                  <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                    <CircularGauge
                      value={latestResult.memory_score * 100}
                      label={t('performance.memory')}
                      size="md"
                      variant="memory"
                      icon={<IconDatabase className="w-6 h-6" />}
                    />
                  </div>
                  <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                    <CircularGauge
                      value={latestResult.disk_read_score * 100}
                      label={t('performance.diskRead')}
                      size="md"
                      variant="disk"
                      icon={<IconServer className="w-6 h-6" />}
                    />
                  </div>
                  <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                    <CircularGauge
                      value={latestResult.disk_write_score * 100}
                      label={t('performance.diskWrite')}
                      size="md"
                      variant="disk"
                      icon={<IconServer className="w-6 h-6" />}
                    />
                  </div>
                </div>
              </section>

              {/* AI Performance Section */}
              <section className="mb-12">
                <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                  <div className="w-1 h-6 bg-desert-green" />
                  {t('ai.heading')}
                </h2>

                {latestResult.ai_tokens_per_second ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                      <CircularGauge
                        value={getAIScore(latestResult.ai_tokens_per_second)}
                        label={t('ai.score')}
                        size="md"
                        variant="cpu"
                        icon={<IconRobot className="w-6 h-6" />}
                      />
                    </div>
                    <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm flex items-center justify-center">
                      <div className="flex items-center gap-4">
                        <IconRobot className="w-10 h-10 text-desert-green" />
                        <div>
                          <div className="text-3xl font-bold text-desert-green">
                            {fmt1(latestResult.ai_tokens_per_second)}
                          </div>
                          <div className="text-sm text-desert-stone-dark flex items-center gap-1">
                            {t('ai.tokensPerSecond')}
                            <InfoTooltip text={t('ai.tokensPerSecondTooltip')} />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm flex items-center justify-center">
                      <div className="flex items-center gap-4">
                        <IconRobot className="w-10 h-10 text-desert-green" />
                        <div>
                          <div className="text-3xl font-bold text-desert-green">
                            {latestResult.ai_time_to_first_token != null
                              ? t('common.ms', { value: formatNumber(Math.round(latestResult.ai_time_to_first_token)) })
                              : t('common.notAvailable')}
                          </div>
                          <div className="text-sm text-desert-stone-dark flex items-center gap-1">
                            {t('ai.timeToFirstToken')}
                            <InfoTooltip text={t('ai.timeToFirstTokenTooltip')} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-desert-white rounded-lg p-6 border border-desert-stone-light shadow-sm">
                    <div className="text-center text-desert-stone-dark">
                      <IconRobot className="w-12 h-12 mx-auto mb-3 opacity-40" />
                      <p className="font-medium">{t('ai.noData')}</p>
                      <p className="text-sm mt-1">
                        {t('ai.noDataText')}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <section className="mb-12">
                <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                  <div className="w-1 h-6 bg-desert-green" />
                  {t('hardware.heading')}
                </h2>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <InfoCard
                    title={t('hardware.processor')}
                    icon={<IconCpu className="w-6 h-6" />}
                    variant="elevated"
                    data={[
                      { label: t('hardware.model'), value: latestResult.cpu_model },
                      { label: t('hardware.cores'), value: latestResult.cpu_cores },
                      { label: t('hardware.threads'), value: latestResult.cpu_threads },
                    ]}
                  />
                  <InfoCard
                    title={t('hardware.system')}
                    icon={<IconServer className="w-6 h-6" />}
                    variant="elevated"
                    data={[
                      { label: t('hardware.ram'), value: formatBytes(latestResult.ram_bytes) },
                      {
                        label: t('hardware.diskType'),
                        value:
                          latestResult.disk_type === 'unknown'
                            ? t('common.unknown')
                            : latestResult.disk_type.toUpperCase(),
                      },
                      { label: t('hardware.gpu'), value: latestResult.gpu_model || t('common.notDetected') },
                    ]}
                  />
                </div>
              </section>

              <section>
                <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                  <div className="w-1 h-6 bg-desert-green" />
                  {t('details.heading')}
                </h2>

                <div className="bg-desert-white rounded-lg border border-desert-stone-light shadow-sm overflow-hidden">
                  {/* Summary row - always visible */}
                  <button
                    onClick={() => setShowDetails(!showDetails)}
                    className="w-full p-6 flex items-center justify-between hover:bg-desert-stone-lighter/30 transition-colors"
                  >
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-left flex-1">
                      <div>
                        <div className="text-desert-stone-dark">{t('details.id')}</div>
                        <div className="font-mono text-xs">
                          {latestResult.benchmark_id.slice(0, 8)}...
                        </div>
                      </div>
                      <div>
                        <div className="text-desert-stone-dark">{t('details.type')}</div>
                        <div className="capitalize">{typeLabel(latestResult.benchmark_type)}</div>
                      </div>
                      <div>
                        <div className="text-desert-stone-dark">{t('details.date')}</div>
                        <div>
                          {formatDate(latestResult.created_at as unknown as string)}
                        </div>
                      </div>
                      <div>
                        <div className="text-desert-stone-dark">{t('score.nomadScore')}</div>
                        <div className="font-bold text-desert-green">
                          {fmt1(latestResult.nomad_score_v2 ?? latestResult.nomad_score)}
                        </div>
                      </div>
                    </div>
                    <IconChevronDown
                      className={`w-5 h-5 text-desert-stone-dark transition-transform ${showDetails ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {/* Expanded details */}
                  {showDetails && (
                    <div className="border-t border-desert-stone-light p-6 bg-desert-stone-lighter/20">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Raw Scores */}
                        <div>
                          <h4 className="font-semibold text-desert-green mb-3">{t('details.rawScores')}</h4>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.cpuScore')}</span>
                              <span className="font-mono">
                                {t('common.percent', { value: fmt1(latestResult.cpu_score * 100) })}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.memoryScore')}</span>
                              <span className="font-mono">
                                {t('common.percent', { value: fmt1(latestResult.memory_score * 100) })}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.diskReadScore')}</span>
                              <span className="font-mono">
                                {t('common.percent', { value: fmt1(latestResult.disk_read_score * 100) })}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.diskWriteScore')}</span>
                              <span className="font-mono">
                                {t('common.percent', { value: fmt1(latestResult.disk_write_score * 100) })}
                              </span>
                            </div>
                            {latestResult.ai_tokens_per_second && (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-desert-stone-dark">{t('details.aiTokensPerSec')}</span>
                                  <span className="font-mono">
                                    {fmt1(latestResult.ai_tokens_per_second)}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-desert-stone-dark">
                                    {t('details.aiTimeToFirstToken')}
                                  </span>
                                  <span className="font-mono">
                                    {latestResult.ai_time_to_first_token != null
                                      ? t('common.ms', { value: formatNumber(Math.round(latestResult.ai_time_to_first_token)) })
                                      : t('common.notAvailable')}
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Benchmark Info */}
                        <div>
                          <h4 className="font-semibold text-desert-green mb-3">{t('details.info')}</h4>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.fullId')}</span>
                              <span className="font-mono text-xs">{latestResult.benchmark_id}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.benchmarkType')}</span>
                              <span className="capitalize">{typeLabel(latestResult.benchmark_type)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.runDate')}</span>
                              <span>
                                {formatDateTime(latestResult.created_at as unknown as string)}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">{t('details.builderTag')}</span>
                              <span className="font-mono">
                                {latestResult.builder_tag || t('common.notSet')}
                              </span>
                            </div>
                            {latestResult.ai_model_used && (
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.aiModel')}</span>
                                <span>{latestResult.ai_model_used}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-desert-stone-dark">
                                {t('details.submitted')}
                              </span>
                              <span>{latestResult.submitted_to_repository ? t('common.yes') : t('common.no')}</span>
                            </div>
                            {latestResult.repository_id && (
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.repositoryId')}</span>
                                <span className="font-mono text-xs">
                                  {latestResult.repository_id}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* v2 raw measurements + run environment */}
                      {latestResult.cpu_events_multi != null && (
                        <div className="mt-6 pt-6 border-t border-desert-stone-light grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <h4 className="font-semibold text-desert-green mb-3">
                              {t('details.measured')}
                            </h4>
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.cpuSingle')}</span>
                                <span className="font-mono">
                                  {latestResult.cpu_events_single != null &&
                                    t('details.eventsPerSec', { value: fmt1(latestResult.cpu_events_single) })}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">
                                  {t('details.cpuMulti', { threads: latestResult.cpu_benchmark_threads })}
                                </span>
                                <span className="font-mono">
                                  {latestResult.cpu_events_multi != null &&
                                    t('details.eventsPerSec', { value: fmt1(latestResult.cpu_events_multi) })}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">
                                  {t('details.memoryThreads', { threads: latestResult.memory_threads })}
                                </span>
                                <span className="font-mono">
                                  {latestResult.memory_ops_per_sec != null &&
                                    t('details.opsPerSec', { value: formatNumber(latestResult.memory_ops_per_sec) })}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">
                                  {t('details.diskReadDirect')}
                                </span>
                                <span className="font-mono">
                                  {latestResult.disk_read_mb_per_sec != null &&
                                    t('details.mbPerSec', { value: fmt1(latestResult.disk_read_mb_per_sec) })}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">
                                  {t('details.diskWriteDirect')}
                                </span>
                                <span className="font-mono">
                                  {latestResult.disk_write_mb_per_sec != null &&
                                    t('details.mbPerSec', { value: fmt1(latestResult.disk_write_mb_per_sec) })}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div>
                            <h4 className="font-semibold text-desert-green mb-3">{t('details.environment')}</h4>
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.runEnvironment')}</span>
                                <span className="font-mono">
                                  {latestResult.run_environment || t('common.unknown')}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.storageBackend')}</span>
                                <span className="font-mono">
                                  {latestResult.storage_path_type || t('common.unknown')}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-desert-stone-dark">{t('details.gpuCompute')}</span>
                                <span className="font-mono">
                                  {latestResult.gpu_compute_detected == null
                                    ? t('common.unknown')
                                    : latestResult.gpu_compute_detected
                                      ? t('common.detected')
                                      : t('common.notDetected')}
                                </span>
                              </div>
                              {latestResult.sysbench_digest && (
                                <div className="flex justify-between">
                                  <span className="text-desert-stone-dark">sysbench</span>
                                  <span className="font-mono text-xs">
                                    {latestResult.sysbench_digest.replace('sha256:', '').slice(0, 12)}
                                  </span>
                                </div>
                              )}
                              {latestResult.ollama_version && (
                                <div className="flex justify-between">
                                  <span className="text-desert-stone-dark">Ollama</span>
                                  <span className="font-mono text-xs">
                                    {latestResult.ollama_version}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Benchmark History */}
              {benchmarkHistory && benchmarkHistory.length > 1 && (
                <section className="mb-12">
                  <h2 className="text-2xl font-bold text-desert-green mb-6 flex items-center gap-2">
                    <div className="w-1 h-6 bg-desert-green" />
                    {t('history.heading')}
                  </h2>

                  <div className="bg-desert-white rounded-lg border border-desert-stone-light shadow-sm overflow-hidden">
                    <button
                      onClick={() => setShowHistory(!showHistory)}
                      className="w-full p-4 flex items-center justify-between hover:bg-desert-stone-lighter/30 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <IconClock className="w-5 h-5 text-desert-stone-dark" />
                        <span className="font-medium text-desert-green">
                          {t('history.recorded', { count: benchmarkHistory.length })}
                        </span>
                      </div>
                      <IconChevronDown
                        className={`w-5 h-5 text-desert-stone-dark transition-transform ${showHistory ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {showHistory && (
                      <div className="border-t border-desert-stone-light">
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead className="bg-desert-stone-lighter/50">
                              <tr>
                                <th className="text-left p-3 font-medium text-desert-stone-dark">
                                  {t('history.date')}
                                </th>
                                <th className="text-left p-3 font-medium text-desert-stone-dark">
                                  {t('history.type')}
                                </th>
                                <th className="text-left p-3 font-medium text-desert-stone-dark">
                                  {t('history.score')}
                                </th>
                                <th className="text-left p-3 font-medium text-desert-stone-dark">
                                  {t('history.builderTag')}
                                </th>
                                <th className="text-left p-3 font-medium text-desert-stone-dark">
                                  {t('history.shared')}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-desert-stone-lighter">
                              {benchmarkHistory.map((result) => (
                                <tr
                                  key={result.benchmark_id}
                                  className={`hover:bg-desert-stone-lighter/30 ${
                                    result.benchmark_id === latestResult?.benchmark_id
                                      ? 'bg-desert-green/5'
                                      : ''
                                  }`}
                                >
                                  <td className="p-3">
                                    {formatDate(result.created_at as unknown as string)}
                                  </td>
                                  <td className="p-3 capitalize">{typeLabel(result.benchmark_type)}</td>
                                  {/*
                                    Show the v2 score when the run has one.

                                    This column rendered nomad_score for every
                                    row, so a v2 run showed its legacy score
                                    while the Benchmark Details card directly
                                    above showed the v2 one. The same run read
                                    as 65.0 here and 1036.1 there.

                                    Rows predating v2 have no v2 score and can
                                    only show the legacy number, so the two
                                    scales end up in one column. They differ by
                                    more than 10x, and without the scale on
                                    screen a v2 run next to older runs reads as
                                    a collapse rather than a rescale. The "/ 100"
                                    suffix names the legacy scale in place,
                                    matching the wording the details card
                                    already uses.
                                  */}
                                  <td className="p-3">
                                    <span className="font-bold text-desert-green">
                                      {fmt1(result.nomad_score_v2 ?? result.nomad_score)}
                                    </span>
                                    {result.nomad_score_v2 == null && (
                                      <span className="ml-1 text-xs text-desert-stone-dark">
                                        / 100
                                      </span>
                                    )}
                                  </td>
                                  <td className="p-3 font-mono text-xs">
                                    {result.builder_tag || '—'}
                                  </td>
                                  <td className="p-3">
                                    {result.submitted_to_repository ? (
                                      <span className="text-green-600">✓</span>
                                    ) : (
                                      <span className="text-desert-stone-dark">—</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}

          {!latestResult && !isRunning && (
            <Alert
              type="info"
              title={t('empty.title')}
              message={t('empty.message')}
              variant="bordered"
            />
          )}
        </main>
      </div>
    </SettingsLayout>
  )
}

// Modified by Op BOREAL (ADR 0006): strings moved to language files; (2026-12-27) refuse a second benchmark while one runs or waits
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { BenchmarkService } from '#services/benchmark_service'
import { runBenchmarkValidator, submitBenchmarkValidator, previewBenchmarkShareValidator } from '#validators/benchmark'
import { BorealShareError } from '../boreal/benchmark_share.js'
import { BOREAL_BENCHMARK_PAGE_URL, BOREAL_NOMAD_LEADERBOARD } from '../boreal/config.js'
import { RunBenchmarkJob } from '#jobs/run_benchmark_job'
import type { BenchmarkType } from '../../types/benchmark.js'
import { randomUUID } from 'node:crypto'
import logger from '@adonisjs/core/services/logger'
import { tr } from '../boreal/i18n.js'

@inject()
export default class BenchmarkController {
  constructor(private benchmarkService: BenchmarkService) {}

  /**
   * Start a benchmark run (async via job queue, or sync if specified)
   */
  async run(ctx: HttpContext) {
    const { request, response } = ctx
    const payload = await request.validateUsing(runBenchmarkValidator)
    const benchmarkType: BenchmarkType = payload.benchmark_type || 'full'
    const runSync = request.input('sync') === 'true' || request.input('sync') === true

    // Check if a benchmark is already running
    const status = this.benchmarkService.getStatus()
    // Op BOREAL: also busy when a run is going in the queue worker, or waiting there.
    if (status.status !== 'idle' || (await RunBenchmarkJob.isBusy())) {
      return response.status(409).send({
        success: false,
        error: await tr(ctx, 'server:benchmark.alreadyRunning'),
        current_benchmark_id: status.benchmarkId,
      })
    }

    // Run synchronously if requested (useful for local dev without Redis)
    if (runSync) {
      try {
        let result
        switch (benchmarkType) {
          case 'full':
            result = await this.benchmarkService.runFullBenchmark()
            break
          case 'system':
            result = await this.benchmarkService.runSystemBenchmarks()
            break
          case 'ai':
            result = await this.benchmarkService.runAIBenchmark()
            break
          default:
            result = await this.benchmarkService.runFullBenchmark()
        }
        return response.send({
          success: true,
          benchmark_id: result.benchmark_id,
          nomad_score: result.nomad_score,
          result,
        })
      } catch (error) {
        logger.error({ err: error }, '[BenchmarkController] Benchmark run failed')
        return response.status(500).send({
          success: false,
          error: await tr(ctx, 'server:benchmark.runFailed'),
        })
      }
    }

    // Generate benchmark ID and dispatch job (async)
    const benchmarkId = randomUUID()
    const { job, created } = await RunBenchmarkJob.dispatch({
      benchmark_id: benchmarkId,
      benchmark_type: benchmarkType,
      include_ai: benchmarkType === 'full' || benchmarkType === 'ai',
    })

    return response.status(201).send({
      success: true,
      job_id: job?.id || benchmarkId,
      benchmark_id: benchmarkId,
      message: created
        ? await tr(ctx, `server:benchmark.started.${benchmarkType}`)
        : await tr(ctx, 'server:benchmark.jobExists'),
    })
  }

  /**
   * Run a system-only benchmark (CPU, memory, disk)
   */
  async runSystem(ctx: HttpContext) {
    const { response } = ctx
    const status = this.benchmarkService.getStatus()
    // Op BOREAL: also busy when a run is going in the queue worker, or waiting there.
    if (status.status !== 'idle' || (await RunBenchmarkJob.isBusy())) {
      return response.status(409).send({
        success: false,
        error: await tr(ctx, 'server:benchmark.alreadyRunning'),
      })
    }

    const benchmarkId = randomUUID()
    await RunBenchmarkJob.dispatch({
      benchmark_id: benchmarkId,
      benchmark_type: 'system',
      include_ai: false,
    })

    return response.status(201).send({
      success: true,
      benchmark_id: benchmarkId,
      message: await tr(ctx, 'server:benchmark.started.system'),
    })
  }

  /**
   * Run an AI-only benchmark
   */
  async runAI(ctx: HttpContext) {
    const { response } = ctx
    const status = this.benchmarkService.getStatus()
    // Op BOREAL: also busy when a run is going in the queue worker, or waiting there.
    if (status.status !== 'idle' || (await RunBenchmarkJob.isBusy())) {
      return response.status(409).send({
        success: false,
        error: await tr(ctx, 'server:benchmark.alreadyRunning'),
      })
    }

    const benchmarkId = randomUUID()
    await RunBenchmarkJob.dispatch({
      benchmark_id: benchmarkId,
      benchmark_type: 'ai',
      include_ai: true,
    })

    return response.status(201).send({
      success: true,
      benchmark_id: benchmarkId,
      message: await tr(ctx, 'server:benchmark.started.ai'),
    })
  }

  /**
   * Get all benchmark results
   */
  async results({}: HttpContext) {
    const results = await this.benchmarkService.getAllResults()
    return {
      results,
      total: results.length,
    }
  }

  /**
   * Get the latest benchmark result
   */
  async latest({}: HttpContext) {
    const result = await this.benchmarkService.getLatestResult()
    if (!result) {
      return { result: null }
    }
    return { result }
  }

  /**
   * Get a specific benchmark result by ID
   */
  async show(ctx: HttpContext) {
    const { params, response } = ctx
    const result = await this.benchmarkService.getResultById(params.id)
    if (!result) {
      return response.status(404).send({
        error: await tr(ctx, 'server:benchmark.notFound'),
      })
    }
    return { result }
  }

  /**
   * Submit benchmark results to central repository
   */
  async submit(ctx: HttpContext) {
    const { request, response } = ctx
    const payload = await request.validateUsing(submitBenchmarkValidator)
    const anonymous = request.input('anonymous') === true || request.input('anonymous') === 'true'

    // Op BOREAL: results go to Op BOREAL's service unless the hidden NOMAD
    // leaderboard switch is on and the request asks for it.
    if ((payload.target ?? 'boreal') === 'boreal') {
      const benchmarkId = payload.benchmark_id ?? (await this.benchmarkService.getLatestResult())?.benchmark_id
      if (!benchmarkId) {
        return response.status(404).send({ success: false, error: await tr(ctx, 'server:benchmark.submit.noResult') })
      }
      try {
        const res = await this.benchmarkService.submitToBoreal(benchmarkId, anonymous)
        return response.send({ success: true, target: 'boreal', id: res.id, score: res.score, rank: res.rank, total: res.total })
      } catch (error) {
        if (error instanceof BorealShareError) {
          logger.warn(`[BenchmarkController] Op BOREAL benchmark not shared: ${error.message}`)
          const message =
            error.i18nKey === 'benchmark.boreal.rejected'
              ? await tr(ctx, 'server:benchmark.boreal.rejected', { detail: error.message })
              : await tr(ctx, `server:${error.i18nKey}`)
          return response.status(error.statusCode).send({ success: false, error: message })
        }
        logger.error({ err: error }, '[BenchmarkController] Op BOREAL benchmark share failed')
        return response.status(500).send({ success: false, error: await tr(ctx, 'server:benchmark.submitFailed') })
      }
    }

    try {
      const submitResult = await this.benchmarkService.submitToRepository(payload.benchmark_id, anonymous)
      return response.send({
        success: true,
        repository_id: submitResult.repository_id,
        percentile: submitResult.percentile,
      })
    } catch (error) {
      // Pass through the status code from the service if available, otherwise default to 400
      const statusCode = (error as any).statusCode || 400
      logger.error({ err: error }, '[BenchmarkController] Benchmark submit failed')

      // Surface a clear, actionable reason to the UI instead of a generic failure.
      // The rate limiter (429) is the most common cause, so name it explicitly;
      // otherwise pass through the underlying detail (repository error or a service
      // validation message) and fall back to a safe generic only when we have none.
      let errorMessage: string
      if (statusCode === 429) {
        errorMessage = await tr(ctx, 'server:benchmark.submitRateLimited')
      } else {
        errorMessage = (error as any).i18nKey
          ? await tr(ctx, `server:${(error as any).i18nKey}`, (error as any).i18nParams)
          : (error as any).detail || (error as any).message || (await tr(ctx, 'server:benchmark.submitFailed'))
      }

      return response.status(statusCode).send({
        success: false,
        error: errorMessage,
      })
    }
  }

  /**
   * Update builder tag for a benchmark result
   */
  async updateBuilderTag(ctx: HttpContext) {
    const { request, response } = ctx
    const benchmarkId = request.input('benchmark_id')
    const builderTag = request.input('builder_tag')

    if (!benchmarkId) {
      return response.status(400).send({
        success: false,
        error: 'benchmark_id is required',
      })
    }

    const result = await this.benchmarkService.getResultById(benchmarkId)
    if (!result) {
      return response.status(404).send({
        success: false,
        error: await tr(ctx, 'server:benchmark.notFound'),
      })
    }

    // Validate builder tag format if provided
    if (builderTag) {
      const tagPattern = /^[A-Za-z]+-[A-Za-z]+-\d{4}$/
      if (!tagPattern.test(builderTag)) {
        return response.status(400).send({
          success: false,
          error: await tr(ctx, 'server:benchmark.invalidBuilderTag'),
        })
      }
    }

    result.builder_tag = builderTag || null
    await result.save()

    return response.send({
      success: true,
      builder_tag: result.builder_tag,
    })
  }

  /**
   * Get comparison stats from central repository
   */
  async comparison({}: HttpContext) {
    const stats = await this.benchmarkService.getComparisonStats()
    return { stats }
  }

  /**
   * Get current benchmark status
   */
  async status({}: HttpContext) {
    return this.benchmarkService.getStatus()
  }

  /**
   * Whether to show the dashboard "re-run under Score v2" banner
   */
  async rerunBanner({}: HttpContext) {
    return { show: await this.benchmarkService.shouldShowRerunBanner() }
  }

  /**
   * Get benchmark settings
   */
  async settings({}: HttpContext) {
    const { default: BenchmarkSetting } = await import('#models/benchmark_setting')
    return {
      ...(await BenchmarkSetting.getAllSettings()),
      // Op BOREAL: where shared results are listed, and whether the hidden
      // NOMAD leaderboard option is switched on for this node.
      boreal_page_url: BOREAL_BENCHMARK_PAGE_URL,
      nomad_leaderboard: BOREAL_NOMAD_LEADERBOARD,
    }
  }

  /**
   * Op BOREAL: what sharing one result would send. Nothing leaves the node.
   */
  async sharePreview(ctx: HttpContext) {
    const { request, response } = ctx
    const payload = await request.validateUsing(previewBenchmarkShareValidator)
    try {
      const submission = await this.benchmarkService.previewBorealSubmission(payload.benchmark_id, payload.anonymous ?? false)
      return response.send({ success: true, submission })
    } catch (error) {
      if (error instanceof BorealShareError) {
        return response.status(error.statusCode).send({ success: false, error: await tr(ctx, `server:${error.i18nKey}`) })
      }
      throw error
    }
  }

  /**
   * Update benchmark settings
   */
  async updateSettings({ request, response }: HttpContext) {
    const { default: BenchmarkSetting } = await import('#models/benchmark_setting')
    const body = request.body()

    // Op BOREAL: the owner's switch for sharing results with Op BOREAL.
    if (body.share_with_boreal !== undefined) {
      await BenchmarkSetting.setValue('share_with_boreal', body.share_with_boreal === true ? 'true' : 'false')
    }

    if (body.allow_anonymous_submission !== undefined) {
      await BenchmarkSetting.setValue(
        'allow_anonymous_submission',
        body.allow_anonymous_submission ? 'true' : 'false'
      )
    }

    return response.send({
      success: true,
      settings: await BenchmarkSetting.getAllSettings(),
    })
  }
}

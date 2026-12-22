// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { CreatorPackService } from '#services/creator_pack_service'
import { DownloadService } from '#services/download_service'
import { QueueService } from '#services/queue_service'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'
import { tr } from '../boreal/i18n.js'

export default class CreatorPacksController {
  private creatorPackService = new CreatorPackService()

  /**
   * Catalog with per-pack status, plus live progress for any in-flight pack
   * downloads (ZIM download jobs — filtered client-side by collection_ref once
   * the UI needs it; for now the raw zim job list is enough for progress).
   */
  async index(ctx: HttpContext) {
    const { response } = ctx
    try {
      const configured = this.creatorPackService.isConfigured()
      const packs = await this.creatorPackService.listPacksWithStatus()
      const downloadService = new DownloadService(QueueService.getInstance())
      const downloads = await downloadService.listDownloadJobs('zim')
      return { configured, packs, downloads }
    } catch (error: any) {
      logger.error('[CreatorPacksController] Failed to list creator packs:', error?.message || error)
      return response.status(500).send({ message: await tr(ctx, 'server:creatorPacks.loadFailed') })
    }
  }

  async install(ctx: HttpContext) {
    const { params, response } = ctx
    const packId = params.id as string
    const result = await this.creatorPackService.installPack(packId)

    switch (result.code) {
      case 'dispatched':
        return response.status(202).send({
          message: await tr(ctx, 'server:creatorPacks.downloadStarted'),
          filename: result.filename,
        })
      case 'already_installed':
        return { message: await tr(ctx, 'server:creatorPacks.alreadyInstalled') }
      case 'already_downloading':
        return { message: await tr(ctx, 'server:creatorPacks.alreadyDownloading') }
      case 'not_found':
        return response.status(404).send({ message: await tr(ctx, 'server:creatorPacks.notFound', { packId }) })
      case 'not_configured':
        return response.status(503).send({
          message: await tr(ctx, 'server:creatorPacks.notConfigured'),
        })
    }
  }

  async uninstall(ctx: HttpContext) {
    const { params, response } = ctx
    const packId = params.id as string
    const result = await this.creatorPackService.uninstallPack(packId)

    switch (result.code) {
      case 'uninstalled':
        return { message: await tr(ctx, 'server:creatorPacks.uninstalled'), filename: result.filename }
      case 'not_installed':
        return response.status(404).send({ message: await tr(ctx, 'server:creatorPacks.notInstalled', { packId }) })
    }
  }
}

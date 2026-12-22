// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { RagService } from '#services/rag_service'
import { EmbedFileJob } from '#jobs/embed_file_job'
import KbRatioRegistry from '#models/kb_ratio_registry'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import { randomBytes } from 'node:crypto'
import { sanitizeFilename } from '../utils/fs.js'
import { basename } from 'node:path'
import { deleteFileSchema, embedFileSchema, estimateBatchSchema, fileSourceSchema, getJobStatusSchema } from '#validators/rag'
import logger from '@adonisjs/core/services/logger'
import { tr } from '../boreal/i18n.js'
import { sanitizeCollectionName } from '../../constants/kb_collections.js'

@inject()
export default class RagController {
  constructor(private ragService: RagService) { }

  public async upload(ctx: HttpContext) {
    const { request, response } = ctx
    const uploadedFile = request.file('file')
    if (!uploadedFile) {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.noFile') })
    }

    const collection = sanitizeCollectionName(request.input('collection', null))

    const randomSuffix = randomBytes(6).toString('hex')
    const sanitizedName = sanitizeFilename(uploadedFile.clientName)

    const fileName = `${sanitizedName}-${randomSuffix}.${uploadedFile.extname || 'txt'}`
    const fullPath = app.makePath(RagService.UPLOADS_STORAGE_PATH, fileName)

    await uploadedFile.move(app.makePath(RagService.UPLOADS_STORAGE_PATH), {
      name: fileName,
    })

    // Dispatch background job for embedding
    const result = await EmbedFileJob.dispatch({
      filePath: fullPath,
      fileName,
      ...(collection ? { collection } : {}),
    })

    return response.status(202).json({
      message: result.message,
      jobId: result.jobId,
      fileName,
      filePath: `/${RagService.UPLOADS_STORAGE_PATH}/${fileName}`,
      alreadyProcessing: !result.created,
      ...(collection ? { collection } : {}),
    })
  }
  public async getActiveJobs({ response }: HttpContext) {
    const jobs = await EmbedFileJob.listActiveJobs()
    return response.status(200).json(jobs)
  }

  public async getJobStatus(ctx: HttpContext) {
    const { request, response } = ctx
    const reqData = await request.validateUsing(getJobStatusSchema)

    const fullPath = app.makePath(RagService.UPLOADS_STORAGE_PATH, reqData.filePath)
    const status = await EmbedFileJob.getStatus(fullPath)

    if (!status.exists) {
      return response.status(404).json({ error: await tr(ctx, 'server:rag.jobNotFound') })
    }

    return response.status(200).json(status)
  }

  public async getStoredFiles({ response }: HttpContext) {
    const files = await this.ragService.getStoredFiles()
    return response.status(200).json({ files })
  }

  public async getKnowledgeCollections({ response }: HttpContext) {
    const collections = await this.ragService.getKnowledgeCollections()
    return response.status(200).json({ collections })
  }

  public async updateFileCollection(ctx: HttpContext) {
    const { request, response } = ctx
    const source: string | null = request.input('source', null)
    // sanitizeCollectionName trims/lowercases/caps length, and returns null
    // for empty input — which doubles as "clear back to Uncategorized".
    const collection = sanitizeCollectionName(request.input('collection', null))

    if (!source) {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.source') })
    }

    const result = await this.ragService.updateFileCollection(source, collection)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response.status(200).json({ message: result.message })
  }

  public async setFileActive(ctx: HttpContext) {
    const { request, response } = ctx
    const source: string | null = request.input('source', null)
    const active: boolean | null = request.input('active', null)

    if (!source || typeof active !== 'boolean') {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.sourceActive') })
    }

    const result = await this.ragService.setFileActive(source, active)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response.status(200).json({ message: result.message })
  }

  /** Bulk active/inactive toggle for every file tagged with a KB collection
   * (the personal-upload `collection` field) -- distinct from the unrelated
   * curated ZIM-pack "collections" feature. `collection: null` targets the
   * "Uncategorized" bucket. */
  public async setKnowledgeCollectionActive(ctx: HttpContext) {
    const { request, response } = ctx
    const rawCollection = request.input('collection', undefined)
    const active: boolean | null = request.input('active', null)

    // Validate before sanitising. Form-encoded input can yield an array
    // (`collection[]=a&collection[]=b`), and sanitizeCollectionName would then
    // throw on `.trim()` and surface as an uncaught 500.
    //
    // Requiring `active` to be a real boolean is also load-bearing beyond input
    // hygiene: a cross-site HTML form can only send the string "true", so this
    // check is what keeps a bulk Qdrant write across every point in the index
    // out of reach of a form POST from another origin. Do not "helpfully"
    // coerce it.
    if (rawCollection === undefined || typeof active !== 'boolean') {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.collectionActive') })
    }

    if (rawCollection !== null && typeof rawCollection !== 'string') {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.collectionType') })
    }

    const collection = rawCollection === null ? null : sanitizeCollectionName(rawCollection)

    const result = await this.ragService.setKnowledgeCollectionActive(collection, active)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response
      .status(200)
      .json({ message: result.message, affectedCount: result.affectedCount })
  }

  public async renameKnowledgeCollection(ctx: HttpContext) {
    const { request, response } = ctx
    const oldName = sanitizeCollectionName(request.input('oldName', null))
    const newName = sanitizeCollectionName(request.input('newName', null))

    if (!oldName || !newName) {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.names') })
    }

    const result = await this.ragService.renameKnowledgeCollection(oldName, newName)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response.status(200).json({ message: result.message })
  }

  public async deleteKnowledgeCollection(ctx: HttpContext) {
    const { request, response } = ctx
    const name = sanitizeCollectionName(request.input('name', null))

    if (!name) {
      return response.status(400).json({ error: await tr(ctx, 'server:rag.required.name') })
    }

    const result = await this.ragService.deleteKnowledgeCollection(name)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response.status(200).json({ message: result.message })
  }

  public async getFileWarnings({ response }: HttpContext) {
    const result = await this.ragService.computeFileWarnings()
    return response.status(200).json(result)
  }

  public async deleteFile({ request, response }: HttpContext) {
    const { source } = await request.validateUsing(deleteFileSchema)
    const result = await this.ragService.deleteFileBySource(source)
    if (!result.success) {
      return response.status(500).json({ error: result.message })
    }
    return response.status(200).json({ message: result.message })
  }

  public async embedFile({ request, response }: HttpContext) {
    const { source, force } = await request.validateUsing(embedFileSchema)
    const result = await this.ragService.embedSingleFile(source, force ?? false)
    if (!result.success) {
      const status = {
        not_found: 404,
        inflight: 409,
        delete_failed: 500,
        dispatch_failed: 500,
      }[result.code]
      return response.status(status).json({ error: result.message, code: result.code })
    }
    return response.status(202).json({ message: result.message })
  }

  public async getFailedJobs({ response }: HttpContext) {
    const jobs = await EmbedFileJob.listFailedJobs()
    return response.status(200).json(jobs)
  }

  public async cleanupFailedJobs(ctx: HttpContext) {
    const { response } = ctx
    const result = await EmbedFileJob.cleanupFailedJobs()
    return response.status(200).json({
      message: [
        await tr(ctx, 'server:rag.failedJobsCleaned', { count: result.cleaned }),
        result.filesDeleted > 0 ? await tr(ctx, 'server:rag.filesDeleted', { count: result.filesDeleted }) : '',
      ].filter(Boolean).join(' '),
      ...result,
    })
  }

  public async cancelAllJobs(ctx: HttpContext) {
    const { response } = ctx
    const result = await EmbedFileJob.cancelAllJobs()
    return response.status(200).json({
      message: [
        await tr(ctx, 'server:rag.jobsCancelled', { count: result.cancelled }),
        result.filesDeleted > 0 ? await tr(ctx, 'server:rag.filesDeleted', { count: result.filesDeleted }) : '',
      ].filter(Boolean).join(' '),
      ...result,
    })
  }

  public async policyPromptState({ response }: HttpContext) {
    const result = await this.ragService.getPolicyPromptState()
    return response.status(200).json(result)
  }

  public async scanAndSync(ctx: HttpContext) {
    const { response } = ctx
    try {
      const syncResult = await this.ragService.scanAndSyncStorage()
      return response.status(200).json(syncResult)
    } catch (error) {
      logger.error({ err: error }, '[RagController] Error scanning and syncing storage')
      return response.status(500).json({ error: await tr(ctx, 'server:rag.scanFailed') })
    }
  }

  public async reembedAll(ctx: HttpContext) {
    const { response } = ctx
    try {
      const result = await this.ragService.reembedAll()
      return response.status(200).json(result)
    } catch (error) {
      logger.error({ err: error }, '[RagController] Error during re-embed all')
      return response.status(500).json({ error: await tr(ctx, 'server:rag.reembedFailed') })
    }
  }

  public async resetAndRebuild(ctx: HttpContext) {
    const { response } = ctx
    try {
      const result = await this.ragService.resetAndRebuild()
      return response.status(200).json(result)
    } catch (error) {
      logger.error({ err: error }, '[RagController] Error during reset and rebuild')
      return response.status(500).json({ error: await tr(ctx, 'server:rag.rebuildFailed') })
    }
  }

  public async health({ response }: HttpContext) {
    const result = await this.ragService.checkQdrantHealth()
    return response.status(200).json(result)
  }

  public async estimateBatch({ request, response }: HttpContext) {
    const { files } = await request.validateUsing(estimateBatchSchema)
    // The registry matches on basename prefixes; if a caller passes a full path
    // (e.g. /app/storage/zim/wikipedia_en_simple_…), strip directories first so
    // patterns like `wikipedia_en_simple_` still match.
    const normalized = files.map((f) => ({
      filename: basename(f.filename),
      sizeBytes: f.sizeBytes,
    }))
    const result = await KbRatioRegistry.estimateBatch(normalized)
    return response.status(200).json(result)
  }

  public async getFileContent(ctx: HttpContext) {
    const { request, response } = ctx
    const { source } = await request.validateUsing(fileSourceSchema)
    const result = await this.ragService.readFileContent(source)
    if (!result) {
      return response.status(404).json({ error: await tr(ctx, 'server:rag.fileNotViewable') })
    }
    return response.status(200).json(result)
  }

  public async downloadFile(ctx: HttpContext) {
    const { request, response } = ctx
    const { source } = await request.validateUsing(fileSourceSchema)
    const filePath = await this.ragService.resolveDownloadPath(source)
    if (!filePath) {
      return response.status(404).json({ error: await tr(ctx, 'server:rag.fileNotFound') })
    }
    const fileName = filePath.split(/[/\\]/).at(-1) ?? 'download'
    return response.attachment(filePath, fileName)
  }
}

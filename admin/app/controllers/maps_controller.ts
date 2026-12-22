// Modified by Op BOREAL (ADR 0006): strings moved to language files
import {
  MapService,
  MapPreflightAbortedError,
  MapPreflightTimeoutError,
} from '#services/map_service'
import MapMarker from '#models/map_marker'
import {
  assertNotPrivateUrl,
  downloadCollectionValidator,
  filenameParamValidator,
  mapExtractPreflightValidator,
  mapExtractValidator,
  remoteDownloadValidator,
  remoteDownloadValidatorOptional,
} from '#validators/common'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { resolveLocale, tr } from '../boreal/i18n.js'
import { localizeCollections, refreshAllOverlays } from '../boreal/catalog_i18n.js'

@inject()
export default class MapsController {
  constructor(private mapService: MapService) {}

  async index({ inertia }: HttpContext) {
    const baseAssetsCheck = await this.mapService.ensureBaseAssets()
    const [regionFiles, worldBasemapExists] = await Promise.all([
      this.mapService.listRegions(),
      this.mapService.checkWorldBasemapExists(),
    ])
    return inertia.render('maps', {
      maps: {
        baseAssetsExist: baseAssetsCheck,
        worldBasemapExists,
        regionFiles: regionFiles.files,
      },
    })
  }

  async downloadBaseAssets({ request }: HttpContext) {
    const payload = await request.validateUsing(remoteDownloadValidatorOptional)
    if (payload.url) assertNotPrivateUrl(payload.url)
    await this.mapService.downloadBaseAssets(payload.url)
    return { success: true }
  }

  async setupWorldBasemap(ctx: HttpContext) {
    const { response } = ctx
    try {
      const ready = await this.mapService.provisionWorldBasemap()
      if (!ready) {
        return response.status(500).send({
          message: await tr(ctx, 'server:maps.basemapDownloadFailed'),
        })
      }
      return { success: true }
    } catch {
      return response.status(500).send({
        message: await tr(ctx, 'server:maps.basemapDownloadFailed'),
      })
    }
  }

  async downloadRemote(ctx: HttpContext) {
    const { request } = ctx
    const payload = await request.validateUsing(remoteDownloadValidator)
    assertNotPrivateUrl(payload.url)
    const filename = await this.mapService.downloadRemote(payload.url)
    return {
      message: await tr(ctx, 'server:downloads.started'),
      filename,
      url: payload.url,
    }
  }

  async downloadCollection(ctx: HttpContext) {
    const { request } = ctx
    const payload = await request.validateUsing(downloadCollectionValidator)
    const resources = await this.mapService.downloadCollection(payload.slug)
    return {
      message: await tr(ctx, 'server:maps.collectionDownloadStarted'),
      slug: payload.slug,
      resources,
    }
  }

  // For providing a "preflight" check in the UI before actually starting a background download
  async downloadRemotePreflight({ request }: HttpContext) {
    const payload = await request.validateUsing(remoteDownloadValidator)
    assertNotPrivateUrl(payload.url)
    const info = await this.mapService.downloadRemotePreflight(payload.url)
    return info
  }

  async fetchLatestCollections({}: HttpContext) {
    const success = await this.mapService.fetchLatestCollections()
    await refreshAllOverlays() // Op BOREAL (ADR 0006): names in every language
    return { success }
  }

  async listCuratedCollections(ctx: HttpContext) {
    // Op BOREAL (ADR 0006): collection names in the person's interface language.
    return localizeCollections(await this.mapService.listCuratedCollections(), await resolveLocale(ctx))
  }

  async listRegions({}: HttpContext) {
    return await this.mapService.listRegions()
  }

  async globalMapInfo({}: HttpContext) {
    return await this.mapService.getGlobalMapInfo()
  }

  async downloadGlobalMap(ctx: HttpContext) {
    const result = await this.mapService.downloadGlobalMap()
    return {
      message: await tr(ctx, 'server:downloads.started'),
      ...result,
    }
  }

  async listCountries({}: HttpContext) {
    return { countries: await this.mapService.listCountries() }
  }

  async listCountryGroups({}: HttpContext) {
    return { groups: await this.mapService.listCountryGroups() }
  }

  async extractPreflight(ctx: HttpContext) {
    const { request, response } = ctx
    const payload = await request.validateUsing(mapExtractPreflightValidator)

    // The picker fires a new estimate on every selection change and aborts the old
    // one. Kill the pmtiles child when the connection drops before we answer, or each
    // abandoned estimate keeps reading the remote archive for up to the full timeout.
    // Listen on the ServerResponse: IncomingMessage 'close' fires once the body is
    // read, not when the client goes away.
    const abort = new AbortController()
    const res = response.response
    const onClose = () => {
      if (!res.writableFinished) abort.abort()
    }
    res.once('close', onClose)

    try {
      return await this.mapService.extractPreflight(payload, abort.signal)
    } catch (error) {
      if (error instanceof MapPreflightAbortedError) {
        // Nobody is listening. Skip the error handler so this isn't logged as a 500.
        return
      }
      // A timeout is the user's selection being too big for this box, not a server
      // fault, so say so instead of a bare 500 (#1258).
      if (error instanceof MapPreflightTimeoutError) {
        return response.status(504).send({ message: error.message })
      }
      throw error
    }
  }

  async extractRegion(ctx: HttpContext) {
    const { request } = ctx
    const payload = await request.validateUsing(mapExtractValidator)
    const result = await this.mapService.extractRegion(payload)
    return {
      message: await tr(ctx, 'server:maps.extractStarted'),
      ...result,
    }
  }

  async styles(ctx: HttpContext) {
    const { request, response } = ctx
    // Automatically ensure base assets are present before generating styles
    const baseAssetsExist = await this.mapService.ensureBaseAssets()
    if (!baseAssetsExist) {
      return response.status(500).send({
        message: await tr(ctx, 'server:maps.baseAssetsMissing'),
      })
    }

    const forwardedProto = request.headers()['x-forwarded-proto'];

    const protocol: string = forwardedProto
      ? (typeof forwardedProto === 'string' ? forwardedProto : request.protocol())
      : request.protocol();

    const styles = await this.mapService.generateStylesJSON(request.host(), protocol)
    return response.json(styles)
  }

  async delete(ctx: HttpContext) {
    const { request, response } = ctx
    const payload = await request.validateUsing(filenameParamValidator)

    try {
      await this.mapService.delete(payload.params.filename)
    } catch (error) {
      if (error.message === 'not_found') {
        return response.status(404).send({
          message: await tr(ctx, 'server:maps.fileNotFound', { filename: payload.params.filename }),
        })
      }
      throw error // Re-throw any other errors and let the global error handler catch
    }

    return {
      message: await tr(ctx, 'server:maps.fileDeleted'),
    }
  }

  // --- Map Markers ---

  async listMarkers({}: HttpContext) {
    return await MapMarker.query().orderBy('created_at', 'asc')
  }

  async createMarker({ request }: HttpContext) {
    const payload = await request.validateUsing(
      vine.compile(
        vine.object({
          name: vine.string().trim().minLength(1).maxLength(255),
          longitude: vine.number().min(-180).max(180),
          latitude: vine.number().min(-90).max(90),
          color: vine.string().trim().maxLength(20).optional(),
          custom_color: vine.string().trim().maxLength(7).nullable().optional(),
          icon: vine.string().trim().maxLength(50).nullable().optional(),
          icon_color: vine.string().trim().maxLength(7).nullable().optional(),
          visible: vine.boolean().optional(),
          notes: vine.string().trim().maxLength(500).nullable().optional(),
          marker_type: vine.string().trim().maxLength(20).optional(),
        })
      )
    )

    const marker = await MapMarker.create({
      name: payload.name,
      longitude: payload.longitude,
      latitude: payload.latitude,
      color: payload.color ?? 'orange',
      custom_color: payload.custom_color ?? null,
      icon: payload.icon ?? null,
      icon_color: payload.icon_color ?? null,
      visible: payload.visible ?? true,
      notes: payload.notes ?? null,
      marker_type: payload.marker_type ?? 'pin',
    })

    return marker
  }

  async updateMarker(ctx: HttpContext) {
    const { request, response } = ctx
    const { id } = request.params()
    const marker = await MapMarker.find(id)

    if (!marker) {
      return response.status(404).send({ message: await tr(ctx, 'server:maps.markerNotFound') })
    }

    const payload = await request.validateUsing(
      vine.compile(
        vine.object({
          name: vine.string().trim().minLength(1).maxLength(255).optional(),
          color: vine.string().trim().maxLength(20).optional(),
          custom_color: vine.string().trim().maxLength(7).nullable().optional(),
          icon: vine.string().trim().maxLength(50).nullable().optional(),
          icon_color: vine.string().trim().maxLength(7).nullable().optional(),
          visible: vine.boolean().optional(),
          longitude: vine.number().min(-180).max(180).optional(),
          latitude: vine.number().min(-90).max(90).optional(),
          notes: vine.string().trim().maxLength(500).nullable().optional(),
          marker_type: vine.string().trim().maxLength(20).optional(),
        })
      )
    )

    if (payload.name !== undefined) marker.name = payload.name
    if (payload.color !== undefined) marker.color = payload.color
    if (payload.custom_color !== undefined) marker.custom_color = payload.custom_color
    if (payload.icon !== undefined) marker.icon = payload.icon
    if (payload.icon_color !== undefined) marker.icon_color = payload.icon_color
    if (payload.visible !== undefined) marker.visible = payload.visible
    if (payload.longitude !== undefined) marker.longitude = payload.longitude
    if (payload.latitude !== undefined) marker.latitude = payload.latitude
    if (payload.notes !== undefined) marker.notes = payload.notes
    if (payload.marker_type !== undefined) marker.marker_type = payload.marker_type

    await marker.save()
    return marker
  }

  async deleteMarker(ctx: HttpContext) {
    const { request, response } = ctx
    const { id } = request.params()
    const marker = await MapMarker.find(id)
    if (!marker) {
      return response.status(404).send({ message: await tr(ctx, 'server:maps.markerNotFound') })
    }
    await marker.delete()
    return { message: await tr(ctx, 'server:maps.markerDeleted') }
  }
}

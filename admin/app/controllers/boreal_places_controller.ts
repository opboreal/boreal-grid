/*
 * Places layers on the map (added by Op BOREAL, 2026-12-23). See app/boreal/places.ts.
 */
import type { HttpContext } from '@adonisjs/core/http'
import { createReadStream } from 'node:fs'
import { BOREAL_SHOW_UNBUILT } from '../boreal/config.js'
import { getAllowedDownloadSites } from '../boreal/download_sites.js'
import {
  fetchPlacesCatalog,
  installLayer,
  layerPath,
  listInstalledLayers,
  removeLayer,
} from '../boreal/places.js'
import { tr } from '../boreal/i18n.js'

export default class BorealPlacesController {
  /** Installed layers, plus the catalog's layers when the catalog can be read. */
  async index({}: HttpContext) {
    const installed = await listInstalledLayers()
    let available: Awaited<ReturnType<typeof fetchPlacesCatalog>> = []
    let catalogError: string | null = null
    try {
      available = await fetchPlacesCatalog(BOREAL_SHOW_UNBUILT)
    } catch (error: any) {
      catalogError = error?.message ?? String(error)
    }
    return { installed, available, catalog_error: catalogError }
  }

  async show(ctx: HttpContext) {
    const file = layerPath(String(ctx.params.id ?? ''))
    if (!file) return ctx.response.status(404).send({ message: await tr(ctx, 'server:places.notFound') })
    const layers = await listInstalledLayers()
    if (!layers.some((l) => l.id === ctx.params.id)) {
      return ctx.response.status(404).send({ message: await tr(ctx, 'server:places.notFound') })
    }
    ctx.response.header('Content-Type', 'application/geo+json; charset=utf-8')
    ctx.response.header('Cache-Control', 'no-cache')
    return ctx.response.stream(createReadStream(file))
  }

  async install(ctx: HttpContext) {
    const id = String(ctx.params.id ?? '')
    let catalog
    try {
      catalog = await fetchPlacesCatalog(BOREAL_SHOW_UNBUILT)
    } catch {
      return ctx.response.status(503).send({ message: await tr(ctx, 'server:places.catalogUnavailable') })
    }
    const entry = catalog.find((layer) => layer.id === id)
    if (!entry) return ctx.response.status(404).send({ message: await tr(ctx, 'server:places.notFound') })
    try {
      const summary = await installLayer(entry, await getAllowedDownloadSites())
      return { message: await tr(ctx, 'server:places.installed'), layer: summary }
    } catch (error: any) {
      return ctx.response.status(422).send({
        message: await tr(ctx, 'server:places.installFailed'),
        detail: error?.message ?? String(error),
      })
    }
  }

  async destroy(ctx: HttpContext) {
    const removed = await removeLayer(String(ctx.params.id ?? ''))
    if (!removed) return ctx.response.status(404).send({ message: await tr(ctx, 'server:places.notFound') })
    return { message: await tr(ctx, 'server:places.removed') }
  }
}

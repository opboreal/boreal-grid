// Modified by Op BOREAL (ADR 0006): docs page in the reader's language when a translation exists
import { DocsService } from '#services/docs_service'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { resolveLocale } from '../boreal/i18n.js'

@inject()
export default class DocsController {
    constructor(
        private docsService: DocsService
    ) { }

    async list({ }: HttpContext) {
        return await this.docsService.getDocs();
    }

    async show(ctx: HttpContext) {
        const { params, inertia } = ctx
        const locale = await resolveLocale(ctx)
        const content = await this.docsService.parseFile(params.slug, locale);
        return inertia.render('docs/show', {
            content,
        });
    }
}
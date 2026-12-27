import vine from '@vinejs/vine'

// Modified by Op BOREAL: BOREAL catalog entries carry a licence record and a
// `boreal` status block. VineJS strips unknown keys, so both are declared here
// or the dashboard could never show credits or hide unbuilt packs.
export const borealLicenseValidator = vine
  .object({
    id: vine.string(),
    name: vine.string(),
    url: vine.string().url().optional(),
    commercial_use: vine.boolean(),
    attribution: vine.string(),
    conditions: vine.string().optional(),
  })
  .optional()

export const borealMetaValidator = vine
  .object({
    status: vine.enum(['ready', 'verify', 'to-build']),
    licence_checked: vine.string().optional(),
    bundle: vine.enum(['kit', 'download-only']).optional(),
    notes: vine.string().optional(),
    // Optional-tier fields (catalog/OPTIONAL.md on content/optional-packs)
    tier: vine.enum(['base', 'optional']).optional(),
    user_initiated: vine.boolean().optional(),
    source: vine.enum(['publisher', 'boreal-host']).optional(),
    ai_index: vine.boolean().optional(),
    notice: vine.object({ en: vine.string(), fr: vine.string() }).optional(),
    // Op BOREAL: country of origin (ISO 3166 alpha-2); "CA" shows the maple leaf.
    origin: vine.string().fixedLength(2).optional(),
  })
  .optional()

// Op BOREAL: optional SHA-256 of a pack's file, 64 hex digits (any case). Declared
// because VineJS strips unknown keys; checked after download (download_policy.ts).
export const sha256Validator = vine
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{64}$/)
  .optional()

// ---- Versioned resource validators (with id + version) ----

export const specResourceValidator = vine.object({
  id: vine.string(),
  version: vine.string(),
  title: vine.string(),
  description: vine.string(),
  url: vine.string().url(),
  size_mb: vine.number().min(0).optional(),
  // Resource-type discriminator (absent == 'zim'). Required here because VineJS
  // strips unknown keys, which would silently drop the field on manifest fetch.
  type: vine.enum(['zim', 'dataset']).optional(),
  // Gated-download discriminator (absent == unauthenticated). Declared here for
  // the same reason as `type`: VineJS strips unknown keys, so omitting it would
  // silently drop the field on manifest fetch and every gated download would go
  // out with no Authorization header and 401.
  auth: vine.enum(['nomad_app_key']).optional(),
  // Former ids of a renamed resource (#1171). Declared for the same reason:
  // stripped, an install would re-download content it already has after a rename.
  previous_ids: vine.array(vine.string()).optional(),
  sha256: sha256Validator,
  license: borealLicenseValidator,
  boreal: borealMetaValidator,
})

// ---- ZIM Categories spec (versioned) ----

export const zimCategoriesSpecSchema = vine.object({
  spec_version: vine.string(),
  categories: vine.array(
    vine.object({
      name: vine.string(),
      slug: vine.string(),
      icon: vine.string(),
      description: vine.string(),
      language: vine.string().minLength(2).maxLength(5),
      origin: vine.string().fixedLength(2).optional(),
      tiers: vine.array(
        vine.object({
          name: vine.string(),
          slug: vine.string(),
          description: vine.string(),
          recommended: vine.boolean().optional(),
          includesTier: vine.string().optional(),
          resources: vine.array(specResourceValidator),
        })
      ),
    })
  ),
})

// ---- Maps spec (versioned) ----

export const mapsSpecSchema = vine.object({
  spec_version: vine.string(),
  collections: vine.array(
    vine.object({
      slug: vine.string(),
      name: vine.string(),
      description: vine.string(),
      icon: vine.string(),
      language: vine.string().minLength(2).maxLength(5),
      origin: vine.string().fixedLength(2).optional(),
      resources: vine.array(specResourceValidator).minLength(1),
    })
  ).minLength(1),
})

// ---- Wikipedia spec (versioned) ----

export const wikipediaSpecSchema = vine.object({
  spec_version: vine.string(),
  options: vine.array(
    vine.object({
      id: vine.string(),
      name: vine.string(),
      description: vine.string(),
      size_mb: vine.number().min(0),
      url: vine.string().url().nullable(),
      version: vine.string().nullable(),
      sha256: sha256Validator,
      license: borealLicenseValidator,
      boreal: borealMetaValidator,
    })
  ).minLength(1),
})

// ---- Creator Packs spec (versioned) ----
//
// Display metadata only — deliberately NO `url` field. The ZIM bytes are resolved
// through the entitlement Worker at install time (CreatorPackService), never from
// this public catalog. See project_content_creator_packs.
const CREATOR_PACK_ID_PART = /^[a-z0-9._-]+$/i

export const creatorPacksSpecSchema = vine.object({
  spec_version: vine.string(),
  packs: vine.array(
    vine.object({
      // id/version/resource_id become a filename (`${id}_${version}.zim`) and DB
      // keys, so a fetched manifest must not be able to smuggle path separators.
      id: vine.string().regex(CREATOR_PACK_ID_PART),
      name: vine.string(),
      creator: vine.string(),
      description: vine.string(),
      version: vine.string().regex(CREATOR_PACK_ID_PART),
      resource_id: vine.string().regex(CREATOR_PACK_ID_PART),
      video_count: vine.number().min(0),
      size_mb: vine.number().min(0),
      license_id: vine.string(),
      banner_url: vine.string().url().optional(),
      poster_url: vine.string().url().optional(),
      logo_url: vine.string().url().optional(),
    })
  ).minLength(1),
})

// ---- Wikipedia validators (used by ZimService) ----

export const wikipediaOptionSchema = vine.object({
  id: vine.string(),
  name: vine.string(),
  description: vine.string(),
  size_mb: vine.number().min(0),
  url: vine.string().url().nullable(),
  sha256: sha256Validator,
  license: borealLicenseValidator,
  boreal: borealMetaValidator,
})

export const wikipediaOptionsFileSchema = vine.object({
  options: vine.array(wikipediaOptionSchema).minLength(1),
})

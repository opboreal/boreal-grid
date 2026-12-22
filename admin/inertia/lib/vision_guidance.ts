// Modified by Op BOREAL: user-facing text names BOREAL.
// Modified by Op BOREAL (ADR 0006): strings moved to language files (English kept for when i18next is not initialised, e.g. unit tests)
import i18next from 'i18next'
import type { ModelVisionCapability } from '../../types/ollama.js'

const TEMPORARY_IMAGE_NOTICE =
  'Images are sent only with this request. They are not saved and will disappear after you send them or reload this page.'

export function visionAttachmentGuidance(capability: ModelVisionCapability): string {
  if (i18next.isInitialized) return i18next.t(`chat:vision.guidance.${capability}`)

  if (capability === 'unsupported') {
    return 'This model cannot use images. Choose a model marked “Supports images” in Models & Settings.'
  }

  if (capability === 'unknown') {
    return `Op BOREAL cannot confirm whether this model accepts images. You can try an image, but the request will fail if the model is text-only. ${TEMPORARY_IMAGE_NOTICE}`
  }

  return TEMPORARY_IMAGE_NOTICE
}

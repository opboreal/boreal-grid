// Modified by Op BOREAL (ADR 0006): strings moved to language files (English kept for when i18next is not initialised, e.g. unit tests)
import i18next from 'i18next'

const GENERIC_CHAT_STREAM_ERROR = 'The model encountered an error. Please try again.'

export function chatStreamErrorMessage(event: unknown): string | null {
  if (!event || typeof event !== 'object' || !('error' in event) || !event.error) {
    return null
  }

  const message = 'message' in event ? event.message : undefined
  if (typeof message === 'string' && message.trim()) return message
  return i18next.isInitialized ? i18next.t('chat:stream.genericError') : GENERIC_CHAT_STREAM_ERROR
}

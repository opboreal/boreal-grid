// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { useTranslation } from 'react-i18next'

export default function NotFound() {
  const { t } = useTranslation('errors')
  return (
    <>
      <div className="container">
        <div className="title">{t('notFound.title')}</div>

        <span>{t('notFound.message')}</span>
      </div>
    </>
  )
}
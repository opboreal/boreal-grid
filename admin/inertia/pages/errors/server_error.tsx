// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { useTranslation } from 'react-i18next'

export default function ServerError(props: { error: any }) {
  const { t } = useTranslation('errors')
  return (
    <>
      <div className="container">
        <div className="title">{t('serverError.title')}</div>

        <span>{props.error.message}</span>
      </div>
    </>
  )
}
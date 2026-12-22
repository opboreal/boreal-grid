// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { useTranslation } from 'react-i18next'
import AppLayout from '~/layouts/AppLayout'

export default function About() {
  const { t } = useTranslation('about')
  return (
    <AppLayout>
      <div className="p-2">{t('page.hello')}</div>
    </AppLayout>
  )
}

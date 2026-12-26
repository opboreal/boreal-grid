// Modified by Op BOREAL (ADR 0006): strings moved to language files.
// Op BOREAL: a "Support Op BOREAL" section comes first; Project NOMAD's own support content follows, labelled as Project NOMAD's.
import { Head } from '@inertiajs/react'
import { Trans, useTranslation } from 'react-i18next'
import { IconExternalLink } from '@tabler/icons-react'
import SettingsLayout from '~/layouts/SettingsLayout'

export default function SupportPage() {
  const { t } = useTranslation('system')
  return (
    <SettingsLayout>
      <Head title={t('support.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-12 py-6 max-w-4xl">
          <h1 className="text-4xl font-semibold mb-4">{t('support.heading')}</h1>
          <p className="text-text-muted mb-10 text-lg">
            {t('support.intro')}
          </p>

          {/* Op BOREAL */}
          <section className="mb-12">
            <h2 className="text-3xl font-semibold mb-3">{t('support.boreal.heading')}</h2>
            <p className="text-text-muted mb-4">
              {t('support.boreal.text')}
            </p>
            <a
              href="https://ko-fi.com/opboreal"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-desert-green hover:bg-desert-green-dark text-white font-semibold rounded-lg transition-colors"
            >
              {t('support.boreal.button')}
              <IconExternalLink size={18} />
            </a>
            <h3 className="text-xl font-semibold mt-8 mb-3">{t('support.boreal.otherHeading')}</h3>
            <ul className="space-y-2 text-text-muted">
              <li>
                <Trans
                  t={t}
                  i18nKey="support.boreal.report"
                  components={{
                    link: (
                      <a
                        href="https://github.com/opboreal/boreal-grid/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      />
                    ),
                  }}
                />
              </li>
              <li>
                <Trans
                  t={t}
                  i18nKey="support.boreal.french"
                  components={{
                    link: (
                      <a
                        href="https://github.com/opboreal/boreal-grid/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      />
                    ),
                  }}
                />
              </li>
              <li>
                <Trans
                  t={t}
                  i18nKey="support.boreal.benchmark"
                  components={{
                    link: <a href="/settings/benchmark" className="text-blue-600 hover:underline" />,
                  }}
                />
              </li>
              <li>{t('support.boreal.share')}</li>
            </ul>
          </section>

          {/* Project NOMAD */}
          <div className="border-t border-border-default pt-10 mb-8">
            <h2 className="text-3xl font-semibold mb-3">{t('support.nomad.heading')}</h2>
            <p className="text-text-muted">{t('support.nomad.intro')}</p>
          </div>

          {/* Ko-fi */}
          <section className="mb-12">
            <h2 className="text-2xl font-semibold mb-3">{t('support.coffee.heading')}</h2>
            <p className="text-text-muted mb-4">
              {t('support.coffee.text')}
            </p>
            <a
              href="https://ko-fi.com/crosstalk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FF5E5B] hover:bg-[#e54e4b] text-white font-semibold rounded-lg transition-colors"
            >
              {t('support.coffee.button')}
              <IconExternalLink size={18} />
            </a>
          </section>

          {/* Rogue Support */}
          <section className="mb-12">
            <h2 className="text-2xl font-semibold mb-3">{t('support.rogue.heading')}</h2>
            <a
              href="https://rogue.support"
              target="_blank"
              rel="noopener noreferrer"
              className="block mb-4 rounded-lg overflow-hidden hover:opacity-90 transition-opacity"
            >
              <img
                src="/rogue-support-banner.webp"
                alt={t('support.rogue.bannerAlt')}
                className="w-full"
              />
            </a>
            <p className="text-text-muted mb-4">
              {t('support.rogue.text')}
            </p>
            <a
              href="https://rogue.support"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-blue-600 hover:underline font-medium"
            >
              {t('support.rogue.visit')}
              <IconExternalLink size={16} />
            </a>
          </section>

          {/* Other Ways to Help */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-3">{t('support.other.heading')}</h2>
            <ul className="space-y-2 text-text-muted">
              <li>
                <Trans
                  t={t}
                  i18nKey="support.other.star"
                  components={{
                    link: (
                      <a
                        href="https://github.com/Crosstalk-Solutions/project-nomad"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      />
                    ),
                  }}
                />
              </li>
              <li>
                <Trans
                  t={t}
                  i18nKey="support.other.report"
                  components={{
                    link: (
                      <a
                        href="https://github.com/Crosstalk-Solutions/project-nomad/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      />
                    ),
                  }}
                />
              </li>
              <li>{t('support.other.share')}</li>
              <li>
                <Trans
                  t={t}
                  i18nKey="support.other.discord"
                  components={{
                    link: (
                      <a
                        href="https://www.projectnomad.us/discord"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      />
                    ),
                  }}
                />
              </li>
            </ul>
          </section>

        </main>
      </div>
    </SettingsLayout>
  )
}

// Modified by Op BOREAL: BOREAL name; Project N.O.M.A.D. credited as upstream; ADR 0006: strings moved to language files
// (the Apache License notice and copyright line stay in English: the English text is the binding one).
import { Head } from '@inertiajs/react'
import { Trans, useTranslation } from 'react-i18next'
import SettingsLayout from '~/layouts/SettingsLayout'

export default function LegalPage() {
  const { t } = useTranslation('system')
  const englishNote = t('legal.license.englishNote')
  return (
    <SettingsLayout>
      <Head title={t('legal.pageTitle')} />
      <div className="xl:pl-72 w-full">
        <main className="px-12 py-6 max-w-4xl">
          <h1 className="text-4xl font-semibold mb-8">{t('legal.heading')}</h1>

          {/* License Agreement */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.license.heading')}</h2>
            <p className="text-text-primary mb-3">
              {t('legal.license.downstream')}
            </p>
            {englishNote && <p className="text-text-muted text-sm mb-3">{englishNote}</p>}
            <p className="text-text-primary mb-3">Copyright 2024-2026 Crosstalk Solutions, LLC</p>
            <p className="text-text-primary mb-3">
              Licensed under the Apache License, Version 2.0 (the &quot;License&quot;);
              you may not use this file except in compliance with the License.
              You may obtain a copy of the License at
            </p>
            <p className="text-text-primary mb-3">
              <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://www.apache.org/licenses/LICENSE-2.0</a>
            </p>
            <p className="text-text-primary">
              Unless required by applicable law or agreed to in writing, software
              distributed under the License is distributed on an &quot;AS IS&quot; BASIS,
              WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
              See the License for the specific language governing permissions and
              limitations under the License.
            </p>
          </section>

          {/* Third-Party Software */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.thirdParty.heading')}</h2>
            <p className="text-text-primary mb-4">
              {t('legal.thirdParty.intro')}
            </p>
            <ul className="space-y-3 text-text-primary">
              <li>
                <strong>Kiwix</strong> - {t('legal.thirdParty.kiwix')}
                <br />
                <a href="https://kiwix.org" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://kiwix.org</a>
              </li>
              <li>
                <strong>Kolibri</strong> - {t('legal.thirdParty.kolibri')}
                <br />
                <a href="https://learningequality.org/kolibri" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://learningequality.org/kolibri</a>
              </li>
              <li>
                <strong>Ollama</strong> - {t('legal.thirdParty.ollama')}
                <br />
                <a href="https://ollama.com" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://ollama.com</a>
              </li>
              <li>
                <strong>CyberChef</strong> - {t('legal.thirdParty.cyberchef')}
                <br />
                <a href="https://github.com/gchq/CyberChef" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://github.com/gchq/CyberChef</a>
              </li>
              <li>
                <strong>FlatNotes</strong> - {t('legal.thirdParty.flatnotes')}
                <br />
                <a href="https://github.com/dullage/flatnotes" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://github.com/dullage/flatnotes</a>
              </li>
              <li>
                <strong>Qdrant</strong> - {t('legal.thirdParty.qdrant')}
                <br />
                <a href="https://github.com/qdrant/qdrant" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">https://github.com/qdrant/qdrant</a>
              </li>
            </ul>
          </section>

          {/* Privacy Statement */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.privacy.heading')}</h2>
            <p className="text-text-primary mb-3">
              {t('legal.privacy.intro')}
            </p>
            <ul className="list-disc list-inside space-y-2 text-text-primary">
              <li><Trans t={t} i18nKey="legal.privacy.telemetry" components={{ b: <strong /> }} /></li>
              <li><Trans t={t} i18nKey="legal.privacy.localFirst" components={{ b: <strong /> }} /></li>
              <li><Trans t={t} i18nKey="legal.privacy.noAccounts" components={{ b: <strong /> }} /></li>
              <li><Trans t={t} i18nKey="legal.privacy.networkOptional" components={{ b: <strong /> }} /></li>
              {/* Op BOREAL 2026-12-22: the hosted catalog's access logs */}
              <li><Trans t={t} i18nKey="legal.privacy.catalogLogs" components={{ b: <strong /> }} /></li>
            </ul>
          </section>

          {/* Content Disclaimer */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.content.heading')}</h2>
            <p className="text-text-primary mb-3">
              {t('legal.content.sources')}
            </p>
            <p className="text-text-primary mb-3">
              {t('legal.content.noGuarantee')}
            </p>
            <p className="text-text-primary">
              {t('legal.content.responsibility')}
            </p>
          </section>

          {/* Medical Disclaimer */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.medical.heading')}</h2>
            <p className="text-text-primary mb-3">
              {t('legal.medical.intro')}
            </p>
            <p className="text-text-primary mb-3 font-semibold">
              {t('legal.medical.notSubstitute')}
            </p>
            <ul className="list-disc list-inside space-y-2 text-text-primary mb-3">
              <li>{t('legal.medical.seekAdvice')}</li>
              <li>{t('legal.medical.neverDisregard')}</li>
              <li>{t('legal.medical.emergency')}</li>
              <li>{t('legal.medical.outdated')}</li>
            </ul>
          </section>

          {/* Data Storage Notice */}
          <section className="mb-10">
            <h2 className="text-2xl font-semibold mb-4">{t('legal.storage.heading')}</h2>
            <p className="text-text-primary mb-3">
              {t('legal.storage.intro')}
            </p>
            <ul className="list-disc list-inside space-y-2 text-text-primary">
              <li><strong>{t('legal.storage.installDir')}</strong> /opt/boreal-bench</li>
              <li><strong>{t('legal.storage.content')}</strong> /opt/boreal-bench/storage</li>
              <li><Trans t={t} i18nKey="legal.storage.appData" components={{ b: <strong /> }} /></li>
            </ul>
            <p className="text-text-primary mt-3">
              {t('legal.storage.control')}
            </p>
          </section>

        </main>
      </div>
    </SettingsLayout>
  )
}

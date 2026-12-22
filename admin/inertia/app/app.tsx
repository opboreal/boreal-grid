// Modified by Op BOREAL: BOREAL name and logo (see inertia/lib/brand.ts); interface language (ADR 0006).
/// <reference path="../../adonisrc.ts" />
/// <reference path="../../config/inertia.ts" />

import '../css/app.css'
import { createRoot } from 'react-dom/client'
import { createInertiaApp } from '@inertiajs/react'
import { resolvePageComponent } from '@adonisjs/inertia/helpers'
import ModalsProvider from '~/providers/ModalProvider'
import { TransmitProvider } from 'react-adonis-transmit'
import { generateUUID } from '~/lib/util'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import NotificationsProvider from '~/providers/NotificationProvider'
import { ThemeProvider } from '~/providers/ThemeProvider'
import { UsePageProps } from '../../types/system'
import { router } from '@inertiajs/react'
import { applyOverrides, initI18n } from '~/lib/i18n'
import LanguageSwitch from '~/components/LanguageSwitch'

const appName = import.meta.env.VITE_APP_NAME || 'Op BOREAL'
const queryClient = new QueryClient()

// Patch the global crypto object for non-HTTPS/localhost contexts
if (!window.crypto?.randomUUID) {
  // @ts-ignore
  if (!window.crypto) window.crypto = {}
  // @ts-ignore
  window.crypto.randomUUID = generateUUID
}

createInertiaApp({
  progress: { color: '#0B4F3B' },

  title: (title) => `${title} - ${appName}`,

  resolve: (name) => {
    return resolvePageComponent(`../pages/${name}.tsx`, import.meta.glob('../pages/**/*.tsx'))
  },

  setup({ el, App, props }) {
    const environment = (props.initialPage.props as unknown as UsePageProps).environment
    const showDevtools = ['development', 'staging'].includes(environment)
    const first = props.initialPage.props as unknown as UsePageProps
    initI18n(first.locale || 'en')
    applyOverrides(first.locale || 'en', first.langOverrides)
    // Keep the interface language, and this node's text corrections, in step with the server on every visit.
    router.on('navigate', (event) => {
      const page = event.detail.page.props as unknown as UsePageProps
      if (page.locale) {
        initI18n(page.locale)
        applyOverrides(page.locale, page.langOverrides)
      }
    })
    createRoot(el).render(
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <TransmitProvider baseUrl={window.location.origin} enableLogging={environment === 'development'}>
            <NotificationsProvider>
              <ModalsProvider>
                <App {...props} />
                <LanguageSwitch className="fixed top-2 right-2 z-50" locales={first.locales} />
                {showDevtools && <ReactQueryDevtools initialIsOpen={false} buttonPosition='bottom-left' />}
              </ModalsProvider>
            </NotificationsProvider>
          </TransmitProvider>
        </ThemeProvider>
      </QueryClientProvider>
    )
  },
})

/*
 * Op BOREAL names shown in the dashboard (added by Op BOREAL).
 * Keep NOMAD credited: Op BOREAL is a downstream distribution of Project N.O.M.A.D.
 *
 * Op BOREAL brand rule: the name is always
 * "Op BOREAL". BRAND_MARK carries the ™ and goes where the name stands beside
 * the logo or as a heading; running text uses PRODUCT_NAME without it.
 *
 * Names stay the same in every language. Descriptive text (alt text, credit
 * line, slogan) is in the `about` language file: use logoAlt(), upstreamCredit()
 * and slogan(), which read the current language when called (ADR 0006). The
 * LOGO_ALT and UPSTREAM_CREDIT constants are English only and kept for callers
 * not yet moved.
 */
import i18n from '~/lib/i18n'

export const PRODUCT_NAME = 'Op BOREAL'
export const BRAND_MARK = 'Op BOREAL™'
export const DASHBOARD_NAME = 'Op BOREAL Dashboard'
/** Name beside the logo in the page header (logo lockup), so it carries the ™. */
export const DASHBOARD_LOCKUP = `${BRAND_MARK} Dashboard`
export const LOGO_SRC = '/boreal-emblem.webp'
export const LOGO_ALT = 'Op BOREAL logo'
export const UPSTREAM_CREDIT = 'Built on Project N.O.M.A.D.'

/** Alt text for the logo, in the interface language. */
export const logoAlt = () => i18n.t('about:brand.logoAlt')
/** "Built on Project N.O.M.A.D.", in the interface language. */
export const upstreamCredit = () => i18n.t('about:brand.upstreamCredit')
/** "Canadian Offline Resilience Initiative", in the interface language. */
export const slogan = () => i18n.t('about:brand.slogan')

export type SentryEnvironment =
  'production' | 'dev' | 'preview' | 'desktop' | 'local'

export function getSentryEnvironment({
  hostname,
  isDesktop,
}: {
  hostname: string
  isDesktop: boolean
}): SentryEnvironment {
  if (isDesktop) return 'desktop'

  const host = hostname.toLowerCase()
  if (host === 'hexoscape.com' || host === 'www.hexoscape.com') {
    return 'production'
  }
  if (host === 'dev--hexoscape.netlify.app') return 'dev'
  if (
    host === 'hexoscape.netlify.app' ||
    /.+--hexoscape\.netlify\.app$/.test(host)
  ) {
    return 'preview'
  }

  return 'local'
}

export function isAutomatedVisit({
  webdriver,
  userAgent,
}: {
  webdriver: boolean
  userAgent: string
}): boolean {
  return webdriver || /HeadlessChrome/i.test(userAgent)
}

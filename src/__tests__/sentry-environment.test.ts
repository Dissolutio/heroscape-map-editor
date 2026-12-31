import { describe, expect, it } from 'vitest'
import {
  getSentryEnvironment,
  isAutomatedVisit,
} from '../utils/sentryEnvironment'

describe('Sentry environment', () => {
  it.each([
    ['hexoscape.com', 'production'],
    ['www.hexoscape.com', 'production'],
    ['dev--hexoscape.netlify.app', 'dev'],
    ['hexoscape.netlify.app', 'preview'],
    ['deploy-preview-123--hexoscape.netlify.app', 'preview'],
    ['localhost', 'local'],
  ] as const)('maps %s to %s', (hostname, environment) => {
    expect(getSentryEnvironment({ hostname, isDesktop: false })).toBe(
      environment,
    )
  })

  it('identifies the desktop app before checking its address', () => {
    expect(
      getSentryEnvironment({
        hostname: 'tauri.localhost',
        isDesktop: true,
      }),
    ).toBe('desktop')
  })
})

describe('automated Sentry visits', () => {
  it('filters webdriver visits', () => {
    expect(isAutomatedVisit({ webdriver: true, userAgent: 'Chrome' })).toBe(
      true,
    )
  })

  it('filters HeadlessChrome user agents case-insensitively', () => {
    expect(
      isAutomatedVisit({
        webdriver: false,
        userAgent: 'Mozilla/5.0 HeadlessChrome/131.0',
      }),
    ).toBe(true)
  })

  it('allows ordinary browser visits', () => {
    expect(
      isAutomatedVisit({
        webdriver: false,
        userAgent: 'Mozilla/5.0 Chrome/131.0',
      }),
    ).toBe(false)
  })
})

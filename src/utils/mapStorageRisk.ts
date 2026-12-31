import { isDesktop } from '../platform'

/** A browser that may delete the maps it keeps, and what to call it. */
export type MapStorageRisk = 'safari' | 'appleMobile' | null

/**
 * Safari deletes what a site stored after seven days of use without a tap or key
 * press on that site (https://webkit.org/tracking-prevention/). Every browser on
 * an iPhone or iPad is built on the same engine, and sources disagree on whether
 * they do it too. A site opened from the Home Screen or the Dock is exempt.
 */
export function getMapStorageRisk({
  userAgent,
  maxTouchPoints,
  isInstalled,
}: {
  userAgent: string
  maxTouchPoints: number
  isInstalled: boolean
}): MapStorageRisk {
  if (isInstalled) return null
  if (/Android|Windows|Linux/.test(userAgent)) return null
  const isSafari =
    /Version\/[\d.]+.*Safari\//.test(userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo/.test(userAgent)
  if (isSafari) return 'safari'
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
    ? 'appleMobile'
    : null
}

export function currentMapStorageRisk(): MapStorageRisk {
  if (isDesktop || typeof window === 'undefined') return null
  return getMapStorageRisk({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    isInstalled:
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia?.('(display-mode: standalone)').matches === true,
  })
}

export const MAP_STORAGE_RISK_TEXT = {
  safari:
    'Safari deletes your maps if you use it for 7 days without using Hexoscape.',
  appleMobile:
    'This browser may delete your maps if you go 7 days without using Hexoscape.',
} as const

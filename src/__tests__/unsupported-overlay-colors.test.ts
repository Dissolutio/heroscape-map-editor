import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DESTRUCTIVE_COLOR_FALLBACK,
  WARNING_COLOR_FALLBACK,
} from '../world/UnsupportedOverlay'

describe('unsupported overlay fallback colors', () => {
  it('matches the warning and destructive CSS tokens', () => {
    const css = readFileSync(
      new URL('../styles/globals.css', import.meta.url),
      'utf8',
    )
    expect(css.match(/^\s*--warning:\s*([^;]+);/m)?.[1]).toBe(
      WARNING_COLOR_FALLBACK,
    )
    expect(css.match(/^\s*--destructive:\s*([^;]+);/m)?.[1]).toBe(
      DESTRUCTIVE_COLOR_FALLBACK,
    )
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  DESTRUCTIVE_COLOR_FALLBACK,
  UNSUPPORTED_COLOR_FALLBACK,
  UNSUPPORTED_EDGE_COLOR_FALLBACK,
} from '../world/UnsupportedOverlay'

describe('unsupported overlay fallback colors', () => {
  it('matches the unsupported and destructive CSS tokens', () => {
    const css = readFileSync(
      new URL('../styles/globals.css', import.meta.url),
      'utf8',
    )
    expect(css.match(/^\s*--unsupported-outline:\s*([^;]+);/m)?.[1]).toBe(
      UNSUPPORTED_COLOR_FALLBACK,
    )
    expect(css.match(/^\s*--unsupported-outline-edge:\s*([^;]+);/m)?.[1]).toBe(
      UNSUPPORTED_EDGE_COLOR_FALLBACK,
    )
    expect(css.match(/^\s*--destructive:\s*([^;]+);/m)?.[1]).toBe(
      DESTRUCTIVE_COLOR_FALLBACK,
    )
  })
})

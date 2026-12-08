/**
 * LEVEL LOGO NUMBERS (pdf-svg-shared/levelLogoLayout.ts)
 *
 * The "LEVEL 01" plaque uses Sofia Sans Condensed paths in PDF and by default
 * in SVG exports. Designers can optionally export it as live Proxima Nova text.
 */
import { describe, expect, it } from 'vitest'
import {
  LEVEL_LOGO_WIDTH,
  formatLevelNumber,
  getLevelNumberDigits,
} from '../pdf-svg-shared/levelLogoLayout'
import {
  LEVEL_LOGO_DECIMAL_POINT_ADVANCE_WIDTH,
  LEVEL_LOGO_DECIMAL_POINT_PATH,
  LEVEL_LOGO_DIGIT_PATHS,
  LEVEL_LOGO_LABEL_PATH,
} from '../pdf-svg-shared/levelLogoTextPaths'
import { getLevelLogoTextElements } from '../svg-map/exportSvg'

describe('formatLevelNumber', () => {
  it.each([
    [0, '00'],
    [1, '01'],
    [12, '12'],
    [99, '99'],
    [1.5, '1.5'],
    [10.5, '10.5'],
    [0.5, '0.5'],
  ])('%s -> %s', (level, text) => {
    expect(formatLevelNumber(level)).toBe(text)
  })
})

describe('getLevelNumberDigits', () => {
  it('uses Sofia Sans Condensed outlines, including the decimal point', () => {
    const glyphs = getLevelNumberDigits(1.5)
    expect(glyphs.map((g) => g.d)).toEqual([
      LEVEL_LOGO_DIGIT_PATHS[1],
      LEVEL_LOGO_DECIMAL_POINT_PATH,
      LEVEL_LOGO_DIGIT_PATHS[5],
    ])
    expect(glyphs.every((g) => g.d.startsWith('M'))).toBe(true)
  })

  it('advances past the decimal point by its own width', () => {
    const [one, dot, five] = getLevelNumberDigits(1.5)
    expect(five.x - dot.x).toBeCloseTo(LEVEL_LOGO_DECIMAL_POINT_ADVANCE_WIDTH)
    expect(dot.x).toBeGreaterThan(one.x)
  })

  it('stays centred on the plaque', () => {
    for (const level of [1, 1.5, 10.5]) {
      const glyphs = getLevelNumberDigits(level)
      const left = glyphs[0].x
      expect(left).toBeGreaterThan(0)
      expect(left).toBeLessThan(LEVEL_LOGO_WIDTH / 2)
    }
  })
})

describe('level logo SVG text', () => {
  it('uses outlined paths by default', async () => {
    const elements = await getLevelLogoTextElements(1.5)

    expect(elements.every((element) => element.tagName === 'path')).toBe(true)
    expect(elements).toHaveLength(8)
    expect(elements.slice(4).map((element) => element.attributes.d)).toEqual([
      LEVEL_LOGO_LABEL_PATH,
      ...getLevelNumberDigits(1.5).map((digit) => digit.d),
    ])
    expect(elements[0].attributes.fill).toBe('#ffffff')
    expect(elements[4].attributes.fill).toBe('#3A2665')
  })

  it('draws live text as a white copy under the letters', async () => {
    const elements = await getLevelLogoTextElements(1.5, true)
    const fontFamily =
      "'Proxima Nova Condensed', 'ProximaNovaCond-Black', 'Proxima Nova Cn Bl', 'Proxima Nova', 'Sofia Sans Condensed', sans-serif"

    const attribute = (name: string) =>
      elements.map((element) => element.attributes[name])

    expect(elements.map((element) => element.tagName)).toEqual([
      'text',
      'text',
      'text',
      'text',
    ])
    expect(elements.map((element) => element.textContent)).toEqual([
      'LEVEL',
      '1.5',
      'LEVEL',
      '1.5',
    ])
    for (const element of elements) {
      expect(element.attributes['font-family']).toBe(fontFamily)
      expect(element.attributes['font-weight']).toBe('900')
      expect(element.attributes.x).toBe(String(LEVEL_LOGO_WIDTH / 2))
      expect(element.attributes).not.toHaveProperty('paint-order')
    }
    expect(attribute('font-size')).toEqual(['10', '12', '10', '12'])
    expect(attribute('y')).toEqual(['8', '17.5', '8', '17.5'])
    // the outline copies come first, white, grown by a round-joined stroke
    for (const outline of elements.slice(0, 2)) {
      expect(outline.attributes).toMatchObject({
        fill: '#ffffff',
        stroke: '#ffffff',
        'stroke-width': '1.2',
        'stroke-linejoin': 'round',
      })
    }
    // the letters on top are purple and have no stroke
    for (const letters of elements.slice(2)) {
      expect(letters.attributes.fill).toBe('#3A2665')
      expect(letters.attributes).not.toHaveProperty('stroke')
    }
  })
})

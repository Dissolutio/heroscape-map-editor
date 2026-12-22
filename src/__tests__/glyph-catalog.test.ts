import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  c3vGlyphs,
  c3vPlaytestGlyphs,
  customGlyphs,
  getGlyphImageUrl,
  marvelGlyphs,
  powerGlyphs,
  treasureGlyphs,
} from '../data/glyphs'
import { piecesSoFar } from '../data/pieces'
import {
  GLYPH_TOP_RADIUS,
  glyphLetterFontSize,
  makeGlyphStickerGeometry,
  STICKER_UV_INSET,
} from '../world/models/glyphSticker'

const allGlyphs = [
  ...powerGlyphs,
  ...marvelGlyphs,
  ...treasureGlyphs,
  ...c3vGlyphs,
  ...c3vPlaytestGlyphs,
  ...customGlyphs,
]
const glyphsDirectory = resolve(process.cwd(), 'public/glyphs')
const glyphImageFiles = readdirSync(glyphsDirectory)

describe('glyph catalog', () => {
  it('gives every glyph a unique id and registers it as a piece', () => {
    const ids = allGlyphs.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const g of allGlyphs) {
      expect(piecesSoFar[`y${g.id}`]).toEqual(
        expect.objectContaining({ title: g.name, glyphLetter: g.glyphLetter }),
      )
    }
  })

  it('includes the glyphs added from heroscapehelper.com and heroscape.org', () => {
    const names = allGlyphs.map((g) => g.name)
    for (const name of [
      'Andvari',
      "Krampus' Basket",
      'Nastra',
      'Oberon',
      'Zigvald',
      'B.R.E.A.T.H.',
      'C.L.A.W.S.',
      'W.I.N.G.S.',
      'Bloodcursed Blade',
      'Gulløx Wing-Render',
      'Katana of Thorian',
      'Spear of Gerda',
      'Sword of Guether',
      'Cursed Amulet of Restoration',
      'Gold-Eater Beetle',
      'Treasure Magnet',
      'Enchanted Mirror',
      'Hastening Coil',
      'Volatile Rune',
      'Remote Bomb',
      'Sword of the Chosen One',
      'The Button',
    ]) {
      expect(names).toContain(name)
    }
  })

  it('keeps the ids glyphs had before the additions', () => {
    // Saved maps store glyphs as `y<id>`; these must never move.
    expect(piecesSoFar.y13.title).toBe('Astrid')
    expect(piecesSoFar.y27.title).toBe('Zipline')
    expect(piecesSoFar.y49.title).toBe("Revenant's Tome")
    expect(piecesSoFar.y65.title).toBe('Sola Gerda')
  })
})

describe('glyph sticker images', () => {
  it('has a file for every glyph image and a glyph for every file', () => {
    const referenced = allGlyphs.flatMap((g) => (g.image ? [g.image] : []))
    expect([...new Set(referenced)].sort()).toEqual(
      glyphImageFiles.filter((f) => f.endsWith('.webp')).sort(),
    )
    expect(glyphImageFiles.every((f) => f.endsWith('.webp'))).toBe(true)
  })

  it('keeps every sticker image light', () => {
    for (const file of glyphImageFiles) {
      expect(statSync(resolve(glyphsDirectory, file)).size).toBeLessThan(
        16 * 1024,
      )
    }
  })

  it('credits the sticker images in ASSETS.md', () => {
    const assets = readFileSync(resolve(process.cwd(), 'ASSETS.md'), 'utf8')
    expect(assets).toContain('`public/glyphs/*.webp`')
  })

  it('looks sticker images up by inventory ID', () => {
    expect(getGlyphImageUrl('y13')).toBe('/glyphs/astrid.webp')
    expect(getGlyphImageUrl('y70')).toBe('/glyphs/zigvald.webp')
    // generic glyphs and glyphs with no real art show their letter instead
    expect(getGlyphImageUrl('y0')).toBeUndefined()
    expect(getGlyphImageUrl('y1')).toBeUndefined()
    expect(getGlyphImageUrl('y66')).toBeUndefined() // Andvari
    expect(getGlyphImageUrl('y82')).toBeUndefined() // Enchanted Mirror
  })
})

describe('glyph top geometry', () => {
  const geometry = makeGlyphStickerGeometry()
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  // CircleGeometry: vertex 0 is the center, 1..7 the corners (7 repeats 1).
  const corners = [1, 2, 3, 4, 5, 6].map((i) => ({
    x: position.getX(i),
    y: position.getY(i),
    z: position.getZ(i),
    u: uv.getX(i),
    v: uv.getY(i),
  }))

  it('lies flat with its corners on ±z like the glyph body', () => {
    for (const c of corners) {
      expect(c.y).toBeCloseTo(0, 6)
      expect(Math.hypot(c.x, c.z)).toBeCloseTo(GLYPH_TOP_RADIUS, 6)
    }
    expect(corners.some((c) => Math.abs(c.z - GLYPH_TOP_RADIUS) < 1e-6)).toBe(
      true,
    )
    expect(corners.some((c) => Math.abs(c.z + GLYPH_TOP_RADIUS) < 1e-6)).toBe(
      true,
    )
  })

  it('maps its corners onto the corners of the flat-top sticker art', () => {
    const h = STICKER_UV_INSET / 2
    const imageCorners = [0, 1, 2, 3, 4, 5].map((k) => {
      const a = (k * Math.PI) / 3
      // u spans the art's width, v its height (width : height = 2 : √3)
      return {
        u: 0.5 + h * Math.cos(a),
        v: 0.5 + (STICKER_UV_INSET * Math.sin(a)) / Math.sqrt(3),
      }
    })
    for (const c of corners) {
      expect(
        imageCorners.some(
          (ic) => Math.abs(ic.u - c.u) < 1e-6 && Math.abs(ic.v - c.v) < 1e-6,
        ),
      ).toBe(true)
    }
    expect(uv.getX(0)).toBeCloseTo(0.5, 6)
    expect(uv.getY(0)).toBeCloseTo(0.5, 6)
  })

  it('faces up', () => {
    geometry.computeVertexNormals()
    expect(geometry.getAttribute('normal').getY(0)).toBeCloseTo(1, 6)
  })
})

describe('glyph letters', () => {
  it('shrinks longer letters to fit the glyph top', () => {
    expect(glyphLetterFontSize('A')).toBe(0.8)
    expect(glyphLetterFontSize('ZIP')).toBeLessThan(glyphLetterFontSize('AN'))
    expect(glyphLetterFontSize('NIFL') * 4).toBeLessThanOrEqual(1.2)
  })
})

import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { footprint } from '../controls/PieceFootprintPreview'
import { buildPickerGroups } from '../data/buildPickerFamilies'
import { LAND_MINI_THICKNESS, landMini, parseColor } from '../data/landMini'
import { pictureFamilies } from '../data/pieceIcons'
import {
  decodeMini,
  encodeMini,
  MAX_MINI_BYTES,
  MAX_MINI_FACES,
} from '../data/pieceMini'
import { pieceMiniUrl, shouldUseTexturedPieceModel } from '../data/pieceMinis'
import { piecesSoFar } from '../data/pieces'
import { bakeMini } from '../icon-studio/miniBake'
import type { Triangle, Vec } from '../icon-studio/miniMesh'
import { Pieces } from '../types'
import { isFluidTerrainHex } from '../utils/board-utils'
import { hexTerrainColor, svgColors } from '../world/maphex/hexColors'

const directory = resolve(process.cwd(), 'public/piece-minis')
const files = readdirSync(directory)
const pieces = pictureFamilies.flatMap(({ ids }) => ids)
const read = (file: string) => {
  const content = readFileSync(resolve(directory, file))
  return content.buffer.slice(
    content.byteOffset,
    content.byteOffset + content.byteLength,
  )
}

// A failure here usually means: run `npm run minis:build`.
describe('mini model files', () => {
  it('has one for every piece that has a picture, and no other', () => {
    expect([...files].sort()).toEqual(pieces.map((id) => `${id}.bin`).sort())
  })

  it('has only sound minis, within the face and size budgets', () => {
    let total = 0
    for (const file of files) {
      const buffer = read(file)
      const mini = decodeMini(buffer)
      expect(mini.colors.length, file).toBeLessThanOrEqual(MAX_MINI_FACES)
      expect(buffer.byteLength, file).toBeLessThanOrEqual(MAX_MINI_BYTES)
      total += buffer.byteLength
    }
    expect(total).toBeLessThanOrEqual(300 * 1024)
  })

  it('is only fetched for pieces that have one', () => {
    expect(pieceMiniUrl(Pieces.tree10)).toBe('/piece-minis/tr10.bin')
    for (const id of [Pieces.grass1, Pieces.startZone1, Pieces.glyphPower]) {
      expect(pieceMiniUrl(id)).toBeUndefined()
    }
  })

  it('uses the textured model above Low, but not for generic land', () => {
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'low')).toBe(false)
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'medium')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'high')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.grass1, 'low')).toBe(false)
    expect(shouldUseTexturedPieceModel(Pieces.grass1, 'medium')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.water3, 'high')).toBe(true)
    for (const id of [Pieces.generic1, Pieces.genericFluid1]) {
      expect(shouldUseTexturedPieceModel(id, 'high'), id).toBe(false)
    }
    expect(shouldUseTexturedPieceModel(Pieces.glyphPower, 'high')).toBe(false)
  })

  it('refuses broken files', () => {
    const good = encodeMini(
      [
        [0, 0, 0],
        [9, 0, 0],
        [0, 9, 0],
      ],
      [{ corners: [0, 1, 2], color: [1, 2, 3] }],
      0,
    )
    const decode = (bytes: Uint8Array) => () =>
      decodeMini(bytes.buffer as ArrayBuffer)
    expect(decode(good)).not.toThrow()
    expect(decode(good.slice(0, -1))).toThrow()
    expect(decode(new TextEncoder().encode('<!doctype html>'))).toThrow()
    const badCorner = good.slice()
    badCorner[19] = 3
    expect(decode(badCorner)).toThrow()
  })
})

describe('land minis', () => {
  const land = buildPickerGroups
    .filter(({ family }) => family.endsWith('-height terrain'))
    .flatMap(({ ids }) => ids)
  const make = (id: string) =>
    landMini(
      footprint(id, 0),
      svgColors[piecesSoFar[id].terrain] ?? '#888888',
      isFluidTerrainHex(piecesSoFar[id].terrain),
    )
  const height = (id: string) => {
    const { vertices } = make(id) as NonNullable<ReturnType<typeof make>>
    const ys = [...vertices].filter((_, i) => i % 3 === 1)
    // A 1-hex tile's corners are at radius 1, so this is in hex radii.
    return Math.max(...ys) - Math.min(...ys)
  }

  it('builds every land piece', () => {
    expect(land.length).toBeGreaterThan(0)
    for (const id of land) expect(make(id), id).toBeDefined()
  })

  it('makes half-height terrain half as thick', () => {
    expect(height(Pieces.water1) / height(Pieces.grass1)).toBeCloseTo(0.5)
    expect(height(Pieces.grass1)).toBeCloseTo(LAND_MINI_THICKNESS)
  })

  it('has no walls between the hexes of a piece', () => {
    // A top of 4 faces and a rim of 12 per hex, and 2 per outer edge.
    expect(make(Pieces.grass1)?.colors).toHaveLength(16 + 6 * 2)
    expect(make(Pieces.grass2)?.colors).toHaveLength(2 * 16 + 10 * 2)
  })

  it('reads the colors the app uses, and no others', () => {
    expect(parseColor('#ff8000')).toEqual([255, 128, 0])
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3])
    expect(parseColor('currentColor')).toBeUndefined()
    for (const color of Object.values(svgColors)) {
      expect(parseColor(color), color).toBeDefined()
    }
    expect(parseColor(hexTerrainColor.treeBase)).toBeDefined()
  })
})

/** A box, its faces turned outward. */
function box(color: Vec): Triangle[] {
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i): Vec => [i & 1, (i >> 1) & 1, (i >> 2) & 1],
  )
  return [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6],
  ].flatMap(([a, b, c, d]) =>
    [
      [a, b, c],
      [a, c, d],
    ].map((face) => ({
      points: face.map((i) => corners[i]) as Triangle['points'],
      color,
      twoSided: false,
    })),
  )
}

describe('baking a mini', () => {
  const source = { shape: box([0.5, 0.5, 0.5]), fine: box([0.5, 0.5, 0.5]) }

  it('gives the same file every time', () => {
    expect(bakeMini(source)).toEqual(bakeMini(source))
  })

  it('bakes the light in: the top is the brightest', () => {
    const mini = decodeMini(bakeMini(source).buffer as ArrayBuffer)
    const shades = mini.colors.map((color, i) => ({
      value: Number(/\d+/.exec(color)?.[0]),
      isTop: mini.normals[i * 3 + 1] > 0.9,
    }))
    const tops = shades.filter((s) => s.isTop).map((s) => s.value)
    const others = shades.filter((s) => !s.isTop).map((s) => s.value)
    expect(Math.min(...tops)).toBeGreaterThan(Math.max(...others))
    expect(mini.twoSided).toBe(0)
  })
})

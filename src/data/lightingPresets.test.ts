import { describe, expect, it } from 'vitest'
import { getContentBounds } from './contentBounds'
import {
  Pieces,
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
} from '../types'
import {
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { cubeToPixel } from '../utils/hex-utils'
import {
  DESKTOP_SHADOW_MAP_SIZE,
  getShadowCameraBounds,
  getShadowCameraBoundsFromContent,
  getShadowMapSize,
  LIGHTING_PRESETS,
  MIDDAY_LIGHTING,
  MOBILE_SHADOW_MAP_SIZE,
} from './lightingPresets'

const hex = (q: number, r: number, altitude = 0): BoardHex => ({
  q,
  r,
  s: -q - r,
  id: `${q},${r}`,
  altitude,
  pieceID: '',
  inventoryID: '',
  terrain: 'grass',
  pieceRotation: 0,
})

const makeBoard = (coordinates: Array<[number, number]>): BoardHexes =>
  Object.fromEntries(
    coordinates.map(([q, r]) => {
      const boardHex = hex(q, r)
      return [boardHex.id, boardHex]
    }),
  )

const boardPiece = (q: number, r: number): BoardPiece => ({
  uid: 'tall-piece',
  inventoryID: Pieces.tree415,
  altitude: 2,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
})

const hexagon = (radius: number) => {
  const coordinates: Array<[number, number]> = []
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = -radius; r <= radius; r += 1) {
      if (Math.abs(-q - r) <= radius) coordinates.push([q, r])
    }
  }
  return coordinates
}

const rectangle = (width: number, length: number) =>
  Array.from({ length }, (_, r) =>
    Array.from({ length: width }, (_, q): [number, number] => [q, r]),
  ).flat()

const dot = (a: number[], b: number[]) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe('lighting presets', () => {
  it.each([
    ['midday', [0.4, 1, 0.3], '#fff4df', 3, '#dcecff', '#4a3b2b', 0.8],
    ['morningEast', [1, 0.65, 0], '#ffd2a1', 2.4, '#dce8ff', '#514436', 0.9],
    ['eveningWest', [-1, 0.55, 0], '#ffb078', 2.4, '#d7e3f5', '#493b34', 0.8],
    ['overcast', [-0.2, 1, 0.2], '#e6efff', 1.2, '#eaf1f8', '#77736c', 1.2],
    ['studio', [-0.6, 1, 0.4], '#fff8ed', 2, '#dce8ff', '#383b43', 0.7],
  ] as const)(
    '%s uses its documented direction, key light, and fill',
    (preset, keyDirection, keyColor, keyIntensity, skyColor, groundColor, fillIntensity) => {
      expect(LIGHTING_PRESETS[preset]).toEqual({
        keyDirection,
        keyColor,
        keyIntensity,
        skyColor,
        groundColor,
        fillIntensity,
      })
    },
  )

  it('keeps Midday as the default preset', () => {
    expect(MIDDAY_LIGHTING).toEqual(LIGHTING_PRESETS.midday)
  })
})

describe('directional shadow camera bounds', () => {
  it.each([
    ['small rectangle', rectangle(3, 4), 1, 1],
    ['large rectangle', rectangle(40, 40), 30, 30],
    ['hexagon', hexagon(8), -8, 8],
  ])(
    'contains every table hex and the tallest piece on a %s map',
    (_name, coordinates, pieceQ, pieceR) => {
      const boardHexes = makeBoard(coordinates)
      const piece = boardPiece(pieceQ, pieceR)
      const bounds = getShadowCameraBounds(boardHexes, [piece])
      const pieceTop = (piece.altitude + 1 + 15) * HEXGRID_HEX_HEIGHT
      const points = Object.values(boardHexes).flatMap((boardHex) => {
        const { x, y: z } = cubeToPixel(boardHex)
        return [-HEXGRID_HEX_APOTHEM, HEXGRID_HEX_APOTHEM].flatMap((xOffset) =>
          [-HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS].map((zOffset) => [
            x + xOffset,
            0,
            z + zOffset,
          ]),
        )
      })
      const { x, y: z } = cubeToPixel(piece.pieceCoords)
      points.push(
        ...[-HEXGRID_HEX_APOTHEM, HEXGRID_HEX_APOTHEM].flatMap((xOffset) =>
          [-HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS].map((zOffset) => [
            x + xOffset,
            pieceTop,
            z + zOffset,
          ]),
        ),
      )
      const lightDistance = dot(
        [
          bounds.lightPosition[0] - bounds.center[0],
          bounds.lightPosition[1] - bounds.center[1],
          bounds.lightPosition[2] - bounds.center[2],
        ],
        bounds.towardLight,
      )

      for (const point of points) {
        const relative = [
          point[0] - bounds.center[0],
          point[1] - bounds.center[1],
          point[2] - bounds.center[2],
        ]
        const horizontal = dot(relative, bounds.cameraRight)
        const vertical = dot(relative, bounds.cameraUp)
        const depth = lightDistance - dot(relative, bounds.towardLight)

        expect(horizontal).toBeGreaterThanOrEqual(bounds.left)
        expect(horizontal).toBeLessThanOrEqual(bounds.right)
        expect(vertical).toBeGreaterThanOrEqual(bounds.bottom)
        expect(vertical).toBeLessThanOrEqual(bounds.top)
        expect(depth).toBeGreaterThanOrEqual(bounds.near)
        expect(depth).toBeLessThanOrEqual(bounds.far)
      }
    },
  )

  it('covers the content and where its shadows land, not the table size', () => {
    const content = getContentBounds([boardPiece(20, -8)])
    if (content.empty) throw new Error('Expected piece content bounds')
    const { min, max } = content.world
    const [dx, dy, dz] = LIGHTING_PRESETS.morningEast.keyDirection
    const bounds = getShadowCameraBoundsFromContent(content, [dx, dy, dz])
    const reach = max.y / dy
    for (const point of [
      [min.x, min.y, min.z],
      [max.x, max.y, max.z],
      [min.x - dx * reach, 0, min.z - dz * reach],
      [max.x - dx * reach, 0, max.z - dz * reach],
    ]) {
      const along = (axis: readonly number[]) =>
        point.reduce(
          (sum, value, i) => sum + (value - bounds.lightPosition[i]) * axis[i],
          0,
        )
      const depth = -along(bounds.towardLight)
      expect(depth).toBeGreaterThanOrEqual(bounds.near)
      expect(depth).toBeLessThanOrEqual(bounds.far)
    }
    expect(bounds.right - bounds.left).toBeLessThan(12)
  })

  it('has a finite shadow frustum for an empty map', () => {
    const bounds = getShadowCameraBoundsFromContent(getContentBounds([]))
    expect(Number.isFinite(bounds.left)).toBe(true)
    expect(Number.isFinite(bounds.right)).toBe(true)
    expect(bounds.right).toBeGreaterThan(bounds.left)
    expect(bounds.top).toBeGreaterThan(bounds.bottom)
  })

  it('uses a lower shadow resolution on small or low-end devices', () => {
    expect(getShadowMapSize(false)).toBe(DESKTOP_SHADOW_MAP_SIZE)
    expect(getShadowMapSize(true)).toBe(MOBILE_SHADOW_MAP_SIZE)
    expect(getShadowMapSize(false, 4)).toBe(MOBILE_SHADOW_MAP_SIZE)
    expect(getShadowMapSize(false, undefined, 4)).toBe(MOBILE_SHADOW_MAP_SIZE)
  })
})

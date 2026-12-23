import { describe, expect, it } from 'vitest'
import {
  hexUtilsGenHexagonGrid,
  hexUtilsGenRectangleGrid,
} from '../utils/hex-utils'
import { genBoardHexID, getBoardHex3DCoords } from '../utils/map-utils'
import {
  findNearestFittingTableHex,
  footprintTouchesTableEdge,
} from '../data/dragBoundary'

const edgeAndCornerDirections = [
  { q: 1, r: 0, s: -1 },
  { q: 0, r: 1, s: -1 },
  { q: -1, r: 1, s: 0 },
  { q: -1, r: 0, s: 1 },
  { q: 0, r: -1, s: 1 },
  { q: 1, r: -1, s: 0 },
  { q: 2, r: -1, s: -1 },
  { q: 1, r: 1, s: -2 },
  { q: -1, r: 2, s: -1 },
  { q: -2, r: 1, s: 1 },
  { q: -1, r: -1, s: 2 },
  { q: 1, r: -2, s: 1 },
]

const groupedFootprint = [
  { q: 0, r: 0, s: 0 },
  { q: 1, r: -1, s: 0 },
  { q: 2, r: -2, s: 0 },
  { q: -1, r: 1, s: 0 },
]

const mapCases = [
  {
    name: 'rectangle',
    coords: hexUtilsGenRectangleGrid(9, 9),
  },
  {
    name: 'hexagon',
    coords: hexUtilsGenHexagonGrid(5),
  },
]

describe('fixed-map drag boundary targets', () => {
  it.each(mapCases)(
    'finds a fitting multi-hex group target at each side and corner of a $name map',
    ({ coords }) => {
      const tableHexes = new Set(
        coords.map((hex) => genBoardHexID({ ...hex, altitude: 0 })),
      )
      const center = coords.reduce(
        (sum, hex) => ({
          q: sum.q + hex.q / coords.length,
          r: sum.r + hex.r / coords.length,
          s: sum.s + hex.s / coords.length,
        }),
        { q: 0, r: 0, s: 0 },
      )
      const isFitting = (origin: (typeof coords)[number]) =>
        groupedFootprint.every((offset) =>
          tableHexes.has(
            genBoardHexID({
              q: origin.q + offset.q,
              r: origin.r + offset.r,
              s: origin.s + offset.s,
              altitude: 0,
            }),
          ),
        )

      for (const direction of edgeAndCornerDirections) {
        const point = getBoardHex3DCoords({
          q: center.q + direction.q * 12,
          r: center.r + direction.r * 12,
          s: center.s + direction.s * 12,
          altitude: 0,
        })
        const held = findNearestFittingTableHex(tableHexes, point, isFitting)
        expect(held, JSON.stringify(direction)).not.toBeNull()
        expect(isFitting(held as (typeof coords)[number])).toBe(true)
      }
    },
  )

  it('recognizes when a multi-hex footprint touches the table edge', () => {
    const coords = hexUtilsGenRectangleGrid(5, 5)
    const tableHexes = new Set(
      coords.map((hex) => genBoardHexID({ ...hex, altitude: 0 })),
    )
    const boundaryHex = coords.find((hex) =>
      footprintTouchesTableEdge([hex], tableHexes),
    )
    const interiorHex = coords.find(
      (hex) => !footprintTouchesTableEdge([hex], tableHexes),
    )
    expect(boundaryHex).toBeDefined()
    expect(interiorHex).toBeDefined()
    expect(footprintTouchesTableEdge([boundaryHex!], tableHexes)).toBe(true)
    expect(footprintTouchesTableEdge([interiorHex!], tableHexes)).toBe(false)
  })
})

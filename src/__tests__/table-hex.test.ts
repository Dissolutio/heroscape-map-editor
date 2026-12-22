import { describe, expect, it } from 'vitest'
import type { HexMap } from '../types'
import { generateHexagon, generateRectangle } from '../utils/hex-gen'
import { genBoardHexID } from '../utils/map-utils'
import {
  getTableHex,
  INFINITE_MAP_COORDINATE_LIMIT,
  isWithinInfiniteMapCoordinateLimit,
} from '../data/tableHex'
import { mapTableHexes } from '../data/fitMapToPieces'

const hexMap = (shape: HexMap['shape']): HexMap => ({
  id: 'table-test',
  name: 'Table test',
  author: '',
  shape,
  length: 5,
  width: 7,
  originQ: -2,
  originR: 3,
})

describe('level-zero table hex lookup', () => {
  it('uses the generated rectangle cells without extending the map', () => {
    const map = hexMap('rectangle')
    const boardHexes = generateRectangle(
      map.length,
      map.width,
      map.originQ,
      map.originR,
    )
    const inside = { q: -2, r: 3, s: -1 }

    expect(getTableHex(map, boardHexes, inside)).toEqual(
      boardHexes[genBoardHexID({ ...inside, altitude: 0 })],
    )
    expect(
      getTableHex(map, boardHexes, { q: 20, r: 20, s: -40 }),
    ).toBeUndefined()
  })

  it('uses the generated hexagon cells without extending the map', () => {
    const map = hexMap('hexagon')
    const boardHexes = generateHexagon(
      Math.max(map.length, map.width) - 1,
      map.originQ,
      map.originR,
    )
    const inside = { q: -2, r: 3, s: -1 }

    expect(getTableHex(map, boardHexes, inside)).toEqual(
      boardHexes[genBoardHexID({ ...inside, altitude: 0 })],
    )
    expect(
      getTableHex(map, boardHexes, { q: 20, r: 20, s: -40 }),
    ).toBeUndefined()
  })

  it('synthesizes empty table hexes at signed infinite-map coordinates', () => {
    const map = hexMap('infinite')
    const boardHexes = {}
    const coords = { q: -17, r: 8, s: 9 }

    expect(getTableHex(map, boardHexes, coords)).toMatchObject({
      ...coords,
      altitude: 0,
      terrain: 'empty',
      pieceID: '',
      inventoryID: '',
      pieceRotation: 0,
      isCap: true,
    })
    expect(getTableHex(map, boardHexes, coords)?.id).toBe(
      genBoardHexID({ ...coords, altitude: 0 }),
    )
  })

  it('reuses an existing level-zero cell and refuses coordinates outside the limit', () => {
    const map = hexMap('infinite')
    const boardHexes = generateRectangle(1, 1)
    const existing =
      boardHexes[genBoardHexID({ q: 0, r: 0, s: 0, altitude: 0 })]

    expect(getTableHex(map, boardHexes, { q: 0, r: 0, s: 0 })).toBe(existing)
    expect(
      isWithinInfiniteMapCoordinateLimit({
        q: INFINITE_MAP_COORDINATE_LIMIT + 1,
        r: 0,
        s: -(INFINITE_MAP_COORDINATE_LIMIT + 1),
      }),
    ).toBe(false)
    expect(
      getTableHex(map, boardHexes, {
        q: INFINITE_MAP_COORDINATE_LIMIT + 1,
        r: 0,
        s: -(INFINITE_MAP_COORDINATE_LIMIT + 1),
      }),
    ).toBeUndefined()
  })

  it('uses a non-enumerable membership lookup for infinite map table IDs', () => {
    const tableHexes = mapTableHexes(hexMap('infinite'))

    expect(tableHexes.size).toBe(Number.POSITIVE_INFINITY)
    expect(
      tableHexes.has(genBoardHexID({ q: -3, r: 5, s: -2, altitude: 0 })),
    ).toBe(true)
    expect(
      tableHexes.has(
        genBoardHexID({
          q: INFINITE_MAP_COORDINATE_LIMIT + 1,
          r: 0,
          s: -(INFINITE_MAP_COORDINATE_LIMIT + 1),
          altitude: 0,
        }),
      ),
    ).toBe(false)
  })
})

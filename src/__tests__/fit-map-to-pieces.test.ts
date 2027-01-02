import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import {
  doesPieceFitOnMap,
  fitMapToPieces,
  mapTableHexes,
} from '../data/fitMapToPieces'
import {
  canShrinkMapWithoutDroppingPieces,
  getResizeMapOffset,
  resizeMap,
} from '../data/resizeMap'
import type { BoardPiece, HexMap } from '../types'
import {
  hexUtilsGenHexagonGrid,
  hexUtilsGenRectangleGrid,
} from '../utils/hex-utils'

const rectangleMap = (length = 3, width = 3): HexMap => ({
  id: 'fit-test',
  name: 'Fit test',
  author: '',
  version: 1,
  shape: 'rectangle',
  length,
  width,
})

const piece = (
  inventoryID: string,
  q: number,
  r: number,
  options: Partial<BoardPiece> = {},
): BoardPiece => ({
  uid: `${inventoryID}-${q}-${r}`,
  inventoryID,
  altitude: 0,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
  ...options,
})

describe('fitMapToPieces', () => {
  it.each(Array.from({ length: 40 }, (_, index) => index + 1))(
    'leaves an in-bounds hexagon of size %i unchanged',
    (size) => {
      const map = { ...rectangleMap(size, size), shape: 'hexagon' }
      const [coords] = hexUtilsGenHexagonGrid(size - 1)

      expect(fitMapToPieces(map, [piece('g1', coords.q, coords.r)])).toEqual({
        hexMap: map,
        changed: false,
      })
    },
  )

  it('keeps an already-fitting hexagon with a nonzero origin unchanged', () => {
    const map = {
      ...rectangleMap(9, 9),
      shape: 'hexagon' as const,
      originQ: 3,
      originR: -4,
    }
    const [anchor] = hexUtilsGenHexagonGrid(8, map.originQ, map.originR)
    if (!anchor) throw new Error('Expected the hexagon to have an anchor')

    expect(fitMapToPieces(map, [piece('g1', anchor.q, anchor.r)])).toEqual({
      hexMap: map,
      changed: false,
    })
  })

  it.each([
    [1, 1],
    [2, 4],
    [5, 10],
    [20, 40],
    [40, 20],
    [40, 40],
  ])('leaves an in-bounds rectangle %i by %i unchanged', (length, width) => {
    const map = rectangleMap(length, width)
    const [coords] = hexUtilsGenRectangleGrid(length, width)

    expect(fitMapToPieces(map, [piece('g1', coords.q, coords.r)])).toEqual({
      hexMap: map,
      changed: false,
    })
  })

  it('leaves pieces that are already on the map alone', () => {
    const map = rectangleMap()
    const pieces = [piece('g1', 1, 1)]

    expect(fitMapToPieces(map, pieces)).toEqual({ hexMap: map, changed: false })
  })

  it('preserves empty and padded rectangle extents when loading', () => {
    const map = {
      ...rectangleMap(8, 10),
      originQ: -3,
      originR: 1,
    }

    const empty = buildupJsonFileMap([], map)
    const populated = buildupJsonFileMap([piece('g1', 0, 4)], map)

    expect(empty.hexMap).toEqual(map)
    expect(empty.boardPieces).toEqual([])
    expect(mapTableHexes(empty.hexMap).size).toBe(80)
    expect(populated.hexMap).toEqual(map)
    expect(populated.boardPieces[0]?.pieceCoords).toEqual({
      q: 0,
      r: 4,
      s: -4,
    })
    expect(mapTableHexes(populated.hexMap)).toEqual(mapTableHexes(map))
  })

  it.each(['rectangle', 'hexagon'] as const)(
    'grows a %s map to fit an overhanging footprint',
    (shape) => {
      const map =
        shape === 'hexagon'
          ? { ...rectangleMap(2, 2), shape, length: 2, width: 2 }
          : rectangleMap(2, 2)
      const pieces = [piece('g2', 10, 10)]

      const result = fitMapToPieces(map, pieces)

      expect(result.changed).toBe(true)
      expect(result.hexMap.length).toBeGreaterThan(map.length)
      expect(result.hexMap.width).toBeGreaterThanOrEqual(map.width)
      expect(
        pieces.every((boardPiece) =>
          doesPieceFitOnMap(boardPiece, mapTableHexes(result.hexMap)),
        ),
      ).toBe(true)
    },
  )

  it('fits a tall piece by its table footprint, regardless of altitude', () => {
    const pieces = [piece('tr10', 20, 20, { altitude: 30 })]
    const result = fitMapToPieces(rectangleMap(), pieces)

    expect(result.changed).toBe(true)
    expect(doesPieceFitOnMap(pieces[0], mapTableHexes(result.hexMap))).toBe(
      true,
    )
  })

  it('does not grow for battlements and road walls on the outward rim', () => {
    const map = rectangleMap()
    const pieces = [piece('bt', 30, 30), piece('rw4', 30, 30)]

    expect(fitMapToPieces(map, pieces)).toEqual({ hexMap: map, changed: false })
  })

  it('includes rope ladders in map fitting', () => {
    const result = fitMapToPieces(rectangleMap(), [piece('rl', 8, 8)])

    expect(result.changed).toBe(true)
  })

  it('includes Laur add-ons that have no boardHexes representation', () => {
    const pieces = [piece('lwl', 30, 30, { altitude: 9 })]
    const result = fitMapToPieces(rectangleMap(), pieces)

    expect(result.changed).toBe(true)
    expect(doesPieceFitOnMap(pieces[0], mapTableHexes(result.hexMap))).toBe(
      true,
    )
  })

  it('grows around a rectangle footprint extending past its top and left edges', () => {
    const boardPiece = piece('g1', -2, -2)
    const result = fitMapToPieces(rectangleMap(), [boardPiece])

    expect(result.changed).toBe(true)
    expect(result.hexMap.originQ).toBeLessThan(0)
    expect(result.hexMap.originR).toBeLessThan(0)
    expect(doesPieceFitOnMap(boardPiece, mapTableHexes(result.hexMap))).toBe(
      true,
    )
  })

  it('expands a hexagon while keeping its previous table and piece coordinates', () => {
    const map = { ...rectangleMap(2, 2), shape: 'hexagon' }
    const originalTableHexes = mapTableHexes(map)
    const boardPiece = piece('g2', -3, -2)
    const result = fitMapToPieces(map, [boardPiece])
    const expandedTableHexes = mapTableHexes(result.hexMap)

    expect(result.changed).toBe(true)
    expect(
      [...originalTableHexes].every((id) => expandedTableHexes.has(id)),
    ).toBe(true)
    expect(doesPieceFitOnMap(boardPiece, expandedTableHexes)).toBe(true)
    expect(boardPiece.pieceCoords).toEqual({ q: -3, r: -2, s: 5 })
  })

  it('keeps every piece coordinate unchanged when the map grows', () => {
    const pieces = [piece('g2', 2, 2), piece('lwl', 25, 25, { altitude: 9 })]
    const before = structuredClone(pieces)
    const result = fitMapToPieces(rectangleMap(), pieces)

    expect(result.changed).toBe(true)
    expect(pieces).toEqual(before)
    expect(pieces.map(({ pieceCoords }) => pieceCoords)).toEqual(
      before.map(({ pieceCoords }) => pieceCoords),
    )
    expect(
      pieces.every((boardPiece) =>
        doesPieceFitOnMap(boardPiece, mapTableHexes(result.hexMap)),
      ),
    ).toBe(true)
  })

  it('is idempotent', () => {
    const first = fitMapToPieces(rectangleMap(), [piece('g2', 20, 20)])
    const second = fitMapToPieces(first.hexMap, [piece('g2', 20, 20)])

    expect(first.changed).toBe(true)
    expect(second).toEqual({ hexMap: first.hexMap, changed: false })
  })

  it('never mutates its inputs', () => {
    const map = Object.freeze(rectangleMap())
    const pieces = Object.freeze([Object.freeze(piece('g2', 30, 30))])
    const mapBefore = structuredClone(map)
    const piecesBefore = structuredClone(pieces)

    fitMapToPieces(map, pieces)

    expect(map).toEqual(mapBefore)
    expect(pieces).toEqual(piecesBefore)
  })
})

describe('resizeMap control behavior', () => {
  it('only shrinks rectangles when no piece footprint occupies the removed edge', () => {
    const map = rectangleMap()

    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('g1', 0, 1)], 'length'),
    ).toBe(true)
    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('g1', 0, 2)], 'length'),
    ).toBe(false)
    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('g1', 1, 2)], 'width'),
    ).toBe(false)
    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('bt', 1, 2)], 'length'),
    ).toBe(false)
  })

  it('checks multi-hex footprints and keeps hexagon origins stable on shrink', () => {
    const map = {
      ...rectangleMap(4, 4),
      shape: 'hexagon',
      originQ: 4,
      originR: 6,
    }

    const g2 = piece('g2', 8, 9)
    const resizedG2 = resizeMap(map, [g2], 'width', -1)
    const resizedTableHexes = mapTableHexes(resizedG2.hexMap)
    expect(resizedG2.boardPieces[0]?.pieceCoords).toEqual({
      q: 7,
      r: 8,
      s: -15,
    })
    expect(doesPieceFitOnMap(piece('g1', 7, 8), resizedTableHexes)).toBe(true)
    expect(doesPieceFitOnMap(piece('g2', 7, 8), resizedTableHexes)).toBe(false)
    expect(canShrinkMapWithoutDroppingPieces(map, [g2], 'width')).toBe(false)
    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('g1', 6, 9)], 'length'),
    ).toBe(true)
    expect(
      canShrinkMapWithoutDroppingPieces(map, [piece('g1', 9, 6)], 'length'),
    ).toBe(false)

    const resized = resizeMap(map, [piece('g1', 6, 9)], 'length', -1)
    expect(resized.hexMap).toMatchObject({
      length: 3,
      width: 3,
      originQ: 4,
      originR: 6,
    })
    expect(resized.boardPieces[0]?.pieceCoords).toEqual({ q: 5, r: 8, s: -13 })
  })

  it('adds rectangle length without moving pieces', () => {
    const map = rectangleMap(3, 5)
    const pieces = [piece('g1', 1, 2)]
    const resized = resizeMap(map, pieces, 'length', 1)

    expect(resized.hexMap).toMatchObject({ length: 4, width: 5 })
    expect(resized.boardPieces).toEqual(pieces)
    expect(getResizeMapOffset(map, 1)).toEqual({ q: 0, r: 0 })
  })

  it('adds rectangle width without moving pieces', () => {
    const map = rectangleMap(3, 5)
    const pieces = [piece('g1', 1, 2)]
    const resized = resizeMap(map, pieces, 'width', 1)

    expect(resized.hexMap).toMatchObject({ length: 3, width: 6 })
    expect(resized.boardPieces).toEqual(pieces)
  })

  it.each([
    ['length', 1, { q: 3, r: 4, s: -7 }],
    ['width', 1, { q: 3, r: 4, s: -7 }],
    ['length', -1, { q: 1, r: 2, s: -3 }],
    ['width', -1, { q: 1, r: 2, s: -3 }],
  ] as const)(
    'resizes a hexagon %s by %s ring and shifts each piece by %j',
    (dimension, delta, expectedCoords) => {
      const map = { ...rectangleMap(4, 4), shape: 'hexagon' }
      const pieces = [piece('g1', 2, 3)]
      const resized = resizeMap(map, pieces, dimension, delta)

      expect(resized.hexMap.length).toBe(4 + delta)
      expect(resized.hexMap.width).toBe(4 + delta)
      expect(resized.boardPieces[0]?.pieceCoords).toEqual(expectedCoords)
      expect(getResizeMapOffset(map, delta)).toEqual(
        delta === 1 ? { q: 1, r: 1 } : { q: -1, r: -1 },
      )
    },
  )
})

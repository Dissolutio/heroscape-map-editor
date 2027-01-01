import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import {
  getRotateAllPiecesPivot,
  rotateAllPieces,
} from '../data/rotateAllPieces'
import { transformSymmetryGuideCenter } from '../data/symmetryGuide'
import {
  getPieceEdgeId,
  getPieceFeatureIds,
  pieceTopologyDeclarations,
} from '../data/hexGrid/pieceFeatures'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { Pieces } from '../types'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'
import { normalizeBoardPieces } from '../utils/map-utils'
import { hexUtilsOddRToCube } from '../utils/hex-utils'

const at = (q: number, r: number): CubeCoordinate => ({
  q,
  r,
  s: -q - r,
})

const piece = (
  uid: string,
  inventoryID: string,
  q: number,
  r: number,
  rotation = 0,
  altitude = 0,
): BoardPiece => ({
  uid,
  inventoryID,
  pieceCoords: at(q, r),
  rotation,
  altitude,
})

function map(shape: HexMap['shape']): HexMap {
  return {
    id: 'rotate',
    name: 'Rotate',
    author: '',
    version: 1,
    shape,
    length: shape === 'hexagon' ? 13 : 12,
    width: shape === 'hexagon' ? 13 : 12,
  }
}

function translatedPosition(
  first: CubeCoordinate,
  second: CubeCoordinate,
): CubeCoordinate {
  return {
    q: second.q - first.q,
    r: second.r - first.r,
    s: second.s - first.s,
  }
}

describe('rotateAllPieces', () => {
  it('exposes the pivot used to turn the symmetry center with the map', () => {
    const hexMap = map('hexagon')
    const pieces = [piece('grass', Pieces.grass1, 2, 3)]
    const pivot = getRotateAllPiecesPivot(hexMap, pieces)
    const center = { q: 0.5, r: 0 }

    expect(rotateAllPieces(1, pieces, hexMap).ok).toBe(true)
    expect(
      transformSymmetryGuideCenter(center, 'halfTurn', {
        kind: 'rotate',
        pivot,
        direction: 1,
      }),
    ).toEqual({
      q: pivot.q - (center.r - pivot.r),
      r: pivot.r + center.q - pivot.q + center.r - pivot.r,
    })
  })

  it.each(['hexagon', 'rectangle', 'infinite'] as const)(
    'six turns return every piece and marker for a %s map',
    (shape) => {
      const hexMap = {
        ...map(shape),
        objectiveMarkers: [
          {
            uid: 'marker',
            anchor: { ...at(4, 4), altitude: 2 },
            size: 2 as const,
            rotation: 2 as const,
            style: 'black' as const,
            content: { kind: 'number' as const, value: 1 },
          },
        ],
      }
      const boardPieces = [
        piece('a', 'g1', 4, 4, 2, 1),
        piece('b', 'r1', 5, 4, 5, 2),
      ]
      let currentPieces = boardPieces
      let currentMap: HexMap = hexMap

      for (let turn = 0; turn < 6; turn += 1) {
        const result = rotateAllPieces(1, currentPieces, currentMap)
        expect(result.ok).toBe(true)
        if (!result.ok) return
        currentPieces = result.boardPieces
        currentMap = result.hexMap
      }

      expect(currentPieces.map(({ rotation }) => rotation)).toEqual(
        boardPieces.map(({ rotation }) => rotation),
      )
      expect(currentMap.objectiveMarkers?.[0]).toMatchObject({
        uid: 'marker',
        size: 2,
        rotation: 2,
        anchor: { altitude: 2 },
      })
      if (shape === 'hexagon') {
        expect(currentPieces).toEqual(boardPieces)
        expect(currentMap).toEqual(hexMap)
        return
      }

      const offset = translatedPosition(
        boardPieces[0].pieceCoords,
        currentPieces[0].pieceCoords,
      )
      for (const [index, original] of boardPieces.entries()) {
        expect(
          translatedPosition(
            original.pieceCoords,
            currentPieces[index].pieceCoords,
          ),
        ).toEqual(offset)
      }
      const originalMarker = hexMap.objectiveMarkers?.[0]
      const currentMarker = currentMap.objectiveMarkers?.[0]
      expect(originalMarker).toBeDefined()
      expect(currentMarker).toBeDefined()
      if (!originalMarker || !currentMarker) return
      expect(
        translatedPosition(originalMarker.anchor, currentMarker.anchor),
      ).toEqual(offset)
      expect(currentMarker.rotation).toBe(originalMarker.rotation)
    },
  )

  it.each(['hexagon', 'rectangle', 'infinite'] as const)(
    'a left turn followed by a right turn cancels on a %s map',
    (shape) => {
      const hexMap = {
        ...map(shape),
        objectiveMarkers: [
          {
            uid: 'marker',
            anchor: { ...at(4, 4), altitude: 1 },
            size: 2 as const,
            rotation: 5 as const,
            style: 'white' as const,
            content: { kind: 'text' as const, value: 'A' },
          },
        ],
      }
      const boardPieces = [
        piece('a', 'g1', 4, 4, 0, 1),
        piece('b', 'r1', 5, 4, 3, 2),
      ]
      const left = rotateAllPieces(-1, boardPieces, hexMap)
      expect(left.ok).toBe(true)
      if (!left.ok) return
      const right = rotateAllPieces(1, left.boardPieces, left.hexMap)
      expect(right.ok).toBe(true)
      if (!right.ok) return

      expect(right.boardPieces.map(({ rotation }) => rotation)).toEqual(
        boardPieces.map(({ rotation }) => rotation),
      )
      expect(right.hexMap.objectiveMarkers?.[0]?.rotation).toBe(5)
      if (shape === 'hexagon') {
        expect(right.boardPieces).toEqual(boardPieces)
        expect(right.hexMap).toEqual(hexMap)
        return
      }
      const offset = translatedPosition(
        boardPieces[0].pieceCoords,
        right.boardPieces[0].pieceCoords,
      )
      for (const [index, original] of boardPieces.entries()) {
        expect(
          translatedPosition(
            original.pieceCoords,
            right.boardPieces[index].pieceCoords,
          ),
        ).toEqual(offset)
      }
      const originalMarker = hexMap.objectiveMarkers?.[0]
      const rotatedMarker = right.hexMap.objectiveMarkers?.[0]
      if (!originalMarker || !rotatedMarker) throw new Error('Missing marker')
      expect(
        translatedPosition(originalMarker.anchor, rotatedMarker.anchor),
      ).toEqual(offset)
    },
  )

  it('refuses a rectangle that would exceed the maximum dimension', () => {
    const hexMap = { ...map('rectangle'), length: 40, width: 40 }
    expect(
      rotateAllPieces(
        1,
        [piece('a', 'g1', 0, 0), piece('b', 'g1', 0, 80)],
        hexMap,
      ),
    ).toEqual({ ok: false, reason: 'too-large' })
  })

  it('refuses an infinite-map turn past the coordinate limit', () => {
    const hexMap = map('infinite')
    expect(
      rotateAllPieces(
        -1,
        [piece('a', 'g1', 100_000, 0), piece('b', 'g1', 99_999, 1)],
        hexMap,
      ),
    ).toEqual({ ok: false, reason: 'coordinate-limit' })
  })

  it.each([
    Pieces.battlement,
    Pieces.fortressBanner,
    Pieces.roadWall,
    Pieces.ropeLadder,
  ])('turns the edge of %s with its piece', (inventoryID) => {
    const hexMap = map('infinite')
    const result = rotateAllPieces(
      1,
      [piece('edge', inventoryID, 10, 10, 2)],
      hexMap,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(getPieceEdgeId(result.boardPieces[0])).not.toBeNull()
  })

  it('keeps rectangle whitespace at the smallest original margin', () => {
    const hexMap = {
      ...map('rectangle'),
      length: 10,
      width: 10,
      objectiveMarkers: [],
    }
    const anchor = hexUtilsOddRToCube(3, 3)
    const boardPieces = [piece('a', 'g1', anchor.q, anchor.r)]
    const result = rotateAllPieces(1, boardPieces, hexMap)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    const coords = result.boardPieces.map(({ pieceCoords }) => pieceCoords)
    const minR = Math.min(...coords.map(({ r }) => r))
    const maxR = Math.max(...coords.map(({ r }) => r))
    const minCol = Math.min(...coords.map(({ q, r }) => q + Math.floor(r / 2)))
    const maxCol = Math.max(...coords.map(({ q, r }) => q + Math.floor(r / 2)))
    expect(minR - (result.hexMap.originR ?? 0)).toBe(3)
    expect((result.hexMap.originR ?? 0) + result.hexMap.length - 1 - maxR).toBe(
      3,
    )
    expect(minCol - (result.hexMap.originQ ?? 0)).toBe(3)
    expect(
      (result.hexMap.originQ ?? 0) + result.hexMap.width - 1 - maxCol,
    ).toBe(3)
  })

  it('preserves piece count and conflicts on a sample Laur map', () => {
    const sample = JSON.parse(
      readFileSync(
        new URL(
          '../../public/json-maps/Web_4_Library_of_Laur.json',
          import.meta.url,
        ),
        'utf8',
      ),
    ) as { hexMap: HexMap; boardPieces: Record<string, string> }
    const boardPieces = normalizeBoardPieces(Object.keys(sample.boardPieces))
    const result = rotateAllPieces(1, boardPieces, sample.hexMap)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.boardPieces).toHaveLength(boardPieces.length)
    const rebuilt = buildupJsonFileMap(result.boardPieces, result.hexMap)
    expect(rebuilt.droppedPieces).toEqual([])
    expect(rebuilt.boardPieces).toHaveLength(boardPieces.length)
    expect(computeConflictedPieceUIDs(rebuilt.boardPieces).sort()).toEqual(
      computeConflictedPieceUIDs(boardPieces).sort(),
    )
  })

  // Every kind of edge or corner piece, at all its rotations. Short walls and
  // ruins stand on an edge, but only some other pieces carry an edge id.
  it.each(Object.keys(pieceTopologyDeclarations))(
    'turns %s with the map',
    (inventoryID) => {
      for (let step = 0; step < 12; step += 1) {
        const added = piece('added', inventoryID, 5, 4, step / 2, 1)
        if (!getPieceFeatureIds(added)) continue
        const before = [
          piece('land', Pieces.grass7, 5, 4),
          piece('pillar', Pieces.laurWallSquarePillar, 5, 4, 0, 1),
          ...(inventoryID === Pieces.laurWallSquarePillar ? [] : [added]),
        ]
        let hexMap = map('infinite')
        let boardPieces = before
        const problems = (pieces: BoardPiece[]) => {
          const built = buildupJsonFileMap(pieces, hexMap)
          return {
            conflicted: computeConflictedPieceUIDs(built.boardPieces).sort(),
            unsupported: getUnsupportedPieceUIDs(built).sort(),
          }
        }
        const problemsBefore = problems(before)
        for (let turn = 0; turn < 6; turn += 1) {
          const result = rotateAllPieces(1, boardPieces, hexMap)
          if (!result.ok) throw new Error(result.reason)
          ;({ boardPieces, hexMap } = result)
          expect(problems(boardPieces)).toEqual(problemsBefore)
        }
        const features = (pieces: BoardPiece[]) =>
          getPieceFeatureIds(pieces[pieces.length - 1])?.featureIds.length
        expect(features(boardPieces)).toEqual(features(before))
        expect(boardPieces.map(({ rotation }) => rotation)).toEqual(
          before.map(({ rotation }) => rotation),
        )
      }
    },
  )
})

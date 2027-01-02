import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { canShiftPieces, shiftAllPieces } from '../data/shiftAllPieces'
import { INFINITE_MAP_COORDINATE_LIMIT } from '../data/tableHex'
import type { BoardPiece, HexMap } from '../types'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { hexUtilsCubeToOddR, hexUtilsOddRToCube } from '../utils/hex-utils'

const EAST = 0
const WEST = 3

const hexMap: HexMap = {
  id: 'shift',
  name: 'Shift',
  author: '',
  shape: 'rectangle',
  length: 8,
  width: 8,
}

function piece(uid: string, x: number, y: number, inventoryID = 'g1') {
  return {
    uid,
    inventoryID,
    altitude: 0,
    rotation: 0,
    pieceCoords: hexUtilsOddRToCube(x, y),
  } satisfies BoardPiece
}

function marker(x: number, y: number): ObjectiveMarker {
  return {
    uid: 'm1',
    anchor: { ...hexUtilsOddRToCube(x, y), altitude: 1 },
    size: 1,
    rotation: 0,
    style: 'black',
    content: { kind: 'number', value: 1 },
  }
}

function board(boardPieces: BoardPiece[]) {
  return buildupJsonFileMap(boardPieces, hexMap).boardHexes
}

describe('shiftAllPieces', () => {
  it('checks selected piece shifts against the current map', () => {
    const edge = piece('edge', 0, 3)
    const inside = piece('inside', 4, 3)
    const hexes = board([edge, inside])

    expect(canShiftPieces(WEST, [edge], hexes)).toBe(false)
    expect(canShiftPieces(WEST, [inside], hexes)).toBe(true)
  })

  it('moves every piece and objective marker one hex', () => {
    const pieces = [piece('a', 2, 2), piece('b', 3, 4)]
    const result = shiftAllPieces(EAST, pieces, board(pieces), [marker(2, 2)])
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.boardPieces.map((p) => p.pieceCoords)).toEqual([
      hexUtilsOddRToCube(3, 2),
      hexUtilsOddRToCube(4, 4),
    ])
    expect(result.objectiveMarkers[0].anchor).toMatchObject({
      ...hexUtilsOddRToCube(3, 2),
      altitude: 1,
    })
  })

  it('shifts pieces and markers on an infinite map without pre-made hexes', () => {
    const infiniteMap = { ...hexMap, shape: 'infinite' as const }
    const pieces = [piece('far', 20_000, -10_000)]
    const result = shiftAllPieces(
      EAST,
      pieces,
      {},
      [marker(20_000, -10_000)],
      infiniteMap,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.boardPieces[0].pieceCoords).toEqual(
      hexUtilsOddRToCube(20_001, -10_000),
    )
    expect(result.objectiveMarkers[0].anchor).toMatchObject({
      ...hexUtilsOddRToCube(20_001, -10_000),
      altitude: 1,
    })
  })

  it('refuses an infinite-map shift beyond the safe coordinate limit', () => {
    const infiniteMap = { ...hexMap, shape: 'infinite' as const }
    const edge = piece('edge', INFINITE_MAP_COORDINATE_LIMIT, 0)

    expect(shiftAllPieces(EAST, [edge], {}, [], infiniteMap)).toEqual({
      ok: false,
    })
  })

  it('refuses when a piece would leave the map, and moves nothing', () => {
    const pieces = [piece('edge', 0, 3), piece('inside', 4, 3)]
    expect(shiftAllPieces(WEST, pieces, board(pieces))).toEqual({ ok: false })
  })

  it('stops a multi-hex tile when its outermost hex reaches the edge', () => {
    let pieces: BoardPiece[] = [piece('seven', 5, 3, 'g7')]
    const hexes = board(pieces)
    for (let step = 0; step < 10; step++) {
      const result = shiftAllPieces(WEST, pieces, hexes)
      if (!result.ok) break
      pieces = result.boardPieces
    }
    const footprint = getPieceTemplateCoords({
      clickedHex: pieces[0].pieceCoords,
      rotation: 0,
      template: '7',
      isVsTile: false,
    }).map((hex) => hexUtilsCubeToOddR(hex).x)
    // Refused only once the tile's west edge sits on the map's first column.
    expect(Math.min(...footprint)).toBe(0)
  })

  it('refuses when an objective marker would leave the map', () => {
    const pieces = [piece('inside', 4, 3)]
    expect(shiftAllPieces(WEST, pieces, board(pieces), [marker(0, 3)])).toEqual(
      { ok: false },
    )
  })

  it('a shift and its opposite return every piece to where it was', () => {
    const pieces = [piece('a', 1, 1), piece('b', 6, 6)]
    const hexes = board(pieces)
    const east = shiftAllPieces(EAST, pieces, hexes)
    expect(east.ok).toBe(true)
    if (!east.ok) return
    const back = shiftAllPieces(WEST, east.boardPieces, hexes)
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.boardPieces).toEqual(pieces)
  })
})

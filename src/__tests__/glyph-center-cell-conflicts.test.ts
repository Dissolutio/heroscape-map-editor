import { describe, expect, it } from 'vitest'
import { getOverlayCellConflicts } from '../data/overlayCellConflicts'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import { getPlacementPreviewState } from '../data/placementPreview'
import { piecesSoFar } from '../data/pieces'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import type { BoardPiece, CubeCoordinate } from '../types'
import { HexTerrain, Pieces } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { makeTable, place, withGrassFloor, type Board } from './helpers/board'

const floor = withGrassFloor(makeTable())
const origin = floor.center

const boardPiece = (
  uid: string,
  inventoryID: string,
  pieceCoords: CubeCoordinate,
  altitude = 1,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, pieceCoords, altitude, rotation })

const placePiece = (
  board: Board,
  inventoryID: string,
  at: CubeCoordinate,
  altitude: number,
  uid: string,
) =>
  place({
    board,
    pieceID: inventoryID,
    at,
    altitude,
    uid,
    permissive: true,
  })

const conflictInBothOrders = (
  inventoryID: string,
  coords = origin,
  glyphAltitude = 1,
  pieceAltitude = 1,
) => {
  const glyphFirst = placePiece(
    floor,
    Pieces.glyphPower,
    coords,
    glyphAltitude,
    'glyph',
  )
  const pieceAfterGlyph = placePiece(
    glyphFirst.board,
    inventoryID,
    coords,
    pieceAltitude,
    'other',
  )
  const pieceFirst = placePiece(
    floor,
    inventoryID,
    coords,
    pieceAltitude,
    'other',
  )
  const glyphAfterPiece = placePiece(
    pieceFirst.board,
    Pieces.glyphPower,
    coords,
    glyphAltitude,
    'glyph',
  )
  return {
    pieceConflictsWithGlyph: pieceAfterGlyph.displacedUIDs.includes('glyph'),
    glyphConflictsWithPiece: glyphAfterPiece.displacedUIDs.includes('other'),
  }
}

const centerObstacleTerrains = new Set<string>([
  HexTerrain.tree,
  HexTerrain.snowTree,
  HexTerrain.palm,
  HexTerrain.brush,
  HexTerrain.outcrop,
  HexTerrain.lavaRockOutcrop,
  HexTerrain.toxicOutcrop,
])

const centerObstacleIDs = Object.values(piecesSoFar)
  .filter(
    ({ isObstaclePiece, terrain }) =>
      isObstaclePiece && centerObstacleTerrains.has(terrain),
  )
  .map(({ id }) => id)

describe('glyph center-cell conflicts', () => {
  it.each([Pieces.shipWall, Pieces.shipBow])(
    'conflicts mutually with the Ship Wall/Bow origin, auxiliary hexes and vertical obstruction (%s)',
    (inventoryID) => {
      const ship = boardPiece('other', inventoryID, origin)
      const centerCells = getPieceFootprintCells(
        ship,
        floor.boardHexes,
        floor.boardPieces,
      ).filter(({ cell }) => cell.startsWith('hex:'))
      const originCell = centerCells.find(({ hexes }) =>
        hexes.some(
          (hex) =>
            hex.q === origin.q && hex.r === origin.r && hex.s === origin.s,
        ),
      )
      const auxiliaryCell = centerCells.find(({ hexes }) =>
        hexes.some(
          (hex) =>
            hex.q !== origin.q || hex.r !== origin.r || hex.s !== origin.s,
        ),
      )
      expect(originCell).toBeDefined()
      expect(auxiliaryCell).toBeDefined()
      if (!originCell || !auxiliaryCell) return

      const auxiliaryHex = auxiliaryCell.hexes.find(
        (hex) => hex.q !== origin.q || hex.r !== origin.r || hex.s !== origin.s,
      )
      if (!auxiliaryHex) throw new Error('Expected an auxiliary ship hex')
      expect(conflictInBothOrders(inventoryID)).toEqual({
        pieceConflictsWithGlyph: true,
        glyphConflictsWithPiece: true,
      })
      expect(conflictInBothOrders(inventoryID, auxiliaryHex)).toEqual({
        pieceConflictsWithGlyph: true,
        glyphConflictsWithPiece: true,
      })

      const verticalGlyphAltitude = originCell.bottom + 2
      expect(verticalGlyphAltitude).toBeLessThan(originCell.top)
      expect(
        conflictInBothOrders(inventoryID, origin, verticalGlyphAltitude),
      ).toEqual({
        pieceConflictsWithGlyph: true,
        glyphConflictsWithPiece: true,
      })
    },
  )

  it.each(centerObstacleIDs)(
    'conflicts mutually with center-filling obstacle %s',
    (inventoryID) => {
      expect(conflictInBothOrders(inventoryID)).toEqual({
        pieceConflictsWithGlyph: true,
        glyphConflictsWithPiece: true,
      })
    },
  )

  it.each([
    Pieces.ruins2,
    Pieces.ruins3,
    Pieces.fortifiedWall,
    Pieces.battlement,
    Pieces.roadWall,
    Pieces.ropeLadder,
    Pieces.laurWallShort,
    Pieces.laurWallShortStackable,
    Pieces.laurWallLong,
    Pieces.laurWallLongStackable,
    Pieces.laurWallArch,
    Pieces.laurWallRuin1,
    Pieces.laurWallRuin2,
    Pieces.laurWallRuin3,
  ])('does not conflict mutually with edge or land-blocking piece %s', (id) => {
    expect(conflictInBothOrders(id)).toEqual({
      pieceConflictsWithGlyph: false,
      glyphConflictsWithPiece: false,
    })
  })

  it('marks two glyphs in one space red and does not conflict with land below', () => {
    const glyphs = [
      boardPiece('power', Pieces.glyphPower, origin),
      boardPiece('treasure', Pieces.glyphTreasure, origin),
    ]
    const [powerGlyph] = glyphs
    if (!powerGlyph) throw new Error('Expected a glyph fixture')
    expect(
      getOverlayCellConflicts({
        boardPieces: [...floor.boardPieces, ...glyphs],
        boardHexes: floor.boardHexes,
      }),
    ).toEqual(['power', 'treasure'])
    expect(
      getOverlayCellConflicts({
        boardPieces: [...floor.boardPieces, powerGlyph],
        boardHexes: floor.boardHexes,
      }),
    ).toEqual([])
  })

  it('marks start zones under center-filling obstacles and glyphs conflicted', () => {
    const glyph = boardPiece('glyph', Pieces.glyphPower, origin)
    const zone = boardPiece('zone', Pieces.startZone1, origin)
    expect(
      computeConflictedPieceUIDs([...floor.boardPieces, glyph, zone]),
    ).toEqual(['zone', 'glyph'])

    const tree = placePiece(floor, Pieces.tree10, origin, 1, 'tree')
    expect(
      computeConflictedPieceUIDs([
        ...tree.board.boardPieces,
        boardPiece('zone', Pieces.startZone1, origin),
      ]).sort(),
    ).toEqual(['tree', 'zone'])
  })

  it('keeps start zones clear beside Ruins 2', () => {
    const ruin = placePiece(floor, Pieces.ruins2, origin, 1, 'ruin')
    expect(
      computeConflictedPieceUIDs([
        ...ruin.board.boardPieces,
        boardPiece('zone', Pieces.startZone1, origin),
      ]),
    ).toEqual([])
  })

  it('applies the same mutual center-cell rules to objective markers', () => {
    const marker = {
      uid: 'marker',
      anchor: { ...origin, altitude: 1 },
      size: 1 as const,
      rotation: 0 as const,
      style: 'black' as const,
      content: { kind: 'number' as const, value: 1 },
    }
    const glyph = boardPiece('glyph', Pieces.glyphPower, origin)
    expect(
      getOverlayCellConflicts({
        boardPieces: [...floor.boardPieces, glyph],
        boardHexes: floor.boardHexes,
        objectiveMarkers: [marker],
      }).sort(),
    ).toEqual(['glyph', 'marker'])
    expect(
      getOverlayCellConflicts({
        boardPieces: floor.boardPieces,
        boardHexes: floor.boardHexes,
        objectiveMarkers: [marker, { ...marker, uid: 'other-marker' }],
      }),
    ).toEqual(['marker', 'other-marker'])

    const tree = placePiece(floor, Pieces.tree10, origin, 1, 'tree')
    expect(
      getOverlayCellConflicts({
        boardPieces: tree.board.boardPieces,
        boardHexes: tree.board.boardHexes,
        objectiveMarkers: [marker],
      }).sort(),
    ).toEqual([])
    const markerOnTreeAnchor = {
      ...marker,
      anchor: { ...marker.anchor, altitude: 2 },
    }
    const markerOnTree = getObjectiveMarkerPlacementStatus({
      marker: markerOnTreeAnchor,
      boardHexes: tree.board.boardHexes,
      mapHexIDs: new Set(
        Object.values(tree.board.boardHexes)
          .filter(({ altitude }) => altitude === 0)
          .map(({ q, r, s }) => genBoardHexID({ q, r, s, altitude: 0 })),
      ),
      markers: [],
      boardPieces: tree.board.boardPieces,
    })
    expect(markerOnTree.status).toBe('ok')
    const ruin = placePiece(floor, Pieces.ruins2, origin, 1, 'ruin')
    expect(
      getOverlayCellConflicts({
        boardPieces: ruin.board.boardPieces,
        boardHexes: ruin.board.boardHexes,
        objectiveMarkers: [marker],
      }),
    ).toEqual([])
    expect(
      getOverlayCellConflicts({
        boardPieces: tree.board.boardPieces,
        boardHexes: tree.board.boardHexes,
        objectiveMarkers: [marker],
        followLand: false,
      }),
    ).toEqual([])
    expect(
      getOverlayCellConflicts({
        boardPieces: [...floor.boardPieces, glyph],
        boardHexes: floor.boardHexes,
        objectiveMarkers: [marker],
        followLand: false,
      }),
    ).toEqual([])
  })

  it('allows a glyph on an open Marvel Ruin upper-floor hex', () => {
    const marvel = placePiece(floor, Pieces.marvel, origin, 1, 'marvel')
    const glyph = place({
      board: marvel.board,
      pieceID: Pieces.glyphPower,
      at: origin,
      altitude: 2,
      uid: 'glyph',
    })

    expect(glyph.error).toBeUndefined()
    expect(
      getOverlayCellConflicts({
        boardPieces: glyph.board.boardPieces,
        boardHexes: glyph.board.boardHexes,
      }),
    ).toEqual([])
  })

  it('requires a supported surface for hand placement', () => {
    const table = makeTable()
    const result = place({
      board: table,
      pieceID: Pieces.glyphPower,
      at: origin,
      altitude: 0,
    })

    expect(result.error?.message).toBe(
      'Glyphs need a land cap or Marvel Ruin floor',
    )
    expect(result.board.boardPieces).toEqual([])
    const pointerHex =
      table.boardHexes[genBoardHexID({ ...origin, altitude: 0 })]
    const glyph = piecesSoFar[Pieces.glyphPower]
    if (!pointerHex || !glyph) throw new Error('Expected glyph test fixtures')
    expect(
      getPlacementPreviewState(glyph, pointerHex, 0, table).evaluation.status,
    ).toBe('blocked')
  })
})

import { describe, expect, it } from 'vitest'
import { floatOverlaysWithChangedLand } from '../data/floatingOverlays'
import { applyPieceMoves } from '../data/movePieces'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { piecesSoFar } from '../data/pieces'
import {
  computeConflictedPieceUIDs,
  rebuildBoardStateFromPieces,
} from '../data/rebuildBoardState'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { HexTerrain, Pieces, type BoardPiece } from '../types'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { genBoardHexID, normalizeBoardPieces } from '../utils/map-utils'

const center = { q: 0, r: 0, s: 0 }
const east = { q: 1, r: 0, s: -1 }
const empty = createEmptyBoardHex(center)
const table = { [empty.id]: empty }

function piece(
  uid: string,
  inventoryID: string,
  altitude: number,
  pieceCoords = center,
): BoardPiece {
  return { uid, inventoryID, altitude, rotation: 0, pieceCoords }
}

describe('the two move replay inputs', () => {
  it.each([true, false])(
    'keeps ordered ordinary land conflicts with a retained table (follow land %s)',
    (followLand) => {
      const input = [
        piece('grass', Pieces.grass1, 0),
        piece('grass-contest', Pieces.grass1, 0),
        piece('water', Pieces.water1, 1),
        piece('water-stack', Pieces.water1, 2),
        piece('rock', Pieces.rock1, 2, east),
      ]
      const first = rebuildBoardStateFromPieces(input, table, followLand)
      expect(first.boardPieces).toEqual(input)
      expect(first.boardHexes[empty.id].isCap).toBe(false)
      const halfLevel = genBoardHexID({ ...center, altitude: 2.5 })
      expect(first.boardHexes[halfLevel].boardPieceUID).toBe('water-stack')
      expect(first.conflictedPieceUIDs).toEqual(['grass', 'grass-contest'])
      expect(first.conflictedPieceUIDs).toEqual(
        computeConflictedPieceUIDs(first.boardPieces, followLand),
      )
    },
  )

  it('retains an extra castle clearance above an empty table hex', () => {
    const top = piecesSoFar[Pieces.castleWallStraight].height + 1
    const input = [
      piece('wall', Pieces.castleWallStraight, 0),
      piece('grass', Pieces.grass1, top - 1),
    ]
    const wallOnly = rebuildBoardStateFromPieces(input.slice(0, 1), table)
    const topID = genBoardHexID({ ...center, altitude: top })
    expect(wallOnly.boardHexes[topID].boardPieceUID).toBe('wall')
    expect(
      rebuildBoardStateFromPieces(input.slice(0, 1)).boardHexes[topID],
    ).toBeUndefined()

    const first = rebuildBoardStateFromPieces(input, table)
    expect(first.boardPieces).toEqual(input)
    expect(first.conflictedPieceUIDs).toEqual(['wall', 'grass'])
    expect(computeConflictedPieceUIDs(first.boardPieces)).toEqual([])
  })

  it('can change half-level settlement through an unowned nonempty seed', () => {
    const fluid = {
      ...empty,
      altitude: 1,
      id: genBoardHexID({ ...center, altitude: 1 }),
      terrain: HexTerrain.water,
    }
    const input = [
      piece('water', Pieces.water1, 1),
      piece('grass', Pieces.grass1, 0.5),
    ]
    const first = rebuildBoardStateFromPieces(input, { [fluid.id]: fluid })
    expect(first.boardPieces).toEqual(input)
    expect(first.conflictedPieceUIDs).toEqual(['water', 'grass'])
    expect(computeConflictedPieceUIDs(first.boardPieces)).toEqual([])
  })

  it('can prevent half-level settlement with a retained empty above the table', () => {
    const [base, emptyCoords] = getPieceTemplateCoords({
      clickedHex: center,
      rotation: 0,
      template: piecesSoFar[Pieces.water3].template,
      isVsTile: false,
    })
    const air = {
      ...createEmptyBoardHex(emptyCoords),
      altitude: 1,
      id: genBoardHexID({ ...emptyCoords, altitude: 1 }),
    }
    const input = [
      piece('base', Pieces.water1, 0, base),
      piece('water', Pieces.water3, 1),
      piece('grass', Pieces.grass1, 1, base),
    ]
    const first = rebuildBoardStateFromPieces(input, { [air.id]: air })
    expect(first.boardPieces).toEqual(input)
    expect(first.conflictedPieceUIDs).toEqual(['water', 'grass'])
    expect(computeConflictedPieceUIDs(first.boardPieces)).toEqual([])
  })

  it('can report a duplicate that is absent from the emitted pieces', () => {
    const zone = piece('zone', Pieces.startZone1, 0)
    const input = [zone, { ...zone, uid: 'duplicate' }]
    expect(normalizeBoardPieces(input)).toBe(input)

    const first = rebuildBoardStateFromPieces(input)
    expect(first.boardPieces).toEqual([zone])
    expect(first.conflictedPieceUIDs).toEqual(['zone', 'duplicate'])
    expect(computeConflictedPieceUIDs(first.boardPieces)).toEqual([])
  })

  it.each([true, false])(
    'only replays the floated overlay pose when enabled (follow land %s)',
    (followLand) => {
      const board = rebuildBoardStateFromPieces(
        [
          piece('grass', Pieces.grass1, 0),
          piece('tree', Pieces.tree10, 1),
          piece('glyph', Pieces.glyphPower, 1),
        ],
        {},
        followLand,
      )
      const moved = applyPieceMoves(
        board,
        [{ uid: 'grass', newPieceCoords: east }],
        followLand,
      )
      if (!moved) throw new Error('Fixture move must succeed')
      const nextPieces = followLand
        ? floatOverlaysWithChangedLand({
            previousBoardHexes: board.boardHexes,
            boardHexes: moved.boardHexes,
            boardPieces: moved.boardPieces,
            objectiveMarkers: undefined,
          }).boardPieces
        : moved.boardPieces

      expect(
        moved.boardPieces.find(({ uid }) => uid === 'glyph')?.altitude,
      ).toBe(1)
      expect(nextPieces.find(({ uid }) => uid === 'glyph')?.altitude).toBe(
        followLand ? 0 : 1,
      )
      expect(nextPieces === moved.boardPieces).toBe(!followLand)
      expect(moved.conflictedPieceUIDs).toEqual(
        followLand ? ['tree', 'glyph'] : [],
      )
      expect(computeConflictedPieceUIDs(nextPieces, followLand)).toEqual([])
    },
  )

  it.each([true, false])(
    'can change conflicts through final marker poses alone (follow land %s)',
    (followLand) => {
      const glyph = piece('glyph', Pieces.glyphPower, 1)
      const marker: ObjectiveMarker = {
        uid: 'marker',
        anchor: { ...center, altitude: 1 },
        size: 2,
        rotation: 0,
        style: 'white',
        content: { kind: 'number', value: 1 },
      }
      const raisedMarker = {
        ...marker,
        anchor: { ...marker.anchor, altitude: 2 },
      }
      const first = rebuildBoardStateFromPieces([glyph], {}, followLand)
      expect(first.boardPieces).toEqual([glyph])
      expect(first.conflictedPieceUIDs).toEqual([])
      expect(
        computeConflictedPieceUIDs(first.boardPieces, followLand, [
          raisedMarker,
        ]),
      ).toEqual([])
      expect(
        computeConflictedPieceUIDs(first.boardPieces, followLand, [marker]),
      ).toEqual(followLand ? ['glyph', 'marker'] : [])
    },
  )
})

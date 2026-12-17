/**
 * VOID MAT AND THE VIEWING LEVEL
 *
 * A Void Mat is flat paper on the table (level 0). Placing, moving or
 * rotating one at viewing level 0 must leave the level on 0; a land tile
 * moved up past the level still raises it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addPiece } from '../data/addPiece'
import { piecesSoFar } from '../data/pieces'
import { getViewingLevelAfterPlacing } from '../store/map-slice'
import useBoundStore from '../store/store'
import { Pieces } from '../types'
import { makeTable } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const table = makeTable(15)
const at = (dq: number, dr: number) => ({
  q: table.center.q + dq,
  r: table.center.r + dr,
  s: -(table.center.q + dq) - (table.center.r + dr),
})
const level = () => useBoundStore.getState().viewingLevel

function setUp() {
  const mat = addPiece({
    piece: piecesSoFar[Pieces.voidMat],
    boardHexes: table.boardHexes,
    boardPieces: table.boardPieces,
    pieceCoords: table.center,
    placementAltitude: 0,
    rotation: 0,
    isVsTile: false,
    uid: 'MAT',
    permissive: true,
  })
  useBoundStore.setState({
    boardHexes: mat.newBoardHexes,
    boardPieces: mat.newBoardPieces,
    conflictedPieceUIDs: [],
    unsupportedPieceUIDs: [],
    viewingLevel: 0,
    selectedPieceIDs: ['MAT'],
  })
  useBoundStore.temporal.getState().clear()
}

describe('Void Mat and the viewing level', () => {
  beforeEach(setUp)

  it('reports its own level, not the level above, as its surface', () => {
    for (const id of [Pieces.voidMat, Pieces.voidMarker]) {
      const placed = addPiece({
        piece: piecesSoFar[id],
        boardHexes: table.boardHexes,
        boardPieces: [],
        pieceCoords: table.center,
        placementAltitude: 0,
        rotation: 0,
        isVsTile: false,
        uid: id,
        permissive: true,
      })
      expect(placed.surfaceAltitude).toBe(0)
      expect(getViewingLevelAfterPlacing(0, placed.surfaceAltitude)).toBe(0)
    }
  })

  it('stays on 0 when the mat is moved', () => {
    useBoundStore.getState().movePiece({
      uid: 'MAT',
      newPieceCoords: at(2, 0),
      newAltitude: 0,
    })
    expect(useBoundStore.getState().boardPieces[0].pieceCoords).toEqual(
      at(2, 0),
    )
    expect(level()).toBe(0)
  })

  it('stays on 0 when the mat is rotated, and through undo and redo', () => {
    useBoundStore.getState().movePiece({
      uid: 'MAT',
      newPieceCoords: table.center,
      newAltitude: 0,
      newRotation: 1,
    })
    expect(useBoundStore.getState().boardPieces[0].rotation).toBe(1)
    expect(level()).toBe(0)
    useBoundStore.temporal.getState().undo()
    expect(level()).toBe(0)
    useBoundStore.temporal.getState().redo()
    expect(level()).toBe(0)
  })

  it('stays on 0 when the mat is painted', () => {
    useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.voidMat],
      clickedHexCoords: at(-4, 0),
      altitude: 0,
      rotation: 2,
    })
    expect(level()).toBe(0)
  })

  it('still rises when a land tile is moved up past the level', () => {
    useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.grass1],
      clickedHexCoords: at(-4, 0),
      altitude: 0,
      rotation: 0,
    })
    expect(level()).toBe(1)
    useBoundStore.setState({ viewingLevel: 0 })
    const grass = useBoundStore
      .getState()
      .boardPieces.find((p) => p.inventoryID === Pieces.grass1)
    useBoundStore.getState().movePiece({
      uid: grass?.uid ?? '',
      newPieceCoords: at(-4, 0),
      newAltitude: 2,
    })
    expect(level()).toBe(3)
  })
})

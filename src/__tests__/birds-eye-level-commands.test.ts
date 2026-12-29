import { describe, expect, it, vi } from 'vitest'
import {
  getBirdsEyeLevels,
  getStartingViewingLevel,
  planBirdsEyeLevelMove,
} from '../data/birdsEyeLevelCommands'
import {
  moveSelectedBirdsEyeLevel,
  navigateBirdsEyeLevel,
} from '../controls/birdsEyeLevelCommands'
import { applyPieceMoves } from '../data/movePieces'
import useBoundStore from '../store/store'
import { Pieces } from '../types'
import { makeTable, place } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

describe('Bird’s eye level commands', () => {
  it('always has one more level above and retains half levels', () => {
    const table = makeTable()
    expect(getBirdsEyeLevels(table, 0).levels).toEqual([0, 1])
    const water = place({
      board: table,
      pieceID: Pieces.water1,
      at: table.center,
      altitude: 0,
      uid: 'water',
    }).board
    const upper = place({
      board: water,
      pieceID: Pieces.water1,
      at: table.center,
      altitude: 1,
      uid: 'upper',
    }).board
    expect(getBirdsEyeLevels(upper, 1.5).levels).toEqual([0, 1, 1.5, 2])
  })

  it('goes on above the map, a level at a time, and back down', () => {
    const table = makeTable()
    expect(getBirdsEyeLevels(table, 6).levels).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(getBirdsEyeLevels(table, 100).maximum).toBe(100)
  })

  it('moves a group rigidly without mutating its source board', () => {
    const table = makeTable()
    const first = place({
      board: table,
      pieceID: 'g1',
      at: table.center,
      altitude: 0,
      uid: 'first',
    }).board
    const coords = {
      q: table.center.q + 1,
      r: table.center.r,
      s: table.center.s - 1,
    }
    const second = place({
      board: first,
      pieceID: 'g1',
      at: coords,
      altitude: 0,
      uid: 'second',
    }).board
    const board = { ...second, conflictedPieceUIDs: [] }
    const before = structuredClone(board)
    const plan = planBirdsEyeLevelMove(board, board.boardPieces, 'first', 2)
    expect(plan).toHaveProperty('moves')
    if ('error' in plan) throw new Error(plan.error)
    const moved = applyPieceMoves(board, plan.moves)
    expect(moved?.boardPieces.map((piece) => piece.altitude)).toEqual([1, 1])
    expect(board).toEqual(before)
  })

  it('keeps the separation of a selected stack', () => {
    const table = makeTable()
    const lower = place({
      board: table,
      pieceID: 'g1',
      at: table.center,
      altitude: 0,
      uid: 'lower',
    }).board
    const upper = place({
      board: lower,
      pieceID: 'r1',
      at: table.center,
      altitude: 1,
      uid: 'upper',
    }).board
    const board = { ...upper, conflictedPieceUIDs: [] }
    const plan = planBirdsEyeLevelMove(board, board.boardPieces, 'upper', 3)
    if ('error' in plan) throw new Error(plan.error)
    const moved = applyPieceMoves(board, plan.moves)
    expect(moved?.boardPieces.map((piece) => piece.altitude)).toEqual([1, 2])
  })

  it('refuses an entire group when a Void Marker cannot leave the table', () => {
    const table = makeTable()
    const marker = place({
      board: table,
      pieceID: Pieces.voidMarker,
      at: table.center,
      altitude: 0,
      uid: 'marker',
      permissive: true,
    }).board
    const tile = place({
      board: marker,
      pieceID: 'g1',
      at: {
        q: table.center.q + 1,
        r: table.center.r,
        s: table.center.s - 1,
      },
      altitude: 0,
      uid: 'tile',
    }).board
    const board = { ...tile, conflictedPieceUIDs: [] }
    expect(
      planBirdsEyeLevelMove(board, board.boardPieces, 'marker', 1),
    ).toEqual({ error: 'Void Mats and Markers must remain on the table.' })
  })

  it('moves a selected piece and restores its level through undo and redo', () => {
    const table = makeTable()
    const { board } = place({
      board: table,
      pieceID: 'g1',
      at: table.center,
      altitude: 0,
      uid: 'tile',
    })
    useBoundStore.setState({
      ...board,
      conflictedPieceUIDs: [],
      unsupportedPieceUIDs: [],
      selectedPieceIDs: ['tile'],
      selectedObjectiveMarkerUID: null,
      viewingLevel: 1,
      cameraMode: 'birdsEye',
    })
    const history = useBoundStore.temporal.getState()
    history.clear()
    moveSelectedBirdsEyeLevel(1)
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(1)
    expect(useBoundStore.getState().viewingLevel).toBe(2)
    history.undo()
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(0)
    expect(useBoundStore.getState().viewingLevel).toBe(1)
    history.redo()
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(1)
    expect(useBoundStore.getState().viewingLevel).toBe(2)
  })

  it('changes only the viewed level when a piece is selected', () => {
    const table = makeTable()
    const { board } = place({
      board: table,
      pieceID: 'g1',
      at: table.center,
      altitude: 0,
      uid: 'tile',
    })
    useBoundStore.setState({
      ...board,
      conflictedPieceUIDs: [],
      unsupportedPieceUIDs: [],
      selectedPieceIDs: ['tile'],
      selectedObjectiveMarkerUID: null,
      viewingLevel: 1,
      cameraMode: 'birdsEye',
    })
    const history = useBoundStore.temporal.getState()
    history.clear()

    navigateBirdsEyeLevel(1)
    expect(useBoundStore.getState().viewingLevel).toBe(2)
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(0)
    expect(useBoundStore.getState().selectedPieceIDs).toEqual(['tile'])
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)

    navigateBirdsEyeLevel(-1)
    expect(useBoundStore.getState().viewingLevel).toBe(1)
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(0)
    expect(useBoundStore.getState().selectedPieceIDs).toEqual(['tile'])
  })

  it('navigates an empty map without creating an undo entry', () => {
    const table = makeTable()
    useBoundStore.setState({
      boardHexes: table.boardHexes,
      boardPieces: [],
      conflictedPieceUIDs: [],
      unsupportedPieceUIDs: [],
      selectedPieceIDs: [],
      selectedObjectiveMarkerUID: null,
      viewingLevel: 0,
      cameraMode: 'birdsEye',
    })
    const history = useBoundStore.temporal.getState()
    history.clear()
    navigateBirdsEyeLevel(1)
    expect(useBoundStore.getState().viewingLevel).toBe(1)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
    navigateBirdsEyeLevel(1)
    expect(useBoundStore.getState().viewingLevel).toBe(2)
    navigateBirdsEyeLevel(-1)
    navigateBirdsEyeLevel(-1)
    expect(useBoundStore.getState().viewingLevel).toBe(0)
  })

  it('keeps a selected start zone at its requested level when moving its land', () => {
    const table = makeTable()
    const land = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'land',
    }).board
    const zone = place({
      board: land,
      pieceID: Pieces.startZone1,
      at: table.center,
      altitude: 1,
      uid: 'zone',
      permissive: true,
    }).board
    useBoundStore.setState({
      ...zone,
      conflictedPieceUIDs: [],
      unsupportedPieceUIDs: [],
      selectedPieceIDs: ['land', 'zone'],
      selectedObjectiveMarkerUID: null,
      viewingLevel: 1,
      cameraMode: 'birdsEye',
      isOverlayPiecesFollowLand: true,
    })
    useBoundStore.temporal.getState().clear()
    moveSelectedBirdsEyeLevel(1)
    expect(
      useBoundStore
        .getState()
        .boardPieces.map((piece) => [piece.uid, piece.altitude]),
    ).toEqual([
      ['land', 1],
      ['zone', 2],
    ])
    expect(useBoundStore.getState().viewingLevel).toBe(2)
  })
})

describe('getStartingViewingLevel', () => {
  it('opens an empty map where land can be placed, and leaves others alone', () => {
    expect(getStartingViewingLevel({ boardPieces: [], viewingLevel: 0 })).toBe(
      1,
    )
    // left over from the map that was open before
    expect(getStartingViewingLevel({ boardPieces: [], viewingLevel: 5 })).toBe(
      1,
    )
    const piece = {
      uid: 'grass',
      inventoryID: 'g1',
      altitude: 0,
      rotation: 0,
      pieceCoords: { q: 0, r: 0, s: 0 },
    }
    expect(
      getStartingViewingLevel({ boardPieces: [piece], viewingLevel: 3 }),
    ).toBe(3)
  })
})

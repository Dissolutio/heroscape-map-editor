import * as rotationLegality from '../data/evaluateGroupRotation'
import { resolvePlacement } from '../data/placement'
import { piecesSoFar } from '../data/pieces'
import * as moveData from '../data/movePieces'
import { buildupJsonFileMap } from '../data/buildupMap'
import { Pieces, type BoardPiece } from '../types'
import { createMapAutosave } from '../local-storage/mapAutosave'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  rotateSelectedPieces,
  rotateSelectedPiecesWithWheel,
} from '../controls/rotateSelectedPieces'
import {
  cancelPendingTurn,
  commitPendingTurn,
  finishPendingTurn,
  getPendingTurn,
} from '../controls/pendingTurn'
import {
  subscribeToRotationPresentation,
  type RotationPresentation,
} from '../controls/rotationPresentation'
import useBoundStore, { readCommittedState } from '../store/store'
import {
  undoWithSelectionRestore,
  redoWithSelectionRestore,
} from '../utils/undoWithSelectionRestore'
import { makeTable, place, withGrassFloor, hexAt } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))
const originalMove = useBoundStore.getState().movePieces
let presentation: RotationPresentation | undefined
let unsubscribe: () => void

beforeEach(() => {
  finishPendingTurn()
  vi.useFakeTimers()
  vi.stubGlobal(
    'window',
    Object.assign(new EventTarget(), {
      matchMedia: () => ({ matches: false }),
    }),
  )
  const placed = place({
    board: makeTable(12),
    pieceID: 'g1',
    uid: 'turn',
    at: { q: 3, r: 3, s: -6 },
    altitude: 0,
  })
  useBoundStore.setState({
    boardPieces: placed.board.boardPieces,
    boardHexes: placed.board.boardHexes,
    hexMap: {
      ...useBoundStore.getState().hexMap,
      shape: 'rectangle',
      length: 12,
      width: 12,
    },
    selectedPieceIDs: ['turn'],
    rotationPivot: null,
    cameraMode: 'free',
    isTouchFirst: false,
  })
  useBoundStore.temporal.getState().clear()
  presentation = undefined
  unsubscribe = subscribeToRotationPresentation((turn) => {
    presentation = turn
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  cancelPendingTurn()
  useBoundStore.setState({ movePieces: originalMove })
  finishPendingTurn()
  unsubscribe()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const rotation = () => useBoundStore.getState().boardPieces[0].rotation

describe('instant selected rotation', () => {
  it('starts presentation before movePieces and commits once at the end', () => {
    const move = vi.fn(originalMove)
    useBoundStore.setState({ movePieces: move })
    expect(rotateSelectedPiecesWithWheel(1)).toBe(true)
    expect(presentation?.target[0].rotation).toBe(1)
    expect(rotation()).toBe(0)
    expect(move).not.toHaveBeenCalled()
    commitPendingTurn()
    commitPendingTurn()
    expect(rotation()).toBe(1)
    expect(move).toHaveBeenCalledOnce()
    useBoundStore.setState({ movePieces: originalMove })
  })

  it.each([1, -1] as const)(
    'combines quick steps in direction %s',
    (direction) => {
      rotateSelectedPiecesWithWheel(direction)
      rotateSelectedPiecesWithWheel(direction)
      rotateSelectedPiecesWithWheel(direction)
      expect(rotation()).toBe(0)
      commitPendingTurn()
      expect(rotation()).toBe(3)
      expect(useBoundStore.temporal.getState().pastStates).toHaveLength(1)
    },
  )

  it('six steps return exactly to the start without undo history', () => {
    const source = useBoundStore.getState().boardPieces
    for (let step = 0; step < 6; step++) rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    expect(useBoundStore.getState().boardPieces).toEqual(source)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('groups two completed turns within 1.5 seconds and separates later bursts', () => {
    rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    vi.advanceTimersByTime(1000)
    rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(1)
    vi.advanceTimersByTime(1501)
    rotateSelectedPiecesWithWheel(-1)
    commitPendingTurn()
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(2)
  })

  it('undo during a turn commits first and restores positions, rotation and selection', () => {
    const source = useBoundStore.getState().boardPieces
    rotateSelectedPiecesWithWheel(1)
    undoWithSelectionRestore()
    expect(useBoundStore.getState().boardPieces).toEqual(source)
    expect(useBoundStore.getState().selectedPieceIDs).toEqual(['turn'])
    redoWithSelectionRestore()
    expect(rotation()).toBe(1)
  })

  it('undo after a turn restores the source', () => {
    rotateSelectedPiecesWithWheel(-1)
    commitPendingTurn()
    undoWithSelectionRestore()
    expect(rotation()).toBe(0)
  })

  it('reduced motion commits synchronously without presentation', () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
    rotateSelectedPieces(1)
    expect(rotation()).toBe(1)
    expect(presentation).toBeUndefined()
    expect(getPendingTurn()).toBeUndefined()
  })

  it('cancels on unexpected board or selection replacement', () => {
    rotateSelectedPiecesWithWheel(1)
    useBoundStore.setState({ selectedPieceIDs: [] })
    expect(getPendingTurn()).toBeUndefined()
    commitPendingTurn()
    expect(rotation()).toBe(0)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('a refused commit leaves board and undo unchanged', () => {
    const original = useBoundStore.getState().boardPieces
    const move = vi.fn(() => undefined)
    useBoundStore.setState({ movePieces: move })
    rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    expect(useBoundStore.getState().boardPieces).toBe(original)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
    useBoundStore.setState({ movePieces: originalMove })
  })

  it.each([
    ['selection', () => useBoundStore.getState().setSelectedPieceIDs([])],
    ['delete', () => useBoundStore.getState().unpaintTile('turn')],
    ['move', () => useBoundStore.getState().movePieces({ moves: [] })],
    [
      'paint',
      () =>
        useBoundStore.getState().paintTile({
          piece: piecesSoFar[Pieces.grass1],
          clickedHexCoords: { q: 2, r: 2, s: -4 },
          altitude: 0,
          rotation: 0,
        }),
    ],
    ['paint mode', () => useBoundStore.getState().togglePenMode('g')],
    ['drag', () => useBoundStore.getState().setDragState(true, null)],
    ['2D', () => useBoundStore.getState().toggleIs2DOpen(true)],
    ['3D camera', () => useBoundStore.getState().setCameraMode('birdsEye')],
    [
      'load',
      () => {
        const state = useBoundStore.getState()
        state.loadMap({
          hexMap: state.hexMap,
          boardPieces: state.boardPieces,
          savedSelections: [],
          boardHexes: state.boardHexes,
        })
      },
    ],
  ] as const)('%s finishes the turn before its command', (_name, action) => {
    const move = vi.fn(originalMove)
    useBoundStore.setState({ movePieces: move })
    rotateSelectedPiecesWithWheel(1)
    action()
    expect(getPendingTurn()).toBeUndefined()
    expect(move).toHaveBeenCalled()
    useBoundStore.setState({ movePieces: originalMove })
  })
  it.each(['autosave', 'pagehide', 'visibilitychange'] as const)(
    '%s commits before serializing the board',
    (action) => {
      const documentTarget = Object.assign(new EventTarget(), {
        visibilityState: 'hidden',
      })
      vi.stubGlobal('document', documentTarget)
      const save = vi.fn(
        (_map: import('../local-storage/mapAutosave').MapSnapshot) => ({
          ok: true as const,
        }),
      )
      const writer = createMapAutosave(useBoundStore, {
        storage: { load: () => null, save },
        delay: 100,
      })
      rotateSelectedPiecesWithWheel(1)
      if (action === 'autosave') writer.flush()
      else if (action === 'pagehide')
        window.dispatchEvent(new Event('pagehide'))
      else documentTarget.dispatchEvent(new Event('visibilitychange'))
      expect(rotation()).toBe(1)
      expect(save).toHaveBeenCalled()
      expect(save.mock.calls[0]?.[0]).toMatchObject({
        boardPieces: [{ rotation: 1 }],
      })
      writer.cancel()
    },
  )

  it.each(['applyPieceMoves', 'preserveExactLevels'] as const)(
    'handles a real %s refusal without undo history',
    (reason) => {
      useBoundStore.setState({ cameraMode: 'birdsEye' })
      const original = useBoundStore.getState().boardPieces
      const implementation = moveData.applyPieceMoves
      const apply = vi
        .spyOn(moveData, 'applyPieceMoves')
        .mockImplementation((...args) => {
          if (reason === 'applyPieceMoves') return null
          const result = implementation(...args)
          if (!result) return null
          const raised = buildupJsonFileMap(
            result.boardPieces.map((piece) => ({
              ...piece,
              altitude: piece.altitude + 1,
            })),
            useBoundStore.getState().hexMap,
          )
          return {
            ...result,
            boardPieces: raised.boardPieces,
            boardHexes: raised.boardHexes,
          }
        })
      rotateSelectedPieces(1)
      commitPendingTurn()
      expect(useBoundStore.getState().boardPieces).toBe(original)
      expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
      apply.mockRestore()
    },
  )

  it.each([
    [Pieces.concrete6, Pieces.marvel, 1],
    [Pieces.castleBaseCorner, Pieces.castleWallCorner, 1],
    [Pieces.battlement, Pieces.fortressBanner, 0],
  ] as const)(
    'includes the companion of %s in presentation and commit',
    (baseID, companionID, height) => {
      const coords = { q: 4, r: 4, s: -8 }
      const pieces: BoardPiece[] = [
        {
          uid: 'base',
          inventoryID: baseID,
          pieceCoords: coords,
          rotation: 0,
          altitude: 0,
        },
        {
          uid: 'companion',
          inventoryID: companionID,
          pieceCoords: coords,
          rotation: 0,
          altitude: height,
        },
      ]
      if (baseID === Pieces.battlement) {
        // Exercise presentation/commit pairing independently of the existing
        // preflight's refusal when the banner's supporting battlement moves.
        vi.spyOn(
          rotationLegality,
          'getGroupRotationBlockedReason',
        ).mockReturnValue(undefined)
        const floor = withGrassFloor(makeTable(12))
        const pointer = hexAt(floor, floor.center, 1)
        if (!pointer) throw new Error('missing floor')
        const placement = resolvePlacement(
          piecesSoFar[Pieces.battlement],
          pointer,
          0,
          floor,
        )
        if ('blocked' in placement)
          throw new Error('missing battlement placement')
        for (const piece of pieces)
          Object.assign(piece, {
            pieceCoords: placement.coords,
            altitude: placement.altitude,
            rotation: placement.rotation,
          })
        pieces.unshift(...floor.boardPieces)
      }
      const loaded = buildupJsonFileMap(pieces, useBoundStore.getState().hexMap)
      useBoundStore.getState().loadMap(loaded)
      useBoundStore.setState({
        selectedPieceIDs: [baseID === Pieces.concrete6 ? 'companion' : 'base'],
      })
      useBoundStore.temporal.getState().clear()
      expect(rotateSelectedPieces(1)).toBe(true)
      const target = presentation?.target
      expect(target?.find((piece) => piece.uid === 'base')).not.toEqual(
        loaded.boardPieces.find((piece) => piece.uid === 'base'),
      )
      expect(target?.find((piece) => piece.uid === 'companion')).not.toEqual(
        loaded.boardPieces.find((piece) => piece.uid === 'companion'),
      )
      commitPendingTurn()
      expect(useBoundStore.getState().boardPieces).toEqual(target)
    },
  )

  it('accepts the next input from the newly committed board', () => {
    rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    const committed = useBoundStore.getState().boardPieces
    rotateSelectedPiecesWithWheel(1)
    expect(presentation?.source).toBe(committed)
    expect(getPendingTurn()?.steps).toBe(1)
    commitPendingTurn()
    expect(rotation()).toBe(2)
  })
  it.each(['save', 'export', 'share'])(
    '%s reads the committed snapshot',
    () => {
      rotateSelectedPiecesWithWheel(1)
      expect(readCommittedState().boardPieces[0].rotation).toBe(1)
      expect(getPendingTurn()).toBeUndefined()
    },
  )

  it('six completed turns in one burst remove their undo entry', () => {
    const original = useBoundStore.getState().boardPieces
    for (let step = 0; step < 6; step++) {
      rotateSelectedPiecesWithWheel(1)
      commitPendingTurn()
      vi.advanceTimersByTime(160)
    }
    expect(useBoundStore.getState().boardPieces).toEqual(original)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it.each(['free', 'birdsEye'] as const)(
    'hotkeys and previewNext buttons defer equally in %s',
    (cameraMode) => {
      useBoundStore.setState({ cameraMode })
      rotateSelectedPieces(1)
      rotateSelectedPieces(1, { previewNext: true })
      expect(rotation()).toBe(0)
      expect(presentation?.target[0].rotation).toBe(2)
      commitPendingTurn()
      expect(rotation()).toBe(2)
      expect(useBoundStore.getState().piecePreviews?.[0].rotation).toBe(
        cameraMode === 'free' ? 3 : undefined,
      )
    },
  )

  it('redo during a new turn first commits the edit and clears the old redo', () => {
    rotateSelectedPiecesWithWheel(1)
    commitPendingTurn()
    undoWithSelectionRestore()
    rotateSelectedPiecesWithWheel(-1)
    redoWithSelectionRestore()
    expect(rotation()).toBe(5)
    expect(useBoundStore.temporal.getState().futureStates).toHaveLength(0)
  })
})

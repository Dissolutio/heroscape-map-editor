/**
 * CLICK PLACEMENT (world/mapDisplayClickHandler.tsx)
 *
 * Characterization of what a left click with a piece pen does today, per
 * piece family, through the real handler and the real store (paintTile, which
 * places permissively). Nothing is rendered: MapDisplay3D's children are
 * stubbed, and the stubbed EmptyHexes hands back the handler (see
 * helpers/clickHandler.ts). The cases live in helpers/placementCases.ts.
 */
import { closeSnackbar, enqueueSnackbar } from 'notistack'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { evaluateLaurAddonConflicts } from '../data/laurAddonConflicts'
import { getLaurAddonHitHex } from '../data/laurAddonStacking'
import { countPiecesUsedWithLaurStacking } from '../inventory/laurInventoryReconcile'
import { placementBlockedMessages } from '../data/placement'
import { OBJECTIVE_MARKERS_HIDDEN_MESSAGE } from '../data/objectiveMarkerVisibility'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import type { BoardHex } from '../types'
import { Pieces } from '../types'
import {
  type Board,
  cloneBoard,
  hexAt,
  makeTable,
  place,
  withGrassFloor,
} from './helpers/board'
import {
  SELECTED_BEFORE_CLICK,
  clickWithPen,
  clickWithSelection,
} from './helpers/clickHandler'
import {
  onCastleWall,
  onPillar,
  onTrianglePillar,
  placementCases,
} from './helpers/placementCases'

vi.mock('notistack', () => ({
  closeSnackbar: vi.fn(),
  enqueueSnackbar: vi.fn(),
}))
vi.mock('../hooks/useMiddleClickPickPenMode.tsx', () => ({
  useMiddleClickPickPenMode: () => undefined,
}))
vi.mock('../world/maphex/instance/EmptyHex.tsx', async () => ({
  default: (await import('./helpers/handlerCapture')).CaptureHandler,
}))
vi.mock('../world/MapBoardPiece3D.tsx', () => ({ MapBoardPiece3D: () => null }))
vi.mock('../world/OperationPiecePreviews.tsx', () => ({
  OperationPiecePreviews: () => null,
}))
vi.mock('../world/PiecePreview.tsx', () => ({ default: () => null }))
vi.mock('../world/TableSurfaceMesh.tsx', () => ({
  TableSurfaceMesh: () => null,
}))
vi.mock('../world/maphex/MapHex3D.tsx', () => ({ MapHex3D: () => null }))
vi.mock('../world/maphex/instance/FluidCap.tsx', () => ({
  default: () => null,
}))
vi.mock('../world/maphex/instance/SolidCaps.tsx', () => ({
  default: () => null,
}))
vi.mock('../world/models/LandSubterrainInstanced.tsx', () => ({
  default: () => null,
  getLandSubterrainInstanceData: () => [],
}))

const snackbar = vi.mocked(enqueueSnackbar)
// the handler always passes an options object
const snackbarMessages = () =>
  snackbar.mock.calls.map((call) => (call[0] as { message?: string }).message)

function onAddon(pieceID: string, rotation: number) {
  const table = withGrassFloor(makeTable(9))
  const { board } = place({
    board: cloneBoard(table),
    pieceID,
    at: table.center,
    altitude: 1,
    rotation,
    uid: 'addon-base',
    permissive: true,
  })
  const addon = board.boardPieces.find(
    (boardPiece) => boardPiece.uid === 'addon-base',
  )
  if (!addon) throw new Error('test setup: add-on base was not placed')
  return { board, hex: getLaurAddonHitHex(addon), addon }
}

beforeEach(() => {
  snackbar.mockClear()
  useBoundStore.setState((state) => ({
    terrainConstraintSource: 'none',
    customConstraintInventoryFileName: '',
    customConstraintInventory: {},
    hexMap: { ...state.hexMap, setsUsed: [] },
  }))
})

function clickSnackbarAction(index: number, label: string) {
  const options = snackbar.mock.calls[index]?.[0] as
    | { action?: unknown }
    | undefined
  if (!options || typeof options.action !== 'function') {
    throw new Error(`Expected ${label} snackbar action`)
  }
  const action = options.action('test-snackbar') as ReactElement<{
    onClick?: (event: never) => void
  }>
  if (!action.props.onClick) throw new Error(`Expected ${label} button`)
  action.props.onClick(undefined as never)
}

describe('click placement through the real handler', () => {
  it('selects a viewed-level piece instead of painting through it', () => {
    const table = makeTable(9)
    const board = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'tile',
    }).board
    const hex = hexAt(board, table.center, 1)
    if (!hex) throw new Error('test setup: missing piece surface')

    const result = clickWithPen({
      board,
      pieceID: Pieces.sand1,
      hex,
      cameraMode: 'birdsEye',
      viewingLevel: 1,
    })

    expect(result.added).toEqual([])
    expect(result.selectedPieceIDs).toEqual(['tile'])
  })

  it.each([0, 1])(
    'auto-places every separate Marvel Ruin base at rotation %s',
    (rotation) => {
      const table = withGrassFloor(makeTable(12))
      const hex = hexAt(table, table.center, 1) as BoardHex
      const obstacles = [
        [Pieces.marvel, Pieces.concrete6, 1],
        [Pieces.marvelBroken, Pieces.concrete6, 1],
        [Pieces.marvelNoUpper, Pieces.concrete6, 1],
        [Pieces.marvelNoUpperBroken, Pieces.concrete6, 1],
      ] as const

      for (const [pieceID, baseID, baseCount] of obstacles) {
        const result = clickWithPen({
          board: table,
          pieceID,
          hex,
          rotation,
        })

        expect(result.added).toHaveLength(baseCount + 1)
        expect(
          result.added.filter((piece) => piece.inventoryID === baseID),
        ).toHaveLength(baseCount)
        expect(
          result.added.filter((piece) => piece.inventoryID === pieceID),
        ).toHaveLength(1)
        expect(result.conflictedPieceUIDs).toEqual([])

        useBoundStore.temporal.getState().undo()
        expect(useBoundStore.getState().boardPieces).toEqual(table.boardPieces)
        expect(useBoundStore.getState().boardHexes).toEqual(table.boardHexes)
      }
    },
  )

  it.each([
    Pieces.hive,
    Pieces.glacier1,
    Pieces.glacier3,
    Pieces.glacier4,
    Pieces.glacier6,
    Pieces.outcrop1,
    Pieces.outcrop3,
    Pieces.lavaRockOutcrop1,
    Pieces.lavaRockOutcrop3,
    Pieces.toxicOutcrop1,
    Pieces.toxicOutcrop3,
  ])(
    'places built-in-base %s at its original land and table altitude',
    (pieceID) => {
      const table = makeTable(12)
      const landBoard = withGrassFloor(table)
      const piece = piecesSoFar[pieceID]
      if (!piece) throw new Error('test setup: obstacle is unavailable')

      for (const [board, supportAltitude] of [
        [landBoard, 1],
        [table, 0],
      ] as const) {
        const pointer = hexAt(board, table.center, supportAltitude) as BoardHex
        const result = clickWithPen({
          board,
          pieceID,
          hex: pointer,
        })
        const obstacle = result.added.find(
          (boardPiece) => boardPiece.inventoryID === pieceID,
        )

        expect(result.added).toHaveLength(1)
        expect(obstacle?.altitude).toBe(supportAltitude)
        if (!obstacle) throw new Error('test setup: obstacle was not placed')

        const expectedCoords = getPieceTemplateCoords({
          clickedHex: obstacle.pieceCoords,
          rotation: obstacle.rotation,
          template: piece.template,
          isVsTile: false,
        })
        const occupiedHexes = Object.values(result.board.boardHexes)
          .filter(
            (hex) =>
              hex.boardPieceUID === obstacle.uid && !hex.isVerticalClearanceHex,
          )
          .map(({ q, r, s }) => `${q},${r},${s}`)
          .sort()

        expect(occupiedHexes).toEqual(
          expectedCoords.map(({ q, r, s }) => `${q},${r},${s}`).sort(),
        )
        useBoundStore.temporal.getState().undo()
      }
    },
  )

  it.each(Array.from({ length: 6 }, (_, rotation) => rotation))(
    'places the Marvel Ruin base and ruin together at rotation %s',
    (rotation) => {
      const table = withGrassFloor(makeTable(9))
      const hex = hexAt(table, table.center, 1) as BoardHex
      const result = clickWithPen({
        board: table,
        pieceID: Pieces.marvel,
        hex,
        rotation,
      })

      expect(
        result.added.map(
          ({ inventoryID, altitude, rotation, pieceCoords }) => ({
            inventoryID,
            altitude,
            rotation,
            pieceCoords,
          }),
        ),
      ).toEqual([
        {
          inventoryID: Pieces.concrete6,
          altitude: 1,
          rotation,
          pieceCoords: table.center,
        },
        {
          inventoryID: Pieces.marvel,
          altitude: 2,
          rotation,
          pieceCoords: table.center,
        },
      ])
      expect(result.conflictedPieceUIDs).toEqual([])
      expect(
        countPiecesUsedWithLaurStacking(result.boardPieces)[Pieces.concrete6],
      ).toBe(1)

      useBoundStore.temporal.getState().undo()
      expect(useBoundStore.getState().boardPieces).toEqual(table.boardPieces)
      expect(useBoundStore.getState().boardHexes).toEqual(table.boardHexes)
    },
  )

  it('places a ruin on an empty aligned Concrete-6 without adding another base', () => {
    const table = withGrassFloor(makeTable(9))
    const rotation = 4
    const baseBoard = place({
      board: cloneBoard(table),
      pieceID: Pieces.concrete6,
      at: table.center,
      altitude: 1,
      rotation,
      uid: 'existing-concrete6',
    }).board
    const concreteTop = hexAt(baseBoard, table.center, 2) as BoardHex
    const result = clickWithPen({
      board: baseBoard,
      pieceID: Pieces.marvel,
      hex: concreteTop,
      rotation,
    })

    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      inventoryID: Pieces.marvel,
      altitude: 2,
      rotation,
      pieceCoords: table.center,
    })
    expect(
      result.boardPieces.filter(
        (boardPiece) => boardPiece.inventoryID === Pieces.concrete6,
      ),
    ).toHaveLength(1)
    expect(result.conflictedPieceUIDs).toEqual([])
  })

  it('uses an existing contemporary base under a Rock Outcrop 1', () => {
    const table = withGrassFloor(makeTable(9))
    const baseBoard = place({
      board: cloneBoard(table),
      pieceID: Pieces.toxicWater1,
      at: table.center,
      altitude: 1,
      uid: 'existing-toxic-base',
    }).board
    const baseCap = hexAt(baseBoard, table.center, 2) as BoardHex
    const result = clickWithPen({
      board: baseBoard,
      pieceID: Pieces.outcrop1,
      hex: baseCap,
      rotation: 2,
    })

    expect(result.added.map((piece) => piece.inventoryID)).toEqual([
      Pieces.outcrop1,
    ])
    expect(result.conflictedPieceUIDs).toEqual([])
  })

  it('allows a built-in Outcrop 1 to sit on a fluid base on the table', () => {
    const table = makeTable(9)
    const baseBoard = place({
      board: cloneBoard(table),
      pieceID: Pieces.toxicWater1,
      at: table.center,
      altitude: 0,
      uid: 'existing-toxic-base',
    }).board
    const baseCap = hexAt(baseBoard, table.center, 1) as BoardHex
    const result = clickWithPen({
      board: baseBoard,
      pieceID: Pieces.outcrop1,
      hex: baseCap,
    })

    expect(result.added.map((piece) => piece.inventoryID)).toEqual([
      Pieces.outcrop1,
    ])
    expect(result.conflictedPieceUIDs).toEqual([])
  })

  it('does not auto-place missing bases under a Rock Outcrop 3', () => {
    const table = withGrassFloor(makeTable(9))
    const outcropCoords = getPieceTemplateCoords({
      clickedHex: table.center,
      rotation: 0,
      template: piecesSoFar[Pieces.outcrop3].template,
      isVsTile: false,
    })
    let baseBoard: Board = cloneBoard(table)
    for (const [index, coords] of outcropCoords.slice(0, 2).entries()) {
      baseBoard = place({
        board: baseBoard,
        pieceID: index === 0 ? Pieces.lava1 : Pieces.toxicWater1,
        at: coords,
        altitude: 1,
        uid: `existing-base-${index}`,
      }).board
    }
    const baseCap = hexAt(baseBoard, outcropCoords[0], 2) as BoardHex
    const result = clickWithPen({
      board: baseBoard,
      pieceID: Pieces.outcrop3,
      hex: baseCap,
    })

    expect(result.added.map((piece) => piece.inventoryID)).toEqual([
      Pieces.outcrop3,
    ])
  })

  it('uses the half-level altitude of an existing fluid seat', () => {
    const table = withGrassFloor(makeTable(9))
    const waterBoard = place({
      board: cloneBoard(table),
      pieceID: Pieces.water1,
      at: table.center,
      altitude: 1,
    }).board
    const baseBoard = place({
      board: waterBoard,
      pieceID: Pieces.lava1,
      at: table.center,
      altitude: 2,
      uid: 'half-level-base',
    }).board
    const baseCap = hexAt(baseBoard, table.center, 2.5) as BoardHex
    const result = clickWithPen({
      board: baseBoard,
      pieceID: Pieces.outcrop1,
      hex: baseCap,
    })

    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      inventoryID: Pieces.outcrop1,
      altitude: 2.5,
    })
  })

  it('places Rock Outcrop 3 without a separate base on a classic-only map', () => {
    const table = withGrassFloor(makeTable(9))
    const hex = hexAt(table, table.center, 1) as BoardHex
    useBoundStore.setState({
      hexMap: { ...useBoundStore.getState().hexMap, setsUsed: ['S'] },
    })
    const result = clickWithPen({
      board: table,
      pieceID: Pieces.outcrop3,
      hex,
    })

    expect(result.added.map((piece) => piece.inventoryID)).toEqual([
      Pieces.outcrop3,
    ])
    expect(result.added[0]?.altitude).toBe(1)
  })

  it('notifies when placing an objective marker while markers are hidden', () => {
    const table = makeTable(5)
    const hex = hexAt(table, table.center, 0)
    if (!hex) throw new Error('test setup: missing table hex')
    clickWithPen({
      board: table,
      pieceID: OBJECTIVE_MARKER_PEN_MODE,
      hex,
      isShowObjectiveMarkers: false,
    })

    expect(snackbar).toHaveBeenCalledWith({
      message: OBJECTIVE_MARKERS_HIDDEN_MESSAGE,
      variant: 'info',
    })
    expect(useBoundStore.getState().hexMap.objectiveMarkers ?? []).toEqual([])
  })

  it('sets a multi-hex group pivot from the clicked hex without changing selection', () => {
    const table = makeTable(12)
    let board = place({
      board: cloneBoard(table),
      pieceID: Pieces.grass3,
      at: table.center,
      altitude: 0,
      uid: 'tile',
    }).board
    board = place({
      board,
      pieceID: Pieces.grass1,
      at: { q: table.center.q + 4, r: table.center.r, s: table.center.s - 4 },
      altitude: 0,
      uid: 'other',
    }).board
    const clickedHex = Object.values(board.boardHexes).find(
      (hex) =>
        hex.boardPieceUID === 'tile' &&
        (hex.q !== table.center.q || hex.r !== table.center.r),
    )
    if (!clickedHex) throw new Error('test setup: missing non-origin hex')

    const pivotClick = clickWithSelection({
      board,
      hex: clickedHex,
      selectedPieceIDs: ['other', 'tile'],
    })
    expect(pivotClick.selectedPieceIDs).toEqual(['other', 'tile'])
    expect(pivotClick.rotationPivot).toMatchObject({
      uid: 'tile',
      coords: { q: clickedHex.q, r: clickedHex.r, s: clickedHex.s },
    })

    const shiftSelection = clickWithSelection({
      board,
      hex: clickedHex,
      selectedPieceIDs: ['other'],
      shiftKey: true,
    })
    expect(shiftSelection.selectedPieceIDs).toEqual(['other', 'tile'])
    expect(shiftSelection.rotationPivot).toMatchObject({
      uid: 'tile',
      coords: { q: clickedHex.q, r: clickedHex.r, s: clickedHex.s },
    })

    const currentPivotClick = clickWithSelection({
      board,
      hex: clickedHex,
      selectedPieceIDs: ['other', 'tile'],
      rotationPivot: pivotClick.rotationPivot,
    })
    expect(currentPivotClick.selectedPieceIDs).toEqual(['tile'])
    expect(currentPivotClick.rotationPivot).toBeNull()
  })

  it('clears piece and objective-marker selection on an empty hex click', () => {
    const table = makeTable(9)
    const emptyHex = hexAt(table, table.center, 0)
    if (!emptyHex) throw new Error('test setup: missing empty table hex')

    const result = clickWithSelection({
      board: table,
      hex: emptyHex,
      selectedPieceIDs: ['selected-piece'],
      selectedObjectiveMarkerUID: 'selected-marker',
    })

    expect(result.selectedPieceIDs).toEqual([])
    expect(result.selectedObjectiveMarkerUID).toBeNull()
    expect(result.rotationPivot).toBeNull()
    expect(result.historyUnchanged).toBe(true)
  })

  it.each([{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }])(
    'does not clear selection on an empty hex with a modifier',
    (modifier) => {
      const table = makeTable(9)
      const emptyHex = hexAt(table, table.center, 0)
      if (!emptyHex) throw new Error('test setup: missing empty table hex')

      const result = clickWithSelection({
        board: table,
        hex: emptyHex,
        selectedPieceIDs: ['selected-piece'],
        selectedObjectiveMarkerUID: 'selected-marker',
        ...modifier,
      })

      expect(result.selectedPieceIDs).toEqual(['selected-piece'])
      expect(result.selectedObjectiveMarkerUID).toBe('selected-marker')
    },
  )

  it('keeps selection when a piece pen placement is refused', () => {
    const table = makeTable(9)
    const edgeHex = hexAt(table, { q: 0, r: 0, s: 0 }, 0)
    if (!edgeHex) throw new Error('test setup: missing map-edge hex')

    const result = clickWithPen({
      board: table,
      pieceID: 'g7',
      hex: edgeHex,
      selectedObjectiveMarkerUID: 'selected-marker',
    })

    expect(result.added).toEqual([])
    expect(result.selectedPieceIDs).toEqual([SELECTED_BEFORE_CLICK])
    expect(result.selectedObjectiveMarkerUID).toBe('selected-marker')
  })

  it('sets a single-piece pivot on first click and moves it without toggling', () => {
    const table = makeTable(12)
    const board = place({
      board: cloneBoard(table),
      pieceID: Pieces.grass3,
      at: table.center,
      altitude: 0,
      uid: 'tile',
    }).board
    const clickedHex = Object.values(board.boardHexes).find(
      (hex) =>
        hex.boardPieceUID === 'tile' &&
        (hex.q !== table.center.q || hex.r !== table.center.r),
    )
    if (!clickedHex) throw new Error('test setup: missing non-origin hex')

    const firstClick = clickWithSelection({
      board,
      hex: clickedHex,
      selectedPieceIDs: [],
    })
    expect(firstClick.selectedPieceIDs).toEqual(['tile'])
    expect(firstClick.rotationPivot).toMatchObject({
      uid: 'tile',
      coords: { q: clickedHex.q, r: clickedHex.r, s: clickedHex.s },
    })

    const originHex = Object.values(board.boardHexes).find(
      (hex) =>
        hex.boardPieceUID === 'tile' &&
        hex.q === table.center.q &&
        hex.r === table.center.r,
    )
    if (!originHex) throw new Error('test setup: missing origin hex')
    const movePivotToOrigin = clickWithSelection({
      board,
      hex: originHex,
      selectedPieceIDs: ['tile'],
      rotationPivot: firstClick.rotationPivot,
    })
    expect(movePivotToOrigin.selectedPieceIDs).toEqual(['tile'])
    expect(movePivotToOrigin.rotationPivot?.coords).toMatchObject({
      q: table.center.q,
      r: table.center.r,
      s: table.center.s,
    })
    const deselectAtOrigin = clickWithSelection({
      board,
      hex: originHex,
      selectedPieceIDs: ['tile'],
      rotationPivot: movePivotToOrigin.rotationPivot,
    })
    expect(deselectAtOrigin.selectedPieceIDs).toEqual([])
    expect(deselectAtOrigin.rotationPivot).toBeNull()

    const currentPivotClick = clickWithSelection({
      board,
      hex: clickedHex,
      selectedPieceIDs: ['tile'],
      rotationPivot: firstClick.rotationPivot,
    })
    expect(currentPivotClick.selectedPieceIDs).toEqual([])
    expect(currentPivotClick.rotationPivot).toBeNull()
  })

  it.each(placementCases)('$name', ({ pieceID, rotation, setup, expected }) => {
    const { board, hex } = setup()
    const before = cloneBoard(board)
    const result = clickWithPen({ board, pieceID, hex, rotation })
    expect(board).toEqual(before) // the click works on the store's copy

    if ('refused' in expected) {
      expect(result.added).toEqual([])
      expect(result.boardPieces).toEqual(board.boardPieces)
      // a refusal leaves the selection alone
      expect(result.selectedPieceIDs).toEqual([SELECTED_BEFORE_CLICK])
      const message = placementBlockedMessages[expected.refused]
      expect(snackbarMessages()).toEqual(message ? [message] : [])
      return
    }
    const { coords, altitude, rotation: placedRotation } = expected.placed
    expect(result.added).toHaveLength(1)
    const [added] = result.added
    expect(added.inventoryID).toBe(expected.clickPieceID ?? pieceID)
    expect(added.pieceCoords).toEqual(coords)
    expect(added.rotation).toBe(placedRotation)
    if (altitude !== undefined) expect(added.altitude).toBe(altitude)
    // Placement clears selection; an automatic Laur switch is announced.
    expect(result.selectedPieceIDs).toEqual([])
    expect(snackbarMessages()).toEqual(
      expected.clickPieceID ? ['Placed the stackable version'] : [],
    )
  })

  it('a placement onto another piece flags the conflict', () => {
    const table = withGrassFloor(makeTable(9))
    const { board } = place({
      board: cloneBoard(table),
      pieceID: 'tr10',
      at: table.center,
      altitude: 1,
      uid: 'T1',
      permissive: true,
    })
    const hex = hexAt(board, table.center, 1) as BoardHex
    const result = clickWithPen({ board, pieceID: 'rs2', hex })
    expect(result.added).toHaveLength(1)
    expect(result.conflictedPieceUIDs).toEqual(
      expect.arrayContaining(['T1', result.added[0].uid]),
    )
  })

  it('a placement onto an identical piece is a no-op', () => {
    const table = withGrassFloor(makeTable(9))
    const { board } = place({
      board: cloneBoard(table),
      pieceID: 'tr10',
      at: table.center,
      altitude: 1,
      uid: 'T1',
      permissive: true,
    })
    const hex = hexAt(board, table.center, 1) as BoardHex
    const result = clickWithPen({ board, pieceID: 'tr10', hex })
    expect(result.added).toEqual([])
    expect(result.boardPieces).toEqual(board.boardPieces)
    expect(result.conflictedPieceUIDs).toEqual([])
  })

  it('a second start zone on the same hex is a silent no-op', () => {
    const table = withGrassFloor(makeTable(9))
    const { board } = place({
      board: cloneBoard(table),
      pieceID: 'z1',
      at: table.center,
      altitude: 1,
      permissive: true,
    })
    const hex = hexAt(board, table.center, 1) as BoardHex
    const result = clickWithPen({ board, pieceID: 'z1', hex })
    expect(result.added).toEqual([])
    expect(snackbarMessages()).toEqual([])
    expect(result.selectedPieceIDs).toEqual(['selected-before-click'])
  })

  it('switches a non-stackable square pillar pen to the stackable version on a stack', () => {
    const { board, hex } = onPillar()
    const result = clickWithPen({
      board,
      pieceID: Pieces.laurWallSquarePillar,
      hex,
    })
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      inventoryID: Pieces.laurWallPillarStackable,
      altitude: 9,
    })
    expect(useBoundStore.getState().penMode).toBe(
      Pieces.laurWallPillarStackable,
    )
    expect(snackbarMessages()).toEqual(['Placed the stackable version'])
    clickSnackbarAction(0, 'Undo')
    expect(useBoundStore.getState().boardPieces).toEqual(board.boardPieces)
  })

  it('switches a non-stackable short wall pen to the stackable version on a stack', () => {
    const { board, hex, addon } = onAddon(Pieces.laurWallShortStackable, 0)
    useBoundStore.setState({
      terrainConstraintSource: 'inventoryFile',
      customConstraintInventoryFileName: 'test-inventory.csv',
      customConstraintInventory: {
        [Pieces.laurWallShort]: 2,
        [Pieces.laurWallShortStackable]: 2,
      },
    })
    const result = clickWithPen({
      board,
      pieceID: Pieces.laurWallShort,
      hex,
    })
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      inventoryID: Pieces.laurWallShortStackable,
      altitude: 9,
    })
    expect(evaluateLaurAddonConflicts([addon, result.added[0]], {})).toEqual([])
    expect(snackbarMessages()).toEqual(['Placed the stackable version'])
  })

  it('switches a non-stackable long wall pen to the stackable version on a stack', () => {
    const { board, hex, addon } = onAddon(Pieces.laurWallLongStackable, 0.5)
    const result = clickWithPen({
      board,
      pieceID: Pieces.laurWallLong,
      hex,
      rotation: 0.5,
    })
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      inventoryID: Pieces.laurWallLongStackable,
      altitude: 9,
    })
    expect(evaluateLaurAddonConflicts([addon, result.added[0]], {})).toEqual([])
    expect(snackbarMessages()).toEqual(['Placed the stackable version'])
  })

  it('asks before switching when the stackable variant is out of inventory', () => {
    const { board, hex } = onAddon(Pieces.laurWallShortStackable, 0)
    useBoundStore.setState({
      terrainConstraintSource: 'inventoryFile',
      customConstraintInventoryFileName: 'test-inventory.csv',
      customConstraintInventory: {
        [Pieces.laurWallShort]: 2,
        [Pieces.laurWallShortStackable]: 0,
      },
    })
    const result = clickWithPen({
      board,
      pieceID: Pieces.laurWallShort,
      hex,
    })
    expect(result.added).toEqual([])
    expect(snackbar.mock.calls[0]?.[0]).toMatchObject({
      autoHideDuration: 10000,
    })
    expect(useBoundStore.getState().penMode).toBe(Pieces.laurWallShort)
    expect(snackbarMessages()).toEqual([
      'Non-stackable Laur pieces cannot be stacked, and their stackable versions are not in your inventory.',
    ])
    clickSnackbarAction(0, 'Switch anyway')
    expect(useBoundStore.getState().penMode).toBe(Pieces.laurWallShortStackable)
    const boardPieces = useBoundStore.getState().boardPieces
    expect(boardPieces[boardPieces.length - 1]).toMatchObject({
      inventoryID: Pieces.laurWallShortStackable,
      altitude: 9,
    })
    expect(snackbarMessages()).toEqual([
      'Non-stackable Laur pieces cannot be stacked, and their stackable versions are not in your inventory.',
      'Placed the stackable version',
    ])
  })

  it('undo takes a click placement back off the board', () => {
    const table = withGrassFloor(makeTable(9))
    const hex = hexAt(table, table.center, 1) as BoardHex
    const result = clickWithPen({ board: table, pieceID: 'tr10', hex })
    expect(result.added).toHaveLength(1)
    useBoundStore.temporal.getState().undo()
    const { boardPieces, boardHexes } = useBoundStore.getState()
    expect(boardPieces).toEqual(table.boardPieces)
    expect(boardHexes).toEqual(table.boardHexes)
  })

  /**
   * ShipBow.tsx used to hand the handler an empty object (`{}`) when its
   * deck was clicked with any pen but solid land, and the handler threw
   * reading `hex.pieceID`. ShipBow now ignores those clicks the way ShipWall
   * does, and the resolver ignores a pointer that is not a hex. (Was a
   * KNOWN GAP.)
   */
  it('clicking a ship bow deck with a tree pen does nothing', () => {
    const table = withGrassFloor(makeTable(9))
    const result = clickWithPen({
      board: table,
      pieceID: 'tr10',
      hex: {} as BoardHex,
    })
    expect(result.added).toEqual([])
    expect(result.selectedPieceIDs).toEqual([SELECTED_BEFORE_CLICK])
    expect(snackbarMessages()).toEqual([])
  })

  it('a piece that would hang off the map shows the message and places nothing', () => {
    const table = withGrassFloor(makeTable(9))
    const corner = hexAt(table, { q: 0, r: 0, s: 0 }, 1) as BoardHex
    const result = clickWithPen({ board: table, pieceID: 'g7', hex: corner })
    expect(result.added).toEqual([])
    expect(result.board.boardHexes).toEqual(table.boardHexes)
    expect(result.selectedPieceIDs).toEqual([SELECTED_BEFORE_CLICK])
    expect(snackbarMessages()).toEqual([
      'That piece would hang off the edge of the map.',
    ])
  })

  it('a battlement on the map edge facing out is still placed (it sits on the edge)', () => {
    const table = withGrassFloor(makeTable(9))
    const corner = hexAt(table, { q: 0, r: 0, s: 0 }, 1) as BoardHex
    // rotation 3 points west, off the map
    const result = clickWithPen({
      board: table,
      pieceID: 'bt',
      hex: corner,
      rotation: 3,
    })
    expect(result.added).toHaveLength(1)
    expect(snackbarMessages()).toEqual([])
  })

  /**
   * The only things that connect to a castle wall's top are the bottom of
   * another castle wall (without its base) and a wall-walk tile. Everything
   * else is refused with a message and places nothing. (Was a KNOWN GAP:
   * the castle-wall rule put any pen on the wall cap.)
   */
  it.each(['bt', 'rw', 'rl', 'g1', 'y0', 'tr10', 'ld'])(
    'only a castle wall or wall walk can go on a castle wall top, not %s',
    (pieceID) => {
      const { board, hex } = onCastleWall()
      const result = clickWithPen({ board, pieceID, hex })
      expect(result.added).toEqual([])
      expect(result.selectedPieceIDs).toEqual([SELECTED_BEFORE_CLICK])
      expect(snackbarMessages()).toEqual([
        'Only a castle wall or wall walk fits on a castle wall.',
      ])
    },
  )

  it.each(['lws', 'lwa'])(
    'a Laur add-on (%s) can be placed on a castle wall',
    (pieceID) => {
      const { board, hex } = onCastleWall()
      const result = clickWithPen({ board, pieceID, hex })
      expect(result.added).toHaveLength(1)
      expect(snackbarMessages()).toEqual([])
    },
  )

  /**
   * A triangle pillar cannot stack on a square pillar, or the other way
   * round. (Was a KNOWN GAP: it was placed at the lower pillar's base.)
   */
  it.each([
    { pieceID: 'lwt', on: 'square', setup: onPillar },
    { pieceID: 'lwp', on: 'triangle', setup: onTrianglePillar },
  ])(
    'a $pieceID pillar clicked on a $on pillar is not placed',
    ({ pieceID, setup }) => {
      const { board, hex } = setup()
      const result = clickWithPen({ board, pieceID, hex })
      expect(result.added).toEqual([])
      expect(snackbarMessages()).toEqual([
        'Triangle and square pillars do not stack.',
      ])
    },
  )
})

import { afterEach, describe, expect, it } from 'vitest'
import {
  aimBattlementEdge,
  getBattlementPenAim,
  getBattlementOuterEdges,
  paintBattlementOuterEdges,
} from '../data/battlementPlacement'
import { getHexEdgeMidpoint } from '../data/fortressBannerAim'
import { getPieceEdgeId } from '../data/hexGrid/pieceFeatures'
import { piecesSoFar } from '../data/pieces'
import { getPlacementPolicy, resolvePlacement } from '../data/placement'
import { getPlacementPreviewState } from '../data/placementPreview'
import getPieceTemplateCoords from '../data/rotationTransforms'
import useBoundStore from '../store/store'
import type { BoardHex } from '../types'
import { Pieces } from '../types'
import { hexUtilsGetNeighborForRotation, cubeToPixel } from '../utils/hex-utils'
import { placeFromGesture } from '../world/mapDisplayClickHandler'
import {
  type Board,
  hexAt,
  makeTable,
  place,
  withGrassFloor,
} from './helpers/board'

const initialState = useBoundStore.getState()

afterEach(() => {
  useBoundStore.setState(initialState)
  useBoundStore.temporal.getState().clear()
})

function addTile(
  board: Board,
  pieceID: string,
  at: { q: number; r: number; s: number },
  altitude = 1,
) {
  const result = place({
    board,
    pieceID,
    at,
    altitude,
    permissive: true,
  })
  if (result.error) throw new Error(result.error.message)
  return result.board
}

function topHexes(
  board: Board,
  pieceID: string,
  at: { q: number; r: number; s: number },
) {
  return getPieceTemplateCoords({
    clickedHex: at,
    rotation: 0,
    template: piecesSoFar[pieceID].template,
    isVsTile: false,
  }).map((coords) => {
    const hex = hexAt(board, coords, 2)
    if (!hex) throw new Error(`Missing tile top at ${coords.q},${coords.r}`)
    return hex
  })
}

function edgeSet(board: Board, hex: BoardHex | undefined) {
  if (!hex) throw new Error('Missing hovered hex')
  return getBattlementOuterEdges(hex, board)
}

describe('battlement outer edges', () => {
  it.each([
    [Pieces.grass1, 6],
    [Pieces.grass7, 18],
    [Pieces.grass24, undefined],
  ])('finds every outside edge of a %s tile', (pieceID, perimeter) => {
    const floor = withGrassFloor(makeTable(15))
    const board = addTile(floor, pieceID, floor.center)
    const hexes = topHexes(board, pieceID, floor.center)
    const covered = new Set(hexes.map(({ q, r, s }) => `${q},${r},${s}`))
    const expected = hexes.flatMap((hex) =>
      Array.from({ length: 6 }, (_, edge) => {
        const step = hexUtilsGetNeighborForRotation(edge)
        const neighbor = `${hex.q + step.q},${hex.r + step.r},${hex.s + step.s}`
        return covered.has(neighbor)
          ? null
          : `${hex.q},${hex.r},${hex.s}:${edge}`
      }).filter((value): value is string => value !== null),
    )
    const actual = hexes.flatMap((hex) =>
      edgeSet(board, hex).map((edge) => `${hex.q},${hex.r},${hex.s}:${edge}`),
    )

    expect(actual).toEqual(expected)
    if (perimeter !== undefined) expect(actual).toHaveLength(perimeter)
  })

  it('leaves no battlement edge beside higher land', () => {
    const floor = withGrassFloor(makeTable(9))
    const board = addTile(floor, Pieces.grass1, floor.center)
    const next = hexUtilsGetNeighborForRotation(2)
    const higherCoords = {
      q: floor.center.q + next.q,
      r: floor.center.r + next.r,
      s: floor.center.s + next.s,
    }
    const raised = addTile(board, Pieces.grass1, higherCoords, 2)
    const hex = hexAt(raised, floor.center, 2)

    expect(edgeSet(raised, hex)).not.toContain(2)
    expect(edgeSet(raised, hex)).toHaveLength(5)
  })

  it('leaves no battlement between same-height tiles', () => {
    const floor = withGrassFloor(makeTable(9))
    const next = hexUtilsGetNeighborForRotation(4)
    const neighborCoords = {
      q: floor.center.q + next.q,
      r: floor.center.r + next.r,
      s: floor.center.s + next.s,
    }
    const board = addTile(
      addTile(floor, Pieces.grass1, floor.center),
      Pieces.grass1,
      neighborCoords,
    )
    const hex = hexAt(board, floor.center, 2)

    expect(edgeSet(board, hex)).not.toContain(4)
    expect(edgeSet(board, hex)).toHaveLength(5)
  })

  it('excludes an edge already carrying a battlement', () => {
    const floor = withGrassFloor(makeTable(9))
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const resolution = resolvePlacement(
      piecesSoFar[Pieces.battlement],
      hex,
      3,
      board,
    )
    if ('blocked' in resolution) throw new Error(resolution.blocked)
    const placed = place({
      board,
      pieceID: Pieces.battlement,
      at: resolution.coords,
      altitude: resolution.altitude,
      rotation: resolution.rotation,
      uid: 'existing-battlement',
      permissive: true,
    })

    expect(edgeSet(placed.board, hex)).not.toContain(3)
  })

  it('allows an outer battlement at the fixed map rim', () => {
    const table = makeTable(7)
    const floor = withGrassFloor(table)
    const rim = Object.values(floor.boardHexes)
      .filter((hex) => hex.altitude === 0)
      .find((hex) =>
        Array.from({ length: 6 }, (_, edge) => {
          const step = hexUtilsGetNeighborForRotation(edge)
          return !hexAt(
            floor,
            {
              q: hex.q + step.q,
              r: hex.r + step.r,
              s: hex.s + step.s,
            },
            0,
          )
        }).some(Boolean),
      )
    if (!rim) throw new Error('Missing fixed-map rim hex')
    const board = addTile(floor, Pieces.grass1, rim, 1)
    const hex = hexAt(board, rim, 2)
    if (!hex) throw new Error('Missing rim tile top')
    const rimEdge = Array.from({ length: 6 }, (_, edge) => {
      const step = hexUtilsGetNeighborForRotation(edge)
      return hexAt(
        floor,
        {
          q: rim.q + step.q,
          r: rim.r + step.r,
          s: rim.s + step.s,
        },
        0,
      )
        ? -1
        : edge
    }).find((edge) => edge >= 0)

    expect(rimEdge).toBeDefined()
    expect(edgeSet(board, hex)).toContain(rimEdge)
  })
})

describe('aiming battlements at edges', () => {
  const floor = withGrassFloor(makeTable(9))
  const board = addTile(floor, Pieces.grass1, floor.center)
  const hex = hexAt(board, floor.center, 2)
  if (!hex) throw new Error('Missing tile top')

  it('takes the nearest outer edge and keeps it around the edge boundary', () => {
    const first = aimBattlementEdge(
      null,
      hex,
      getHexEdgeMidpoint(hex, 4),
      [1, 4],
      1,
    )
    const edge0 = getHexEdgeMidpoint(hex, 0)
    const edge1 = getHexEdgeMidpoint(hex, 1)
    const boundary = {
      x: (edge0.x + edge1.x) / 2,
      z: (edge0.z + edge1.z) / 2,
    }
    const previous = {
      hexID: hex.id,
      fits: [0, 1],
      over: 0,
      rotation: 0,
    }
    const held = aimBattlementEdge(previous, hex, boundary, [0, 1], 1)

    expect(first.over).toBe(4)
    expect(held.over).toBe(0)
  })

  it('uses the pen rotation at the center and without a pointer', () => {
    const prior = {
      hexID: hex.id,
      fits: [0, 3],
      over: 0,
      rotation: 0,
    }
    const center = cubeToPixel(hex)

    expect(
      aimBattlementEdge(prior, hex, { x: center.x, z: center.y }, [0, 3], 3)
        .rotation,
    ).toBe(3)
    expect(
      aimBattlementEdge(prior, hex, { x: center.x, z: center.y }, [0, 3], 2)
        .rotation,
    ).toBe(2)
    expect(aimBattlementEdge(prior, hex, undefined, [0, 3], 4).rotation).toBe(4)
  })

  it('falls back to the nearest edge when no outer edge fits', () => {
    const aim = aimBattlementEdge(null, hex, getHexEdgeMidpoint(hex, 5), [], 0)

    expect(aim.over).toBe(5)
  })

  it('places the edge selected by the pen preview', () => {
    const placementBoard = {
      ...board,
      hexMap: useBoundStore.getState().hexMap,
      setsUsed: useBoundStore.getState().hexMap.setsUsed,
    }
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
    })
    const point = getHexEdgeMidpoint(hex, 4)
    const policy = getPlacementPolicy(
      useBoundStore.getState().cameraMode,
      useBoundStore.getState().viewingLevel,
    )
    const aim = getBattlementPenAim(hex, point, 0, placementBoard, policy)
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.battlement],
      hex,
      aim.rotation,
      placementBoard,
      point,
      true,
      policy,
    )
    if ('blocked' in preview.resolution) {
      throw new Error(preview.resolution.blocked)
    }
    const expectedEdge = getPieceEdgeId({
      inventoryID: Pieces.battlement,
      pieceCoords: preview.resolution.coords,
      rotation: preview.resolution.rotation,
    })

    placeFromGesture(Pieces.battlement, 0, hex, point)

    const placed = useBoundStore
      .getState()
      .boardPieces.find((piece) => piece.inventoryID === Pieces.battlement)
    expect(placed && getPieceEdgeId(placed)).toBe(expectedEdge)
  })
})

describe('painting battlements along a ledge', () => {
  it('coats the outside of a tile, including its corners', () => {
    const floor = withGrassFloor(makeTable(9))
    let board = addTile(floor, Pieces.grass7, floor.center)
    const hexes = topHexes(board, Pieces.grass7, floor.center)
    let placed = 0
    for (const hex of hexes) {
      placed += paintBattlementOuterEdges(
        hex,
        () => board,
        undefined,
        (rotation) => {
          const resolution = resolvePlacement(
            piecesSoFar[Pieces.battlement],
            hex,
            rotation,
            board,
          )
          if ('blocked' in resolution) return 'skip'
          const result = place({
            board,
            pieceID: Pieces.battlement,
            at: resolution.coords,
            altitude: resolution.altitude,
            rotation: resolution.rotation,
            permissive: true,
          })
          if (result.error) return 'skip'
          board = result.board
          return 'placed'
        },
      )
    }

    expect(placed).toBe(18)
    expect(
      board.boardPieces.filter(
        (piece) => piece.inventoryID === Pieces.battlement,
      ),
    ).toHaveLength(18)
  })

  it('checks again after each placement and stops when stock runs out', () => {
    const floor = withGrassFloor(makeTable(9))
    let board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    let tries = 0
    const placed = paintBattlementOuterEdges(
      hex,
      () => board,
      undefined,
      (rotation) => {
        tries += 1
        if (tries > 2) return 'stop'
        const resolution = resolvePlacement(
          piecesSoFar[Pieces.battlement],
          hex,
          rotation,
          board,
        )
        if ('blocked' in resolution) return 'skip'
        const result = place({
          board,
          pieceID: Pieces.battlement,
          at: resolution.coords,
          altitude: resolution.altitude,
          rotation: resolution.rotation,
          permissive: true,
        })
        if (result.error) return 'skip'
        board = result.board
        return 'placed'
      },
    )

    expect(placed).toBe(2)
    expect(tries).toBe(3)
    expect(
      board.boardPieces.filter(
        (piece) => piece.inventoryID === Pieces.battlement,
      ),
    ).toHaveLength(2)
  })

  it('can place every edge in one history step', () => {
    const floor = withGrassFloor(makeTable(9))
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const before = structuredClone(board.boardPieces)
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      viewingLevel: 1,
    })
    const history = useBoundStore.temporal.getState()
    history.clear()
    let placedOnce = false
    const placed = paintBattlementOuterEdges(
      hex,
      () => ({
        boardHexes: useBoundStore.getState().boardHexes,
        boardPieces: useBoundStore.getState().boardPieces,
      }),
      undefined,
      (rotation) => {
        const state = useBoundStore.getState()
        const resolution = resolvePlacement(
          piecesSoFar[Pieces.battlement],
          hex,
          rotation,
          {
            boardHexes: state.boardHexes,
            boardPieces: state.boardPieces,
          },
        )
        if ('blocked' in resolution) return 'skip'
        const shouldPause = placedOnce && history.isTracking
        if (shouldPause) history.pause()
        try {
          state.paintTile({
            piece: piecesSoFar[Pieces.battlement],
            clickedHexCoords: resolution.coords,
            altitude: resolution.altitude,
            rotation: resolution.rotation,
          })
        } finally {
          if (shouldPause) history.resume()
        }
        if (state.boardPieces === useBoundStore.getState().boardPieces)
          return 'skip'
        placedOnce = true
        return 'placed'
      },
    )

    expect(placed).toBe(6)
    expect(history.pastStates).toHaveLength(1)
    history.undo()
    expect(useBoundStore.getState().boardPieces).toEqual(before)
  })
})

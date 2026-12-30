import { afterEach, describe, expect, it } from 'vitest'
import {
  aimBattlementEdge,
  getBattlementStrokeEdge,
  getBattlementStrokePath,
  getBattlementPenAim,
  getBattlementOuterEdges,
  paintBattlementStrokeEdge,
} from '../data/battlementPlacement'
import { worldToCube } from '../data/dragMove'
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

function withGrassFloorAt(
  table: ReturnType<typeof makeTable>,
  ...coords: { q: number; r: number; s: number }[]
) {
  let board: Board = table
  for (const at of coords) {
    board = addTile(board, Pieces.grass1, at, 0)
  }
  return { ...board, center: table.center }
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

function battlementEdgeID(board: Board, hex: BoardHex, rotation: number) {
  const resolution = resolvePlacement(
    piecesSoFar[Pieces.battlement],
    hex,
    rotation,
    board,
  )
  if ('blocked' in resolution) throw new Error(resolution.blocked)
  return getPieceEdgeId({
    inventoryID: Pieces.battlement,
    pieceCoords: resolution.coords,
    rotation: resolution.rotation,
  })
}

function pointOnEdge(hex: BoardHex, edge: number) {
  const midpoint = getHexEdgeMidpoint(hex, edge)
  const center = cubeToPixel(hex)
  const dx = center.x - midpoint.x
  const dz = center.y - midpoint.z
  const length = Math.hypot(dx, dz)
  return {
    x: midpoint.x + (dx / length) * 0.1,
    z: midpoint.z + (dz / length) * 0.1,
  }
}

function traceEdge(hex: BoardHex, edge: number) {
  const midpoint = getHexEdgeMidpoint(hex, edge)
  const center = cubeToPixel(hex)
  const inwardX = center.x - midpoint.x
  const inwardZ = center.y - midpoint.z
  const normalLength = Math.hypot(inwardX, inwardZ)
  const tangentX = -inwardZ / normalLength
  const tangentZ = inwardX / normalLength
  return [-0.35, 0.35].map((along) => ({
    x: midpoint.x + (inwardX / normalLength) * 0.1 + tangentX * along,
    z: midpoint.z + (inwardZ / normalLength) * 0.1 + tangentZ * along,
  }))
}

function joinTracedEdges(hex: BoardHex, firstEdge: number, secondEdge: number) {
  const first = traceEdge(hex, firstEdge)
  const second = traceEdge(hex, secondEdge)
  let firstCorner = 0
  let secondCorner = 0
  let closest = Number.POSITIVE_INFINITY
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      const distance = Math.hypot(
        first[i].x - second[j].x,
        first[i].z - second[j].z,
      )
      if (distance < closest) {
        firstCorner = i
        secondCorner = j
        closest = distance
      }
    }
  }
  return [
    first[1 - firstCorner],
    first[firstCorner],
    second[secondCorner],
    second[1 - secondCorner],
  ]
}

function paintPath(initial: Board, events: { x: number; z: number }[]) {
  let board = initial
  let placed = 0
  let previous: { x: number; z: number } | undefined
  for (const point of events) {
    for (const sample of getBattlementStrokePath(previous, point)) {
      const coords = worldToCube(sample.x, sample.z)
      const target = Object.values(board.boardHexes)
        .filter(
          (hex) =>
            hex.q === coords.q && hex.r === coords.r && hex.s === coords.s,
        )
        .sort((a, b) => b.altitude - a.altitude)[0]
      if (target) {
        const result = paintBattlementStrokeEdge(
          target,
          sample,
          () => board,
          undefined,
          (rotation) => {
            const resolution = resolvePlacement(
              piecesSoFar[Pieces.battlement],
              target,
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
        if (result === 'placed') placed += 1
      }
    }
    previous = point
  }
  return {
    board,
    placed,
    battlements: board.boardPieces.filter(
      (piece) => piece.inventoryID === Pieces.battlement,
    ),
  }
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
  it('paints only the outer edge traced by the pointer', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const result = paintPath(board, traceEdge(hex, 2))

    expect(result.placed).toBe(1)
    expect(result.battlements).toHaveLength(1)
    expect(getPieceEdgeId(result.battlements[0])).toBe(
      battlementEdgeID(board, hex, 2),
    )
  })

  it('crosses the middle without painting it and follows a fast path', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    let board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const start = pointOnEdge(hex, 0)
    const end = pointOnEdge(hex, 3)
    const samples = getBattlementStrokePath(start, end)
    const result = paintPath(board, [start, end])

    expect(samples.length).toBeGreaterThan(2)
    expect(
      result.battlements.map((piece) => getPieceEdgeId(piece)).sort(),
    ).toEqual(
      [battlementEdgeID(board, hex, 0), battlementEdgeID(board, hex, 3)].sort(),
    )
    expect(result.placed).toBe(2)
    board = result.board
    expect(edgeSet(board, hex)).toHaveLength(4)
  })

  it('allows several edges of the same hex in one stroke', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const result = paintPath(board, joinTracedEdges(hex, 1, 2))

    expect(result.placed).toBe(2)
    expect(
      result.battlements.map((piece) => getPieceEdgeId(piece)).sort(),
    ).toEqual(
      [battlementEdgeID(board, hex, 1), battlementEdgeID(board, hex, 2)].sort(),
    )
  })

  it('paints no edge when the pointer crosses the hex center', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const pixel = cubeToPixel(hex)
    const center = { x: pixel.x, z: pixel.y }
    const result = paintPath(board, [center])

    expect(getBattlementStrokeEdge(hex, center)).toBeUndefined()
    expect(result.placed).toBe(0)
  })

  it('does not redirect a trace from an occupied outer edge', () => {
    const table = makeTable(9)
    const neighbor = hexUtilsGetNeighborForRotation(0)
    const neighborCoords = {
      q: table.center.q + neighbor.q,
      r: table.center.r + neighbor.r,
      s: table.center.s + neighbor.s,
    }
    const floor = withGrassFloorAt(table, table.center, neighborCoords)
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const adjacent = addTile(board, Pieces.grass1, neighborCoords)
    const result = paintPath(adjacent, traceEdge(hex, 0))

    expect(result.placed).toBe(0)
    expect(result.battlements).toHaveLength(0)
  })

  it('uses the edge-distance limit and ignores the center', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    const board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    const midpoint = getHexEdgeMidpoint(hex, 0)
    const center = cubeToPixel(hex)
    const inwardX = center.x - midpoint.x
    const inwardZ = center.y - midpoint.z
    const inwardLength = Math.hypot(inwardX, inwardZ)
    const pointAt = (distance: number) => ({
      x: midpoint.x + (inwardX / inwardLength) * distance,
      z: midpoint.z + (inwardZ / inwardLength) * distance,
    })

    expect(getBattlementStrokeEdge(hex, pointAt(0.42))).toBe(0)
    expect(getBattlementStrokeEdge(hex, pointAt(0.44))).toBeUndefined()
  })

  it('checks each edge against the updated board and stops at empty stock', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
    let board = addTile(floor, Pieces.grass1, floor.center)
    const hex = hexAt(board, floor.center, 2)
    if (!hex) throw new Error('Missing tile top')
    let tries = 0
    let placed = 0
    const [start, end] = [pointOnEdge(hex, 0), pointOnEdge(hex, 3)]
    for (const point of getBattlementStrokePath(start, end)) {
      const result = paintBattlementStrokeEdge(
        hex,
        point,
        () => board,
        undefined,
        (rotation) => {
          tries += 1
          if (tries > 1) return 'stop'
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
          placed += 1
          return 'placed'
        },
      )
      if (result === 'stop') break
    }

    expect(placed).toBe(1)
    expect(tries).toBe(2)
    const battlement = board.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.battlement,
    )
    if (!battlement) throw new Error('Missing placed battlement')
    expect(getPieceEdgeId(battlement)).toBe(
      battlementEdgeID(addTile(floor, Pieces.grass1, floor.center), hex, 0),
    )
  })

  it('keeps traced edge placements in one history step', () => {
    const table = makeTable(9)
    const floor = withGrassFloorAt(table, table.center)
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
    const [start, end] = [pointOnEdge(hex, 0), pointOnEdge(hex, 3)]
    for (const point of getBattlementStrokePath(start, end)) {
      const state = useBoundStore.getState()
      const coords = worldToCube(point.x, point.z)
      const target = Object.values(state.boardHexes).find(
        (candidate) =>
          candidate.q === coords.q &&
          candidate.r === coords.r &&
          candidate.s === coords.s &&
          candidate.altitude === hex.altitude,
      )
      if (!target) continue
      paintBattlementStrokeEdge(
        target,
        point,
        () => ({
          boardHexes: useBoundStore.getState().boardHexes,
          boardPieces: useBoundStore.getState().boardPieces,
        }),
        undefined,
        (rotation) => {
          const state = useBoundStore.getState()
          const resolution = resolvePlacement(
            piecesSoFar[Pieces.battlement],
            target,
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
    }

    expect(
      useBoundStore
        .getState()
        .boardPieces.filter((piece) => piece.inventoryID === Pieces.battlement),
    ).toHaveLength(2)
    expect(history.pastStates).toHaveLength(1)
    history.undo()
    expect(useBoundStore.getState().boardPieces).toEqual(before)
  })
})

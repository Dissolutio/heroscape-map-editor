import {
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  type CubeCoordinate,
  HexTerrain,
} from '../types'
import { piecesSoFar } from '../data/pieces'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { hexUtilsGetNeighborForRotation } from '../utils/hex-utils'

export type Profile = { move: number; height: number; flying: boolean }
export type Metric = 'points' | 'turns'
export type Surface = CubeCoordinate & {
  id: string
  level: number
  ceiling: number
  road: boolean
  stop?: string
  neighbors: Surface[]
}
export type Step = { space: Surface; cost: number }
export type Leg = { steps: Step[]; cost: number }
export type Route = {
  space: Surface
  points: number
  turns: number
  previous?: Route
  leg?: Leg
}

export function column(p: CubeCoordinate) {
  return `${p.q},${p.r}`
}
export function markerId(p: BoardPiece) {
  return `${column(p.pieceCoords)}@${p.altitude}`
}
export function horizontal(a: CubeCoordinate, b: CubeCoordinate) {
  const q = a.q - b.q,
    r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

export function surfaces(
  hexes: BoardHexes,
  glyphs: BoardPiece[],
  height: number,
) {
  const glyphStops = new Set(
    glyphs
      .filter(
        (g) => piecesSoFar[g.inventoryID]?.terrain === HexTerrain.glyphPower,
      )
      .map(markerId),
  )
  const columns = new Map<string, BoardHex[]>()
  for (const h of Object.values(hexes)) {
    if (h.terrain === HexTerrain.empty) continue
    const k = column(h)
    const stack = columns.get(k) ?? []
    stack.push(h)
    columns.set(k, stack)
  }
  const board = new Map<string, Surface>()
  const stacks = new Map<string, Surface[]>()
  for (const [k, stack] of columns) {
    stack.sort((a, b) => b.altitude - a.altitude)
    const floors: Surface[] = []
    let ceiling = Infinity
    for (const h of stack) {
      const fluid = isFluidTerrainHex(h.terrain)
      const id = `${k}@${h.altitude}`
      if (
        (fluid || isSolidTerrainHex(h.terrain)) &&
        !h.isVerticalClearanceHex &&
        ceiling - h.altitude >= height
      ) {
        const space: Surface = {
          q: h.q,
          r: h.r,
          s: h.s,
          id,
          level: h.altitude - (fluid ? 1 : 0),
          ceiling,
          road:
            h.terrain === HexTerrain.road || h.terrain === HexTerrain.wallWalk,
          stop: glyphStops.has(id)
            ? 'Glyph'
            : h.terrain === HexTerrain.lava
              ? 'Molten lava'
              : h.terrain === HexTerrain.water ||
                  h.terrain === HexTerrain.wellspringWater
                ? 'Water'
                : undefined,
          neighbors: [],
        }
        board.set(id, space)
        floors.push(space)
      }
      ceiling = h.altitude - 1
    }
    if (floors.length) stacks.set(k, floors)
  }
  for (const a of board.values()) {
    for (let i = 0; i < 6; i++) {
      const delta = hexUtilsGetNeighborForRotation(i)
      const adjacent = stacks.get(`${a.q + delta.q},${a.r + delta.r}`)
      if (!adjacent) continue
      for (const b of adjacent) {
        if (b.level - a.level >= height) continue
        // A high deck cannot be entered through its underside.
        if (
          Math.max(a.level, b.level) + height >
          Math.min(a.ceiling, b.ceiling)
        )
          continue
        a.neighbors.push(b)
      }
    }
  }
  return { board, stacks }
}
export type Board = ReturnType<typeof surfaces>

// Each pass keeps its own cheapest arrival. A shortcut off the road cannot
// displace a longer all-road approach that still qualifies for the bonus.
export function oneTurn(board: Board, start: Surface, profile: Profile) {
  const legs = new Map<Surface, Leg>()
  const { move, flying } = profile
  if (move <= 0) return legs
  if (flying) {
    for (let dq = -move; dq <= move; dq++)
      for (
        let dr = Math.max(-move, -move - dq);
        dr <= Math.min(move, move - dq);
        dr++
      ) {
        const stack = board.stacks.get(`${start.q + dq},${start.r + dr}`)
        if (!stack) continue
        for (const space of stack) {
          if (space === start) continue
          const cost = Math.max(1, horizontal(start, space))
          legs.set(space, { cost, steps: [{ space, cost }] })
        }
      }
    return legs
  }
  function walk(roadOnly: boolean) {
    const limit = move + (roadOnly ? 3 : 0)
    const seen = new Map([[start, 0]])
    const queue: { space: Surface; steps: Step[]; cost: number }[] = [
      { space: start, steps: [], cost: 0 },
    ]
    for (const current of queue) {
      if (current.cost !== seen.get(current.space)) continue
      for (const space of current.space.neighbors) {
        if (roadOnly && !space.road) continue
        const step = 1 + Math.max(0, space.level - current.space.level)
        const cost = current.cost + step
        if (cost > limit || cost >= (seen.get(space) ?? Infinity)) continue
        seen.set(space, cost)
        const steps = [...current.steps, { space, cost: step }]
        if (cost < (legs.get(space)?.cost ?? Infinity))
          legs.set(space, { steps, cost })
        if (!space.stop && cost < limit) queue.push({ space, cost, steps })
      }
    }
  }
  walk(false)
  if (start.road) walk(true)
  return legs
}

// Edges span one complete activation. Allow ending early on any reached
// space, e.g. to begin the next activation on a road. A forced stop is
// already an endpoint in oneTurn and cannot spend its remaining movement.
export function planner(board: Board, profile: Profile, metric: Metric) {
  const cache = new Map<Surface, Map<Surface, Leg>>()
  // Keep repeated start-zone searches cheap without retaining every path
  // between every pair of spaces on large boards.
  let cachedSteps = 0
  const secondary = metric === 'points' ? 'turns' : 'points'
  function routes(start: Surface) {
    const root: Route = { space: start, turns: 0, points: 0 }
    const best = new Map<Surface, Route>([[start, root]])
    const queue = [root]
    for (const path of queue) {
      if (best.get(path.space) !== path) continue
      let legs = cache.get(path.space)
      if (!legs) {
        legs = oneTurn(board, path.space, profile)
        if (cachedSteps < 250000) {
          cache.set(path.space, legs)
          for (const leg of legs.values()) cachedSteps += leg.steps.length
        }
      }
      for (const [space, leg] of legs) {
        const old = best.get(space)
        const points = path.points + leg.cost,
          turns = path.turns + 1
        const primary = metric === 'points' ? points : turns
        if (
          old &&
          (old[metric] < primary ||
            (old[metric] === primary &&
              old[secondary] <= (secondary === 'points' ? points : turns)))
        )
          continue
        const next = { space, points, turns, previous: path, leg }
        best.set(space, next)
        queue.push(next)
      }
    }
    return best
  }
  return routes
}

export function itinerary(route: Route) {
  const legs: Leg[] = []
  for (let r: Route | undefined = route; r?.leg; r = r.previous)
    legs.push(r.leg)
  return legs.reverse()
}

export const standard: Profile = { move: 5, height: 5, flying: false }

export function glyphRoutes(
  board: Board,
  profile: Profile,
  metric: Metric,
  starts: BoardPiece[],
  glyphs: BoardPiece[],
) {
  const search = planner(board, profile, metric)
  const byStart = new Map<string, Map<string, Route>>()
  for (const piece of starts) {
    const start = board.board.get(markerId(piece))
    if (!start) continue
    const paths = search(start)
    const results = new Map<string, Route>()
    for (const glyph of glyphs) {
      const end = board.board.get(markerId(glyph))
      const route = end && paths.get(end)
      if (route) results.set(glyph.uid, route)
    }
    byStart.set(piece.uid, results)
  }
  return {
    metric,
    route: (a: BoardPiece, b: BoardPiece) => byStart.get(a.uid)?.get(b.uid),
    measure: (a: BoardPiece, b: BoardPiece) =>
      byStart.get(a.uid)?.get(b.uid)?.[metric] ?? Infinity,
    supported: (piece: BoardPiece) => board.board.has(markerId(piece)),
  }
}
export type Race = ReturnType<typeof glyphRoutes>

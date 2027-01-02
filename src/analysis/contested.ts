import {
  markerId,
  oneTurn,
  type Board,
  type Profile,
  type Route,
  type Surface,
} from './movement'
import type { Zone } from './report'

export type ZoneArrival = {
  zone: Zone
  routes: Map<Surface, Route>
  missing: number
}
export type Contest = { arrivals: ZoneArrival[]; complete: boolean }
export type CellResult = {
  arrivals: { zone: Zone; route?: Route }[]
  winners: Zone[]
  turn?: number
}

/**
 * Multi-source, bounded breadth-first search by activation. Each starting
 * surface costs zero turns. Only the best path to each surface is retained.
 * The generator lets the UI yield between expansions on large maps.
 */
export function* contestSteps(
  board: Board,
  zones: Zone[],
  profile: Profile,
  limit: number,
): Generator<void, Contest> {
  const cache = new Map<Surface, ReturnType<typeof oneTurn>>()
  const arrivals: ZoneArrival[] = []
  for (const zone of zones) {
    const routes = new Map<Surface, Route>()
    const queue: Route[] = []
    let missing = 0
    for (const piece of zone.starts) {
      const space = board.board.get(markerId(piece))
      if (!space) {
        missing++
        continue
      }
      if (!routes.has(space)) {
        const root: Route = { space, turns: 0, points: 0 }
        routes.set(space, root)
        queue.push(root)
      }
    }
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i]
      if (routes.get(current.space) !== current || current.turns >= limit)
        continue
      let legs = cache.get(current.space)
      if (!legs) {
        legs = oneTurn(board, current.space, profile)
        // Bound memory for large boards. Recompute after the cache fills.
        if (cache.size < 1000) cache.set(current.space, legs)
      }
      for (const [space, leg] of legs) {
        const turns = current.turns + 1,
          points = current.points + leg.cost
        const old = routes.get(space)
        if (
          old &&
          (old.turns < turns || (old.turns === turns && old.points <= points))
        )
          continue
        const next: Route = { space, turns, points, previous: current, leg }
        routes.set(space, next)
        queue.push(next)
      }
      yield
    }
    arrivals.push({ zone, routes, missing })
  }
  return { arrivals, complete: arrivals.every((a) => a.missing === 0) }
}

export function cellResult(contest: Contest, space: Surface): CellResult {
  const arrivals = contest.arrivals.map((a) => ({
    zone: a.zone,
    route: a.routes.get(space),
  }))
  const turn = Math.min(...arrivals.map((a) => a.route?.turns ?? Infinity))
  return {
    arrivals,
    winners: Number.isFinite(turn)
      ? arrivals.filter((a) => a.route?.turns === turn).map((a) => a.zone)
      : [],
    turn: Number.isFinite(turn) ? turn : undefined,
  }
}

export function computeContest(
  board: Board,
  zones: Zone[],
  profile: Profile,
  limit: number,
): Contest {
  const iterator = contestSteps(board, zones, profile, limit)
  while (true) {
    const step = iterator.next()
    if (step.done) return step.value
  }
}

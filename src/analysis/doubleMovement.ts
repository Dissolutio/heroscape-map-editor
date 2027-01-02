import { horizontal, type Board, type Profile, type Surface } from './movement'

/** Ordered leading and trailing halves. Flipping exchanges their roles. */
export type Base = { head: Surface; tail: Surface }
export type DoublePath = { base: Base; cost: number; steps: Base[] }
export const baseKey = (base: Base) => `${base.head.id}|${base.tail.id}`
export const sameBase = (a: Base, b: Base) =>
  (a.head === b.head && a.tail === b.tail) ||
  (a.head === b.tail && a.tail === b.head)

/** Adjacency requires horizontal neighbors and overlapping figure heights. */
export function adjacent(
  a: Surface,
  aHeight: number,
  b: Surface,
  bHeight: number,
) {
  return (
    horizontal(a, b) === 1 &&
    a.level < b.level + bHeight &&
    b.level < a.level + aHeight
  )
}
export function validBase(head: Surface, tail: Surface, height: number) {
  return (
    horizontal(head, tail) === 1 &&
    head.level === tail.level &&
    Math.min(head.ceiling, tail.ceiling) - head.level >= height
  )
}
export function startingBases(
  board: Board,
  allowed: Set<string>,
  height: number,
) {
  const result: Base[] = []
  for (const head of board.board.values()) {
    if (!allowed.has(head.id)) continue
    for (const tail of head.neighbors) {
      if (allowed.has(tail.id) && validBase(head, tail, height))
        result.push({ head, tail })
    }
  }
  return result
}
function water(space: Surface) {
  return space.stop === 'Water'
}
function stop(head: Surface, tail: Surface) {
  return (
    head.stop === 'Glyph' ||
    head.stop === 'Molten lava' ||
    (water(head) && water(tail))
  )
}

/**
 * One activation, with free flips. Intermediate halves may be on different
 * levels but an activation can end only on a level, supported base.
 */
export function doubleTurn(board: Board, start: Base, profile: Profile) {
  const result = new Map<string, DoublePath>()
  if (!validBase(start.head, start.tail, profile.height)) return result
  if (profile.flying) {
    type Point = { q: number; r: number }
    type Flight = { head: Point; tail: Point; cost: number }
    const coordinateKey = (a: Point, b: Point) => `${a.q},${a.r}|${b.q},${b.r}`
    const queue: Flight[] = [{ head: start.head, tail: start.tail, cost: 0 }]
    const seen = new Map<string, number>()
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i]
      const key = coordinateKey(item.head, item.tail)
      if (seen.has(key)) continue
      seen.set(key, item.cost)
      const flipped = coordinateKey(item.tail, item.head)
      if (!seen.has(flipped))
        queue.splice(i + 1, 0, {
          head: item.tail,
          tail: item.head,
          cost: item.cost,
        })
      if (item.cost >= profile.move) continue
      for (const [dq, dr] of [
        [1, 0],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [0, -1],
        [1, -1],
      ]) {
        const head = { q: item.head.q + dq, r: item.head.r + dr }
        if (head.q === item.tail.q && head.r === item.tail.r) continue
        if (!seen.has(coordinateKey(head, item.head)))
          queue.push({ head, tail: item.head, cost: item.cost + 1 })
      }
    }
    const all = new Set(board.board.keys())
    for (const base of startingBases(board, all, profile.height)) {
      const cost = seen.get(coordinateKey(base.head, base.tail))
      if (cost !== undefined)
        result.set(baseKey(base), { base, cost, steps: cost ? [base] : [] })
    }
    return result
  }
  const best = new Map<string, number>()
  type Node = DoublePath & { road: boolean; stopped: boolean }
  const queue: Node[] = [
    {
      base: start,
      cost: 0,
      steps: [],
      road: start.head.road && start.tail.road,
      stopped: false,
    },
  ]
  function add(node: Node) {
    const key =
      baseKey(node.base) +
      (node.road ? ':road' : ':normal') +
      (node.stopped ? ':stop' : '')
    if (node.cost >= (best.get(key) ?? Infinity)) return
    best.set(key, node.cost)
    queue.push(node)
  }
  best.set(baseKey(start) + (queue[0].road ? ':road' : ':normal'), 0)
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]
    const { head, tail } = current.base
    if (validBase(head, tail, profile.height)) {
      const key = baseKey(current.base)
      if (current.cost < (result.get(key)?.cost ?? Infinity))
        result.set(key, {
          base: current.base,
          cost: current.cost,
          steps: current.steps,
        })
    }
    add({ ...current, base: { head: tail, tail: head } })
    if (current.stopped) continue
    for (const next of head.neighbors) {
      if (next === tail) continue
      const cost = current.cost + 1 + Math.max(0, next.level - head.level)
      const road = current.road && next.road
      if (cost > profile.move + (road ? 3 : 0)) continue
      const base = { head: next, tail: head }
      if (stop(next, head) && !validBase(next, head, profile.height)) continue
      add({
        base,
        cost,
        steps: [...current.steps, base],
        road,
        stopped: stop(next, head),
      })
    }
  }
  return result
}

export type DoubleRoute = DoublePath & { turns: number; previous?: DoubleRoute }
export function doubleRoutes(
  board: Board,
  start: Base,
  profile: Profile,
  maxTurns = 3,
) {
  const root: DoubleRoute = { base: start, cost: 0, steps: [], turns: 0 }
  const best = new Map<string, DoubleRoute>([[baseKey(start), root]])
  const queue = [root]
  for (let i = 0; i < queue.length; i++) {
    const previous = queue[i]
    if (previous.turns >= maxTurns) continue
    for (const path of doubleTurn(board, previous.base, profile).values()) {
      if (!path.cost) continue
      const turns = previous.turns + 1,
        cost = previous.cost + path.cost
      const key = baseKey(path.base),
        old = best.get(key)
      if (
        old &&
        (old.turns < turns || (old.turns === turns && old.cost <= cost))
      )
        continue
      const next: DoubleRoute = { ...path, cost, turns, previous }
      best.set(key, next)
      queue.push(next)
    }
  }
  return best
}

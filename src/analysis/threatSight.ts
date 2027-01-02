import { lineOfSight, type Blocker, type SightResult } from './sight'
import { column, markerId, type Board, type Surface } from './movement'
import type { Threat } from './threat'

export type SightPair = {
  kind: 'visible' | 'blocked' | 'unavailable'
  result?: SightResult
  source?: Surface
  target?: Surface
}
export const sightKey = (firing: string, target: string) =>
  `${firing}|${target}`

/** Evaluate each actual surface, retaining the successful ray for the map. */
export function evaluateSight(
  scene: Blocker[],
  sources: Surface[],
  targets: Surface[],
  sourceHeight: number,
  targetHeight: number,
): SightPair {
  const usable = (s: Surface, height: number) => s.ceiling - s.level >= height
  const from = sources.filter((s) => usable(s, sourceHeight))
  const to = targets.filter((s) => usable(s, targetHeight))
  if (!from.length || !to.length) return { kind: 'unavailable' }
  let blocked: SightPair | undefined
  for (const source of from)
    for (const target of to) {
      if (source.id === target.id) continue
      const result = lineOfSight(
        scene,
        source,
        target,
        sourceHeight,
        targetHeight,
      )
      if (result.visible) return { kind: 'visible', result, source, target }
      blocked ??= { kind: 'blocked', result, source, target }
    }
  return blocked ?? { kind: 'unavailable' }
}

export function threatSightPairs(threat: Threat, board: Board) {
  const targets = new Map<string, Surface[]>()
  if (threat.splash) {
    for (const piece of threat.defender?.starts ?? []) {
      const space = board.board.get(markerId(piece))
      if (!space) continue
      const key = column(space),
        arr = targets.get(key) ?? []
      arr.push(space)
      targets.set(key, arr)
    }
  } else {
    for (const [key, stack] of board.stacks) targets.set(key, stack)
  }
  const pairs: {
    firing: string
    target: string
    sources: Surface[]
    targets: Surface[]
  }[] = []
  for (const [target, shots] of threat.rawCoverage)
    for (const firing of shots)
      pairs.push({
        firing,
        target,
        sources: [...(threat.firingSurfaces.get(firing)?.values() ?? [])],
        targets: targets.get(target) ?? [],
      })
  return pairs
}

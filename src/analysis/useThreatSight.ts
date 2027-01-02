import { useEffect, useMemo, useState } from 'react'
import type { Threat } from './threat'
import type { Board } from './movement'
import type { Blocker } from './sight'
import {
  evaluateSight,
  sightKey,
  threatSightPairs,
  type SightPair,
} from './threatSight'

type Output = {
  base: Threat
  scene: Blocker[]
  board: Board
  sourceHeight: number
  targetHeight: number
  results: Map<string, SightPair>
}
export type ThreatSight = {
  pending: boolean
  done: number
  total: number
  results?: Map<string, SightPair>
}
export function useThreatSight(
  base: Threat | undefined,
  scene: Blocker[] | undefined,
  board: Board | undefined,
  sourceHeight: number,
  targetHeight: number,
): ThreatSight | undefined {
  const pairs = useMemo(
    () => (base && board ? threatSightPairs(base, board) : undefined),
    [base, board],
  )
  const [output, setOutput] = useState<Output>()
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  useEffect(() => {
    if (!base || !scene || !board || !pairs) return
    const inputs = { base, scene, board, pairs }
    let cancelled = false,
      index = 0
    let timer: ReturnType<typeof setTimeout>
    const results = new Map<string, SightPair>()
    setProgress({ done: 0, total: pairs.length })
    function work() {
      const started = performance.now()
      do {
        const pair = inputs.pairs[index++]
        results.set(
          sightKey(pair.firing, pair.target),
          evaluateSight(
            inputs.scene,
            pair.sources,
            pair.targets,
            sourceHeight,
            targetHeight,
          ),
        )
      } while (index < inputs.pairs.length && performance.now() - started < 12)
      if (cancelled) return
      setProgress({ done: index, total: inputs.pairs.length })
      if (index < inputs.pairs.length) timer = setTimeout(work, 0)
      else
        setOutput({
          base: inputs.base,
          scene: inputs.scene,
          board: inputs.board,
          sourceHeight,
          targetHeight,
          results,
        })
    }
    if (pairs.length) timer = setTimeout(work, 0)
    else setOutput({ base, scene, board, sourceHeight, targetHeight, results })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [base, scene, board, pairs, sourceHeight, targetHeight])
  if (!base || !scene || !board || !pairs) return undefined
  const ready =
    output?.base === base &&
    output.scene === scene &&
    output.board === board &&
    output.sourceHeight === sourceHeight &&
    output.targetHeight === targetHeight
  return {
    pending: !ready,
    done: ready ? pairs.length : progress.done,
    total: pairs.length,
    results: ready ? output.results : undefined,
  }
}

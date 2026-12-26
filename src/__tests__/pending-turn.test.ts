import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cancelPendingTurn,
  commitPendingTurn,
  finishPendingTurn,
  getPendingTurn,
  onTurnCancelled,
  setPendingTurn,
} from '../controls/pendingTurn'

afterEach(() => cancelPendingTurn())

describe('pending turn command boundary', () => {
  it('presents first and commits exactly once, including reentrant subscribers', () => {
    const events: string[] = []
    setPendingTurn({
      steps: 1,
      isCurrent: () => true,
      commit: () => {
        events.push('commit')
        finishPendingTurn()
      },
    })
    events.push('present')
    expect(events).toEqual(['present'])
    finishPendingTurn()
    finishPendingTurn()
    expect(events).toEqual(['present', 'commit'])
  })

  it('replaces quick targets with their total from the committed board', () => {
    const commit = vi.fn()
    for (const delta of [1, 1, -1, -1, -1]) {
      const steps = (getPendingTurn()?.steps ?? 0) + delta
      setPendingTurn({
        steps,
        isCurrent: () => true,
        commit: () => commit(steps),
      })
    }
    commitPendingTurn()
    expect(commit).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it('cancels stale work without invoking commit', () => {
    const commit = vi.fn()
    const cancel = vi.fn()
    const unsubscribe = onTurnCancelled(cancel)
    setPendingTurn({ steps: 1, isCurrent: () => false, commit })
    finishPendingTurn()
    expect(commit).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledOnce()
    unsubscribe()
  })

  it('accepts new input after commit while presentation still holds the old pose', () => {
    const first = vi.fn()
    const second = vi.fn()
    setPendingTurn({ steps: 1, isCurrent: () => true, commit: first })
    commitPendingTurn()
    expect(getPendingTurn()).toBeUndefined()
    setPendingTurn({ steps: -1, isCurrent: () => true, commit: second })
    commitPendingTurn()
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
  })
})

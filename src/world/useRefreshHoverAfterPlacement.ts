import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { endPlacementRest, usePlacementRest } from './placementRest'

/** Longer than the delay usePieceHoverState waits before it stores a hover. */
const HOVER_SETTLE_MS = 90

/**
 * After a piece is placed under a still mouse, looks again at what the mouse
 * is over: usually the top of the new piece.
 */
export function useRefreshHoverAfterPlacement() {
  const rest = usePlacementRest((state) => state.rest)
  const getThree = useThree((state) => state.get)
  useEffect(() => {
    if (!rest) return
    let timeout: number | undefined
    // The first frame draws the new piece; the second one can hit it.
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        const { events, internal } = getThree()
        const last = internal.lastEvent.current
        if (last && (!('pointerType' in last) || last.pointerType === 'mouse'))
          events.update?.()
        if (rest.cameraMode === 'birdsEye') return
        timeout = window.setTimeout(
          () => endPlacementRest(rest),
          HOVER_SETTLE_MS,
        )
      })
    })
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
    }
  }, [rest, getThree])
}

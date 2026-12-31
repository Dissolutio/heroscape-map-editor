import { useEffect, useRef, useState } from 'react'
import useBoundStore from '../../store/store'

const placementHintKey = 'dock-placement-hint-seen'
const paintHintKey = 'dock-paint-hint-seen'
const placementHint = 'Pull a piece onto the map'
const paintHint = 'Use Paint to paint with the Active Piece.'

function hasSeenDockHint(key: string) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function markDockHintSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    return
  }
}

function initialDockHint() {
  if (!hasSeenDockHint(placementHintKey)) return placementHint
  if (!hasSeenDockHint(paintHintKey)) return paintHint
  return null
}

/** The first-visit hints: pull a piece, then paint with one. */
export function useDockHint(painting: boolean) {
  const [hint, setHint] = useState(initialDockHint)
  const dragging = useBoundStore(
    (s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview,
  )
  const pieceCount = useBoundStore(
    (s) => s.boardPieces.length + (s.hexMap.objectiveMarkers?.length ?? 0),
  )
  const countAtDragStart = useRef<number>()
  useEffect(() => {
    if (dragging && countAtDragStart.current === undefined) {
      countAtDragStart.current = pieceCount
      return
    }
    if (dragging || countAtDragStart.current === undefined) return
    const placed = pieceCount > countAtDragStart.current
    countAtDragStart.current = undefined
    if (!placed) return
    markDockHintSeen(placementHintKey)
    if (!hasSeenDockHint(paintHintKey)) {
      markDockHintSeen(paintHintKey)
      setHint(paintHint)
    } else {
      setHint(null)
    }
  }, [dragging, pieceCount])
  useEffect(() => {
    if (painting && hint === paintHint) setHint(null)
  }, [hint, painting])
  return hint
}

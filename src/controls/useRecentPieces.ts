import { useEffect, useState } from 'react'
import { isPlacementPenMode } from '../data/penMode'
import useBoundStore from '../store/store'
import { addRecentPiece } from './piecePickerOptions'

export function useRecentPieces() {
  const [recent, setRecent] = useState<string[]>([])
  useEffect(
    () =>
      useBoundStore.subscribe((state, previous) => {
        if (
          state.penMode === previous.penMode ||
          !isPlacementPenMode(state.penMode)
        )
          return
        setRecent((items) => addRecentPiece(items, state.penMode))
      }),
    [],
  )
  return recent
}

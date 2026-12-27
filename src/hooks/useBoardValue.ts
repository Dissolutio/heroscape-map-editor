import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import useBoundStore, { type AppState } from '../store/store'

/**
 * Something derived from the board, for components drawn once per hex or
 * piece: a board change redraws them only when their value changed. Selectors
 * run on every store change, hover included, so `read` runs only for a new
 * board or new `inputs`. `inputs` is everything else `read` uses.
 */
export function useBoardValue<T>(
  read: (
    boardHexes: AppState['boardHexes'],
    boardPieces: AppState['boardPieces'],
  ) => T,
  inputs: readonly unknown[],
) {
  const selector = useMemo(() => {
    let hexes: AppState['boardHexes'] | undefined
    let pieces: AppState['boardPieces'] | undefined
    let value: T
    return (s: AppState) => {
      if (s.boardHexes !== hexes || s.boardPieces !== pieces) {
        hexes = s.boardHexes
        pieces = s.boardPieces
        value = read(hexes, pieces)
      }
      return value
    }
    // biome-ignore lint/correctness/useExhaustiveDependencies: `inputs` stands for what `read` closes over
  }, inputs)
  return useBoundStore(useShallow(selector))
}

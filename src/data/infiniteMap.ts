import type { BoardPieces, HexMap } from '../types'
import { type ContentBounds, getContentBounds } from './contentBounds'

/** `infinite` is a map size choice beside `rectangle` and `hexagon`. */
export const INFINITE_MAP_SHAPE = 'infinite'

/**
 * What to frame, light and lay the table under on an infinite map: the
 * content, since there is no table size. Fixed-size maps return undefined and
 * keep using their own size, so their framing never changes.
 */
export function getInfiniteMapContentBounds(
  hexMap: Pick<HexMap, 'shape' | 'objectiveMarkers'>,
  boardPieces: BoardPieces,
): ContentBounds | undefined {
  return hexMap.shape === INFINITE_MAP_SHAPE
    ? getContentBounds(boardPieces, hexMap.objectiveMarkers)
    : undefined
}

import { TOUCH_FIRST_MEDIA_QUERY } from '../hooks/useMediaQuery'

export function shouldDragPlacedPieces(
  movePiecesEnabled: boolean,
  touchFirst = typeof window !== 'undefined' &&
    window.matchMedia?.(TOUCH_FIRST_MEDIA_QUERY).matches === true,
) {
  return movePiecesEnabled || !touchFirst
}

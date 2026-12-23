import { Pieces } from '../types'

export type ScreenPoint = { x: number; y: number }

export type BoxSelectionCandidate = {
  uid: string
  hexCenters: readonly ScreenPoint[]
  fallbackCenter: ScreenPoint
  visible: boolean
}

export type ScreenRectangle = {
  left: number
  top: number
  right: number
  bottom: number
}

export function hasAdditionalNonTouchButtons(
  pointerType: string,
  buttons: number,
): boolean {
  return pointerType !== 'touch' && (buttons & ~1) !== 0
}

export function excludeBoxSelectionMarkers<T extends { inventoryID: string }>(
  pieces: readonly T[],
): T[] {
  return pieces.filter(({ inventoryID }) => inventoryID !== Pieces.voidMarker)
}

export function normalizeScreenRectangle(
  first: ScreenPoint,
  second: ScreenPoint,
): ScreenRectangle {
  return {
    left: Math.min(first.x, second.x),
    top: Math.min(first.y, second.y),
    right: Math.max(first.x, second.x),
    bottom: Math.max(first.y, second.y),
  }
}

function isInside(point: ScreenPoint, rectangle: ScreenRectangle) {
  return (
    point.x >= rectangle.left &&
    point.x <= rectangle.right &&
    point.y >= rectangle.top &&
    point.y <= rectangle.bottom
  )
}

/** Return visible pieces with at least one hex center in the rectangle. */
export function getPieceUIDsInRectangle(
  candidates: readonly BoxSelectionCandidate[],
  first: ScreenPoint,
  second: ScreenPoint,
): string[] {
  const rectangle = normalizeScreenRectangle(first, second)
  return candidates
    .filter((candidate) => {
      if (!candidate.visible) return false
      const centers = candidate.hexCenters.length
        ? candidate.hexCenters
        : [candidate.fallbackCenter]
      return centers.some((center) => isInside(center, rectangle))
    })
    .map(({ uid }) => uid)
}

/** Add hit pieces and their Shift-click-equivalent seated groups, without toggling. */
export function addBoxSelectionGroups(
  currentSelection: readonly string[],
  hitUIDs: readonly string[],
  getGroupUIDs: (uid: string) => readonly string[],
): string[] {
  const next = [...currentSelection]
  const selected = new Set(currentSelection)
  for (const uid of hitUIDs) {
    for (const groupUID of getGroupUIDs(uid)) {
      if (selected.has(groupUID)) continue
      selected.add(groupUID)
      next.push(groupUID)
    }
  }
  return next
}

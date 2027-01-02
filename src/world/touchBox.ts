import type { ScreenPoint, ScreenRectangle } from './boxSelection'

export const BOX_HANDLE_SIZE = 44
export const MIN_BOX_SIZE = 48

export type BoxCorner = 'nw' | 'ne' | 'sw' | 'se'
export type BoxHit = BoxCorner | 'move' | 'outside'
type Bounds = { width: number; height: number }

const CORNERS: BoxCorner[] = ['nw', 'ne', 'sw', 'se']

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

export function getBoxCorner(box: ScreenRectangle, corner: BoxCorner) {
  return {
    x: corner.endsWith('w') ? box.left : box.right,
    y: corner.startsWith('n') ? box.top : box.bottom,
  }
}

/** Grows a box to the smallest size and brings it inside the canvas. */
export function fitBox(box: ScreenRectangle, bounds: Bounds): ScreenRectangle {
  const side = (from: number, to: number, size: number) => {
    const length = Math.min(size, Math.max(to - from, MIN_BOX_SIZE))
    const start = clamp((from + to - length) / 2, 0, size - length)
    return [start, start + length]
  }
  const [left, right] = side(box.left, box.right, bounds.width)
  const [top, bottom] = side(box.top, box.bottom, bounds.height)
  return { left, top, right, bottom }
}

export function moveBox(
  box: ScreenRectangle,
  dx: number,
  dy: number,
  bounds: Bounds,
): ScreenRectangle {
  const x = clamp(dx, -box.left, bounds.width - box.right)
  const y = clamp(dy, -box.top, bounds.height - box.bottom)
  return {
    left: box.left + x,
    top: box.top + y,
    right: box.right + x,
    bottom: box.bottom + y,
  }
}

/** Drags one corner; the opposite one stays, and the box never flips over. */
export function resizeBox(
  box: ScreenRectangle,
  corner: BoxCorner,
  dx: number,
  dy: number,
  bounds: Bounds,
): ScreenRectangle {
  const next = { ...box }
  if (corner.endsWith('w')) {
    next.left = clamp(box.left + dx, 0, box.right - MIN_BOX_SIZE)
  } else {
    next.right = clamp(box.right + dx, box.left + MIN_BOX_SIZE, bounds.width)
  }
  if (corner.startsWith('n')) {
    next.top = clamp(box.top + dy, 0, box.bottom - MIN_BOX_SIZE)
  } else {
    next.bottom = clamp(box.bottom + dy, box.top + MIN_BOX_SIZE, bounds.height)
  }
  return next
}

/**
 * What a finger takes hold of. The middle half always moves the box, so a
 * small box can still be moved. Each corner has a 44px square, which stays on
 * the canvas and reaches mostly outwards from a small box.
 */
export function hitBox(
  box: ScreenRectangle,
  point: ScreenPoint,
  bounds: Bounds,
): BoxHit {
  const width = box.right - box.left
  const height = box.bottom - box.top
  if (
    Math.abs(point.x - (box.left + box.right) / 2) <= width / 4 &&
    Math.abs(point.y - (box.top + box.bottom) / 2) <= height / 4
  ) {
    return 'move'
  }
  const inZone = (
    value: number,
    edge: number,
    isStart: boolean,
    length: number,
    size: number,
  ) => {
    const inward = Math.min(BOX_HANDLE_SIZE / 2, length / 4)
    const start = clamp(
      isStart ? edge - (BOX_HANDLE_SIZE - inward) : edge - inward,
      0,
      size - BOX_HANDLE_SIZE,
    )
    return value >= start && value <= start + BOX_HANDLE_SIZE
  }
  const distance = (corner: BoxCorner) => {
    const at = getBoxCorner(box, corner)
    return Math.hypot(point.x - at.x, point.y - at.y)
  }
  const [corner] = CORNERS.filter((name) => {
    const at = getBoxCorner(box, name)
    return (
      inZone(point.x, at.x, name.endsWith('w'), width, bounds.width) &&
      inZone(point.y, at.y, name.startsWith('n'), height, bounds.height)
    )
  }).sort((a, b) => distance(a) - distance(b))
  if (corner) return corner
  return point.x >= box.left &&
    point.x <= box.right &&
    point.y >= box.top &&
    point.y <= box.bottom
    ? 'move'
    : 'outside'
}

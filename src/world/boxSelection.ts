export type ScreenPoint = { x: number; y: number }

export type BoxSelectionCandidate = {
  uid: string
  hexCenters: readonly ScreenPoint[]
  fallbackCenter: ScreenPoint
  screenTriangles?: readonly ScreenTriangle[]
  visible: boolean
}

export type ScreenTriangle = readonly [ScreenPoint, ScreenPoint, ScreenPoint]

export type BoxSelectionMode = 'shift' | 'xray' | 'deselect'

/**
 * Shift adds what is in view, Ctrl or Cmd takes pieces out of the selection,
 * and both together add hidden pieces too. Read at gesture start.
 */
export function getBoxSelectionMode(
  shiftKey: boolean,
  ctrlKey: boolean,
  metaKey: boolean,
): BoxSelectionMode | undefined {
  if (ctrlKey || metaKey) return shiftKey ? 'xray' : 'deselect'
  return shiftKey ? 'shift' : undefined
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

function cross(a: ScreenPoint, b: ScreenPoint, c: ScreenPoint) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function segmentsIntersect(
  a: ScreenPoint,
  b: ScreenPoint,
  c: ScreenPoint,
  d: ScreenPoint,
) {
  const abC = cross(a, b, c)
  const abD = cross(a, b, d)
  const cdA = cross(c, d, a)
  const cdB = cross(c, d, b)
  const onSegment = (
    first: ScreenPoint,
    point: ScreenPoint,
    second: ScreenPoint,
  ) =>
    point.x >= Math.min(first.x, second.x) &&
    point.x <= Math.max(first.x, second.x) &&
    point.y >= Math.min(first.y, second.y) &&
    point.y <= Math.max(first.y, second.y)

  if (abC === 0 && onSegment(a, c, b)) return true
  if (abD === 0 && onSegment(a, d, b)) return true
  if (cdA === 0 && onSegment(c, a, d)) return true
  if (cdB === 0 && onSegment(c, b, d)) return true
  return abC < 0 !== abD < 0 && cdA < 0 !== cdB < 0
}

function pointInTriangle(point: ScreenPoint, triangle: ScreenTriangle) {
  const [a, b, c] = triangle
  if (cross(a, b, c) === 0) return false
  const first = cross(a, b, point)
  const second = cross(b, c, point)
  const third = cross(c, a, point)
  return (
    (first >= 0 && second >= 0 && third >= 0) ||
    (first <= 0 && second <= 0 && third <= 0)
  )
}

/** Whether any part of a projected rendered triangle touches the rectangle. */
export function doesTriangleIntersectRectangle(
  triangle: ScreenTriangle,
  rectangle: ScreenRectangle,
) {
  if (triangle.some((point) => isInside(point, rectangle))) return true

  const corners: ScreenPoint[] = [
    { x: rectangle.left, y: rectangle.top },
    { x: rectangle.right, y: rectangle.top },
    { x: rectangle.right, y: rectangle.bottom },
    { x: rectangle.left, y: rectangle.bottom },
  ]
  if (corners.some((corner) => pointInTriangle(corner, triangle))) return true

  const edges = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ] as const
  return edges.some(([first, second]) =>
    triangle.some((point, index) =>
      segmentsIntersect(point, triangle[(index + 1) % 3], first, second),
    ),
  )
}

/** Return visible pieces whose drawn screen-space triangles touch the box. */
export function getPieceUIDsInRectangle(
  candidates: readonly BoxSelectionCandidate[],
  first: ScreenPoint,
  second: ScreenPoint,
  mode: BoxSelectionMode = 'shift',
): string[] {
  const rectangle = normalizeScreenRectangle(first, second)
  return candidates
    .filter((candidate) => {
      if (mode === 'shift' && !candidate.visible) return false
      if (candidate.screenTriangles) {
        return candidate.screenTriangles.some((triangle) =>
          doesTriangleIntersectRectangle(triangle, rectangle),
        )
      }
      const centers = candidate.hexCenters.length
        ? candidate.hexCenters
        : [candidate.fallbackCenter]
      return centers.some((center) => isInside(center, rectangle))
    })
    .map(({ uid }) => uid)
}

/** Take hit pieces out, and the seated groups that were added with them. */
export function removeBoxSelectionGroups(
  currentSelection: readonly string[],
  hitUIDs: readonly string[],
  getGroupUIDs: (uid: string) => readonly string[],
): string[] {
  const removed = new Set(hitUIDs.flatMap((uid) => [uid, ...getGroupUIDs(uid)]))
  return currentSelection.filter((uid) => !removed.has(uid))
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

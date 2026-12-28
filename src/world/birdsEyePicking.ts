import type { BufferGeometry, Intersection, Object3D } from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import type { BoardHex } from '../types'

export function getFlatTileClickHex(
  targetHex: BoardHex,
  uid: string,
  selectPiece: boolean,
) {
  return selectPiece ? { ...targetHex, boardPieceUID: uid } : targetHex
}

export function getFlatGeometryMinimumWidth(
  geometries: readonly (BufferGeometry | undefined)[],
) {
  const points: [number, number][] = []
  for (const geometry of geometries) {
    if (!geometry) continue
    const position = geometry.getAttribute('position')
    for (let index = 0; index < position.count; index += 1) {
      points.push([position.getX(index), position.getZ(index)])
    }
  }
  points.sort(([ax, az], [bx, bz]) => ax - bx || az - bz)
  const cross = ([ax, az]: number[], [bx, bz]: number[], [cx, cz]: number[]) =>
    (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
  const lower: number[][] = []
  for (const point of points) {
    while (
      lower.length > 1 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0
    ) {
      lower.pop()
    }
    lower.push(point)
  }
  const upper: number[][] = []
  for (const point of [...points].reverse()) {
    while (
      upper.length > 1 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0
    ) {
      upper.pop()
    }
    upper.push(point)
  }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)]
  if (hull.length < 2) return 0
  let minimumWidth = Number.POSITIVE_INFINITY
  for (let index = 0; index < hull.length; index += 1) {
    const first = hull[index]
    const second = hull[(index + 1) % hull.length]
    const dx = second[0] - first[0]
    const dz = second[1] - first[1]
    const edgeLength = Math.hypot(dx, dz)
    if (edgeLength === 0) continue
    const normalX = -dz / edgeLength
    const normalZ = dx / edgeLength
    let minimum = Number.POSITIVE_INFINITY
    let maximum = Number.NEGATIVE_INFINITY
    for (const [x, z] of hull) {
      const projection = x * normalX + z * normalZ
      minimum = Math.min(minimum, projection)
      maximum = Math.max(maximum, projection)
    }
    minimumWidth = Math.min(minimumWidth, maximum - minimum)
  }
  return minimumWidth
}

export function expandFlatTriangleForTouch(
  vertices: readonly number[],
  padding: number,
) {
  if (vertices.length !== 9 || padding <= 0) return [...vertices]
  const y = (vertices[1] + vertices[4] + vertices[7]) / 3
  const points = [
    [vertices[0] - padding, vertices[2] - padding],
    [vertices[0] - padding, vertices[2] + padding],
    [vertices[0] + padding, vertices[2] - padding],
    [vertices[0] + padding, vertices[2] + padding],
    [vertices[3] - padding, vertices[5] - padding],
    [vertices[3] - padding, vertices[5] + padding],
    [vertices[3] + padding, vertices[5] - padding],
    [vertices[3] + padding, vertices[5] + padding],
    [vertices[6] - padding, vertices[8] - padding],
    [vertices[6] - padding, vertices[8] + padding],
    [vertices[6] + padding, vertices[8] - padding],
    [vertices[6] + padding, vertices[8] + padding],
  ].sort(([ax, az], [bx, bz]) => ax - bx || az - bz)
  const cross = ([ax, az]: number[], [bx, bz]: number[], [cx, cz]: number[]) =>
    (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
  const lower: number[][] = []
  for (const point of points) {
    while (
      lower.length > 1 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0
    ) {
      lower.pop()
    }
    lower.push(point)
  }
  const upper: number[][] = []
  for (const point of [...points].reverse()) {
    while (
      upper.length > 1 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0
    ) {
      upper.pop()
    }
    upper.push(point)
  }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)]
  const expanded: number[] = []
  for (let index = 1; index < hull.length - 1; index += 1) {
    for (const point of [hull[0], hull[index], hull[index + 1]]) {
      expanded.push(point[0], y, point[1])
    }
  }
  return expanded
}

export function getBirdsEyeObjectVisibility(
  object: Object3D,
): BirdsEyeVisibility | undefined {
  let node: Object3D | null = object
  while (node) {
    const visibility = node.userData.birdsEyeVisibility
    if (
      visibility === 'current' ||
      visibility === 'lower' ||
      visibility === 'ghost'
    ) {
      return visibility
    }
    node = node.parent
  }
}

function isBirdsEyeHitTestOnly(object: Object3D) {
  let node: Object3D | null = object
  while (node) {
    if (node.userData.birdsEyeHitTestOnly === true) return true
    node = node.parent
  }
  return false
}

export function getBirdsEyeIntersectionPieceUID(
  intersection: Intersection,
): string | undefined {
  const { flatTileVertexUIDs } = intersection.object.userData
  const vertexUIDs = flatTileVertexUIDs
  if (Array.isArray(vertexUIDs) && typeof intersection.faceIndex === 'number') {
    const uid = vertexUIDs[intersection.faceIndex * 3]
    if (typeof uid === 'string') return uid
  }

  let node: Object3D | null = intersection.object
  while (node) {
    const uid = node.userData.boardPieceUID
    if (typeof uid === 'string') return uid
    node = node.parent
  }
}

export function filterBirdsEyeIntersections<T extends Intersection>(
  intersections: T[],
): T[] {
  const visible: T[] = []
  const touchShape: T[] = []
  const hitTestOnly: T[] = []
  const other: T[] = []
  for (const hit of intersections) {
    const visibility = getBirdsEyeObjectVisibility(hit.object)
    if (visibility === 'ghost' || visibility === 'lower') continue
    if (hit.object.userData.flatTileHitZone === 'touch') {
      touchShape.push(hit)
    } else if (isBirdsEyeHitTestOnly(hit.object)) {
      hitTestOnly.push(hit)
    } else if (
      visibility === 'current' ||
      hit.object.userData.flatTileHitZone === 'drawn'
    ) {
      visible.push(hit)
    } else {
      other.push(hit)
    }
  }
  return [...visible, ...touchShape, ...hitTestOnly, ...other]
}

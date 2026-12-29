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
  const widths: number[] = []
  for (const geometry of geometries) {
    if (!geometry) continue
    const position = geometry.getAttribute('position')
    const index = geometry.getIndex()
    const edgeCounts = new Map<
      string,
      { first: [number, number]; second: [number, number]; count: number }
    >()
    const point = (vertex: number): [number, number] => [
      position.getX(vertex),
      position.getZ(vertex),
    ]
    const addEdge = (first: [number, number], second: [number, number]) => {
      const firstKey = `${first[0].toFixed(5)},${first[1].toFixed(5)}`
      const secondKey = `${second[0].toFixed(5)},${second[1].toFixed(5)}`
      const key =
        firstKey < secondKey
          ? `${firstKey}|${secondKey}`
          : `${secondKey}|${firstKey}`
      const edge = edgeCounts.get(key)
      if (edge) edge.count += 1
      else edgeCounts.set(key, { first, second, count: 1 })
    }
    const vertexCount = index?.count ?? position.count
    let area = 0
    for (let vertex = 0; vertex < vertexCount; vertex += 3) {
      const triangle = [0, 1, 2].map((corner) =>
        point(index ? index.getX(vertex + corner) : vertex + corner),
      )
      area +=
        Math.abs(
          (triangle[1][0] - triangle[0][0]) *
            (triangle[2][1] - triangle[0][1]) -
            (triangle[1][1] - triangle[0][1]) *
              (triangle[2][0] - triangle[0][0]),
        ) / 2
      addEdge(triangle[0], triangle[1])
      addEdge(triangle[1], triangle[2])
      addEdge(triangle[2], triangle[0])
    }
    const edges = [...edgeCounts.values()]
      .filter(({ count }) => count === 1)
      .map(({ first, second }) => {
        const dx = second[0] - first[0]
        const dz = second[1] - first[1]
        const length = Math.hypot(dx, dz)
        return {
          first,
          second,
          direction: [dx / length, dz / length] as const,
          length,
        }
      })
      .filter(({ length }) => length > 0)
    const perimeter = edges.reduce((sum, edge) => sum + edge.length, 0)
    let strokeWidth = Number.POSITIVE_INFINITY
    const cross = (ax: number, az: number, bx: number, bz: number) =>
      ax * bz - az * bx
    for (const edge of edges) {
      const normalX = -edge.direction[1]
      const normalZ = edge.direction[0]
      const originX = (edge.first[0] + edge.second[0]) / 2
      const originZ = (edge.first[1] + edge.second[1]) / 2
      for (const other of edges) {
        if (edge === other) continue
        const otherX = other.second[0] - other.first[0]
        const otherZ = other.second[1] - other.first[1]
        const denominator = cross(normalX, normalZ, otherX, otherZ)
        if (Math.abs(denominator) < 0.00001) continue
        const offsetX = other.first[0] - originX
        const offsetZ = other.first[1] - originZ
        const distance = cross(offsetX, offsetZ, otherX, otherZ) / denominator
        const edgePosition =
          cross(offsetX, offsetZ, normalX, normalZ) / denominator
        if (edgePosition <= 0.05 || edgePosition >= 0.95) continue
        if (Math.abs(distance) > 0.00001) {
          strokeWidth = Math.min(strokeWidth, Math.abs(distance))
        }
      }
    }
    const areaWidth = perimeter > 0 ? (2 * area) / perimeter : Infinity
    widths.push(Math.min(strokeWidth, areaWidth))
  }
  const finiteWidths = widths.filter(Number.isFinite)
  if (finiteWidths.length > 0) return Math.min(...finiteWidths)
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

export function shouldIgnoreBirdsEyeTouchHit(
  intersection: Intersection,
  pointerType: string,
) {
  return (
    pointerType !== 'touch' &&
    intersection.object.userData.flatTileHitZone === 'touch'
  )
}

export function filterBirdsEyeIntersections<T extends Intersection>(
  intersections: T[],
  includeTouchPadding = true,
  lowerPieceUIDs?: ReadonlySet<string>,
): T[] {
  const visible: T[] = []
  const touchShape: T[] = []
  const hitTestOnly: T[] = []
  const other: T[] = []
  for (const hit of intersections) {
    const visibility = getBirdsEyeObjectVisibility(hit.object)
    if (visibility === 'ghost') continue
    if (visibility === 'lower') {
      if (hasBoardPieceUID(hit.object, lowerPieceUIDs)) other.push(hit)
    } else if (hit.object.userData.flatTileHitZone === 'touch') {
      if (includeTouchPadding) touchShape.push(hit)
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

function hasBoardPieceUID(
  object: Object3D,
  pieceUIDs: ReadonlySet<string> | undefined,
) {
  if (!pieceUIDs) return false
  let node: Object3D | null = object
  while (node) {
    if (pieceUIDs.has(node.userData.boardPieceUID)) return true
    node = node.parent
  }
  return false
}

import type { Color } from 'three'

export type OutlineEdge = {
  start: { x: number; y: number; z: number }
  end: { x: number; y: number; z: number }
}

type Direction = { x: number; z: number }

/** How far each end of an edge moves for every unit of outward offset. */
export type EdgeMiter = { start: Direction; end: Direction }

const pointKey = ({ x, z }: { x: number; z: number }) =>
  `${Math.round(x * 1000)},${Math.round(z * 1000)}`

function getOutwardNormal({ start, end }: OutlineEdge): Direction | undefined {
  const dx = end.x - start.x
  const dz = end.z - start.z
  const length = Math.hypot(dx, dz)
  return length ? { x: dz / length, z: -dx / length } : undefined
}

/**
 * Joins the bands of neighboring edges at a clean corner, inside and outside
 * ones alike. An end with no neighbor stays square.
 */
export function getOutlineMiters(edges: OutlineEdge[]): EdgeMiter[] {
  const normals = edges.map(getOutwardNormal)
  const byStart = new Map(
    edges.map((edge, index) => [pointKey(edge.start), normals[index]]),
  )
  const byEnd = new Map(
    edges.map((edge, index) => [pointKey(edge.end), normals[index]]),
  )
  const join = (normal: Direction, neighbor?: Direction) => {
    if (!neighbor) return normal
    const scale = 1 + normal.x * neighbor.x + normal.z * neighbor.z
    // Edges that double back have no corner to join.
    if (scale < 0.1) return normal
    return {
      x: (normal.x + neighbor.x) / scale,
      z: (normal.z + neighbor.z) / scale,
    }
  }
  return edges.map((edge, index) => {
    const normal = normals[index] ?? { x: 0, z: 0 }
    return {
      start: join(normal, byEnd.get(pointKey(edge.start))),
      end: join(normal, byStart.get(pointKey(edge.end))),
    }
  })
}

export function appendProblemOutlineBand(
  positions: number[],
  colors: number[],
  edge: OutlineEdge,
  color: Color,
  alpha: number,
  innerOffset: number,
  width: number,
  miter?: EdgeMiter,
) {
  const normal = getOutwardNormal(edge)
  if (!normal) return
  const { start, end } = miter ?? { start: normal, end: normal }
  const at = (
    point: OutlineEdge['start'],
    direction: Direction,
    offset: number,
  ) => [
    point.x + direction.x * offset,
    point.y + 0.012,
    point.z + direction.z * offset,
  ]
  const a = at(edge.start, start, innerOffset)
  const b = at(edge.end, end, innerOffset)
  const c = at(edge.end, end, innerOffset + width)
  const d = at(edge.start, start, innerOffset + width)
  for (const point of [a, b, c, a, c, d]) {
    positions.push(...point)
    colors.push(color.r, color.g, color.b, alpha)
  }
}

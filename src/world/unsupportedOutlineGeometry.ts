import type { Color } from 'three'

export type OutlineEdge = {
  start: { x: number; y: number; z: number }
  end: { x: number; y: number; z: number }
}

export function appendProblemOutlineBand(
  positions: number[],
  colors: number[],
  edge: OutlineEdge,
  color: Color,
  alpha: number,
  innerOffset: number,
  width: number,
) {
  const dx = edge.end.x - edge.start.x
  const dz = edge.end.z - edge.start.z
  const length = Math.hypot(dx, dz)
  if (!length) return
  const nx = dz / length
  const nz = -dx / length
  const a = [
    edge.start.x + nx * innerOffset,
    edge.start.y + 0.012,
    edge.start.z + nz * innerOffset,
  ]
  const b = [
    edge.end.x + nx * innerOffset,
    edge.end.y + 0.012,
    edge.end.z + nz * innerOffset,
  ]
  const c = [
    edge.end.x + nx * (innerOffset + width),
    edge.end.y + 0.012,
    edge.end.z + nz * (innerOffset + width),
  ]
  const d = [
    edge.start.x + nx * (innerOffset + width),
    edge.start.y + 0.012,
    edge.start.z + nz * (innerOffset + width),
  ]
  for (const point of [a, b, c, a, c, d]) {
    positions.push(...point)
    colors.push(color.r, color.g, color.b, alpha)
  }
}

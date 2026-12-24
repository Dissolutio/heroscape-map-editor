/**
 * A leaf, frond or other thin sheet as a fan around its middle. Collapsing
 * edges would eat a sheet given only a few faces; a fan keeps its spread.
 */
import type { Vec } from './miniMesh'
import { cross, dot, type Indexed, sub } from './miniSimplify'

const unit = (v: Vec): Vec => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}

/** The direction the points spread most in, by repeated multiplication. */
function widest(points: Vec[], without?: Vec): Vec {
  let axis: Vec = [0.577, 0.211, 0.789]
  for (let round = 0; round < 30; round++) {
    const next: Vec = [0, 0, 0]
    for (const p of points) {
      const along = dot(p, axis)
      for (let k = 0; k < 3; k++) next[k] += p[k] * along
    }
    if (without) {
      const along = dot(next, without)
      for (let k = 0; k < 3; k++) next[k] -= without[k] * along
    }
    axis = unit(next)
  }
  return axis
}

/** The part's own axes, and how far it reaches across its thinnest one. */
export function spread({ vertices, faces }: Indexed) {
  const points = [...new Set(faces.flat())].map((i) => vertices[i])
  const center = [0, 1, 2].map(
    (k) => points.reduce((sum, p) => sum + p[k], 0) / points.length,
  ) as Vec
  const local = points.map((p) => sub(p, center))
  const u = widest(local)
  const v = widest(local, u)
  let w = unit(cross(u, v))
  if (w[1] < 0) w = [-w[0], -w[1], -w[2]]
  const reach = (axis: Vec) => {
    const along = local.map((p) => dot(p, axis))
    return Math.max(...along) - Math.min(...along)
  }
  const size = [reach(u), reach(v), reach(w)]
  return { points, center, u, v: cross(w, u), w, size }
}

/** At most `faces` triangles from the middle to the sheet's far points. */
export function fan(
  { points, center, u, v, w }: ReturnType<typeof spread>,
  faces: number,
): Indexed {
  const rim: ({ p: Vec; r: number } | undefined)[] = new Array(faces)
  let middle = 0
  let near = Infinity
  for (const p of points) {
    const local = sub(p, center)
    const x = dot(local, u)
    const y = dot(local, v)
    const r = Math.hypot(x, y)
    if (r < near) {
      near = r
      middle = dot(local, w)
    }
    const angle = (Math.atan2(y, x) / (Math.PI * 2) + 1) % 1
    const sector = Math.min(faces - 1, Math.floor(angle * faces))
    if (!rim[sector] || r > (rim[sector]?.r ?? 0)) rim[sector] = { p, r }
  }
  const ring = rim.flatMap((entry) => (entry ? [entry.p] : []))
  const hub = [0, 1, 2].map((k) => center[k] + w[k] * middle) as Vec
  const vertices = [hub, ...ring]
  return {
    vertices,
    faces: ring.map((_, i) => [0, i + 1, ((i + 1) % ring.length) + 1]),
  }
}

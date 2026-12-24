/** Fewer triangles for a mini model: vertex clustering, then edge collapses. */
import type { Vec } from './miniMesh'

export type Indexed = { vertices: Vec[]; faces: number[][] }

export const sub = (a: Vec, b: Vec): Vec => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
]
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * Merges the points that share a grid cell (their mean) and drops the faces
 * that become a line or a point, and the doubles.
 */
export function cluster(points: Vec[][], cell: number): Indexed {
  const ids = new Map<string, number>()
  const sums: number[][] = []
  const faces: number[][] = []
  const seen = new Set<string>()
  for (const triangle of points) {
    const face = triangle.map((p) => {
      const key = p.map((v) => Math.round(v / cell)).join(',')
      let id = ids.get(key)
      if (id === undefined) {
        id = sums.length
        ids.set(key, id)
        sums.push([0, 0, 0, 0])
      }
      const sum = sums[id]
      sum[0] += p[0]
      sum[1] += p[1]
      sum[2] += p[2]
      sum[3]++
      return id
    })
    const [a, b, c] = face
    if (a === b || b === c || c === a) continue
    // The same three corners in the same turning order.
    const low = face.indexOf(Math.min(a, b, c))
    const key = [0, 1, 2].map((k) => face[(low + k) % 3]).join(',')
    if (seen.has(key)) continue
    seen.add(key)
    faces.push(face)
  }
  const vertices = sums.map(([x, y, z, n]): Vec => [x / n, y / n, z / n])
  return { vertices, faces }
}

type Quadric = number[]

/** Adds the squared distance to a plane, with a weight. */
function addPlane(q: Quadric, n: Vec, d: number, weight: number) {
  const p = [n[0], n[1], n[2], d]
  let i = 0
  for (let row = 0; row < 4; row++) {
    for (let col = row; col < 4; col++) q[i++] += p[row] * p[col] * weight
  }
}

const evaluate = (q: Quadric, [x, y, z]: Vec) =>
  q[0] * x * x +
  2 * q[1] * x * y +
  2 * q[2] * x * z +
  2 * q[3] * x +
  q[4] * y * y +
  2 * q[5] * y * z +
  2 * q[6] * y +
  q[7] * z * z +
  2 * q[8] * z +
  q[9]

/** The point with the least error, if the planes fix one. */
function solve(q: Quadric): Vec | undefined {
  const [a, b, c, x, d, e, y, f, z] = q
  const det = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c)
  if (Math.abs(det) < 1e-10) return undefined
  return [
    -(x * (d * f - e * e) - b * (y * f - e * z) + c * (y * e - d * z)) / det,
    -(a * (y * f - z * e) - x * (b * f - c * e) + c * (b * z - y * c)) / det,
    -(a * (d * z - e * y) - b * (b * z - y * c) + x * (b * e - d * c)) / det,
  ]
}

type Candidate = {
  cost: number
  a: number
  b: number
  va: number
  vb: number
  point: Vec
}

/** Smallest first; ties by index, so every run collapses the same edges. */
const before = (x: Candidate, y: Candidate) =>
  x.cost !== y.cost ? x.cost < y.cost : x.a !== y.a ? x.a < y.a : x.b < y.b

function push(heap: Candidate[], item: Candidate) {
  let i = heap.push(item) - 1
  while (i > 0) {
    const parent = (i - 1) >> 1
    if (!before(item, heap[parent])) break
    heap[i] = heap[parent]
    i = parent
  }
  heap[i] = item
}

function pop(heap: Candidate[]) {
  const top = heap[0]
  const last = heap.pop() as Candidate
  if (heap.length) {
    let i = 0
    for (;;) {
      let child = 2 * i + 1
      if (child >= heap.length) break
      if (child + 1 < heap.length && before(heap[child + 1], heap[child])) {
        child++
      }
      if (!before(heap[child], last)) break
      heap[i] = heap[child]
      i = child
    }
    heap[i] = last
  }
  return top
}

/** 1 for an equilateral triangle, 0 for a line. */
function quality(a: Vec, b: Vec, c: Vec) {
  const ab = sub(b, a)
  const ac = sub(c, a)
  const bc = sub(c, b)
  const lengths = dot(ab, ab) + dot(ac, ac) + dot(bc, bc)
  return (2 * Math.sqrt(3) * Math.hypot(...cross(ab, ac))) / (lengths || 1)
}

/** Collapses the edges that change the shape least until `target` faces. */
export function collapse(
  { vertices, faces }: Indexed,
  target: number,
): Indexed {
  const points = vertices.map((v): Vec => [...v])
  const alive = faces.map((f) => [...f])
  const around: Set<number>[] = points.map(() => new Set())
  const quadrics: Quadric[] = points.map(() => new Array(10).fill(0))
  const version = points.map(() => 0)
  const gone = faces.map(() => false)
  const normalOf = (f: number[], at = (i: number) => points[i]) =>
    cross(sub(at(f[1]), at(f[0])), sub(at(f[2]), at(f[0])))
  const edges = new Map<string, number[]>()
  alive.forEach((face, i) => {
    const n = normalOf(face)
    const length = Math.hypot(...n)
    for (let k = 0; k < 3; k++) {
      around[face[k]].add(i)
      const [a, b] = [face[k], face[(k + 1) % 3]]
      const key = a < b ? `${a},${b}` : `${b},${a}`
      const list = edges.get(key)
      if (list) list.push(i)
      else edges.set(key, [i])
    }
    if (length < 1e-12) return
    const unit: Vec = [n[0] / length, n[1] / length, n[2] / length]
    for (const v of face) {
      addPlane(quadrics[v], unit, -dot(unit, points[v]), length / 2)
    }
  })
  // An open edge gets a wall through it, so holes don't grow.
  for (const [key, list] of edges) {
    if (list.length !== 1) continue
    const [a, b] = key.split(',').map(Number)
    const edge = sub(points[b], points[a])
    const n = cross(edge, normalOf(alive[list[0]]))
    const length = Math.hypot(...n)
    if (length < 1e-12) continue
    const unit: Vec = [n[0] / length, n[1] / length, n[2] / length]
    for (const v of [a, b]) {
      addPlane(quadrics[v], unit, -dot(unit, points[a]), dot(edge, edge))
    }
  }

  const heap: Candidate[] = []
  const offer = (a: number, b: number) => {
    if (a > b) [a, b] = [b, a]
    const q = quadrics[a].map((v, i) => v + quadrics[b][i])
    const [p, r] = [points[a], points[b]]
    const middle: Vec = [
      (p[0] + r[0]) / 2,
      (p[1] + r[1]) / 2,
      (p[2] + r[2]) / 2,
    ]
    const options = [middle, p, r]
    const best = solve(q)
    // A far-off solution of nearly flat planes would make a spike.
    if (
      best &&
      Math.hypot(...sub(best, middle)) < Math.hypot(...sub(p, r)) * 0.75
    ) {
      options.push(best)
    }
    let point = middle
    let cost = Infinity
    for (const option of options) {
      const error = evaluate(q, option)
      if (error < cost) {
        cost = error
        point = option
      }
    }
    // Long thin faces shade and sort badly: collapse other edges first.
    let worst = 1
    for (const v of [a, b]) {
      for (const i of around[v]) {
        const face = alive[i]
        if (face.includes(a) && face.includes(b)) continue
        const [x, y, z] = face.map((j) =>
          j === a || j === b ? point : points[j],
        )
        worst = Math.min(worst, quality(x, y, z))
      }
    }
    push(heap, {
      cost: Math.max(0, cost) + 1e-6 * (1 - worst) ** 4,
      a,
      b,
      va: version[a],
      vb: version[b],
      point: [...point],
    })
  }
  for (const key of edges.keys()) {
    const [a, b] = key.split(',').map(Number)
    offer(a, b)
  }

  let count = alive.length
  while (count > target && heap.length) {
    const { a, b, va, vb, point, cost } = pop(heap)
    if (version[a] !== va || version[b] !== vb) continue
    // Refuse a collapse that turns a face over.
    const flips = [a, b].some((v) =>
      [...around[v]].some((i) => {
        const face = alive[i]
        if (face.includes(a) && face.includes(b)) return false
        const old = normalOf(face)
        const next = normalOf(face, (j) =>
          j === a || j === b ? point : points[j],
        )
        return dot(old, next) < 0.2 * Math.hypot(...old) * Math.hypot(...next)
      }),
    )
    if (flips && cost > 0) continue
    points[a] = point
    quadrics[a] = quadrics[a].map((v, i) => v + quadrics[b][i])
    for (const i of around[b]) {
      const face = alive[i]
      if (face.includes(a)) {
        gone[i] = true
        count--
        for (const v of face) if (v !== b) around[v].delete(i)
      } else {
        face[face.indexOf(b)] = a
        around[a].add(i)
      }
    }
    around[b].clear()
    version[a]++
    version[b]++
    const neighbors = new Set<number>()
    for (const i of around[a]) for (const v of alive[i]) neighbors.add(v)
    neighbors.delete(a)
    for (const v of neighbors) offer(a, v)
  }
  return { vertices: points, faces: alive.filter((_, i) => !gone[i]) }
}

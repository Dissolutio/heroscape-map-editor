/**
 * Turns a piece's colored triangles into its mini model: a few hundred faces,
 * one color each, with soft light from above and darker corners baked in.
 * Pure, and the same every time for the same triangles.
 */
import {
  bakedLight,
  decodeMini,
  encodeMini,
  MAX_MINI_FACES,
  type MiniFace,
  miniPainter,
} from '../data/pieceMini'
import { fan, spread } from './miniLeaf'
import type { Source, Triangle, Vec } from './miniMesh'
import {
  cluster,
  collapse,
  cross,
  dot,
  type Indexed,
  sub,
} from './miniSimplify'
import {
  cover,
  nearest,
  project,
  type Screen,
  VIEW_SIZE,
  VIEWS,
} from './miniView'

/** Faces after the first simplification; splitting uses the rest. */
const COARSE_FACES = 290
const FACE_BUDGET = 370
const EVEN_FACES = 320
const LONG_EDGE = 0.3
/** Parts shorter than this join their neighbors within `NEAR`. */
const SMALL_PART = 0.22
const NEAR = 0.07
const UNIT = 127
const SATURATION = 1.18
const BRIGHTNESS = 1.08
const turns = Array.from({ length: VIEWS }, (_, i) => (i / VIEWS) * Math.PI * 2)

/** Centered on the turning axis, fitting radius 1 and height 2. */
function normalizer(triangles: Triangle[]) {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const { points } of triangles) {
    for (const p of points) {
      for (let k = 0; k < 3; k++) {
        low[k] = Math.min(low[k], p[k])
        high[k] = Math.max(high[k], p[k])
      }
    }
  }
  const center = low.map((v, k) => (v + high[k]) / 2)
  let radius = 0
  for (const { points } of triangles) {
    for (const p of points) {
      radius = Math.max(radius, Math.hypot(p[0] - center[0], p[2] - center[2]))
    }
  }
  const scale = 1 / Math.max(radius, (high[1] - low[1]) / 2)
  return (list: Triangle[]) =>
    list.map((t) => ({
      ...t,
      points: t.points.map((p) =>
        p.map((v, k) => (v - center[k]) * scale),
      ) as Triangle['points'],
    }))
}

const areaOf = ({ vertices, faces }: Indexed) =>
  faces.reduce((sum, f) => {
    const [a, b, c] = f.map((i) => vertices[i])
    return sum + Math.hypot(...cross(sub(b, a), sub(c, a))) / 2
  }, 0)

/**
 * The model's separate parts: faces joined by shared corners, and small parts
 * that stand close together, so a crown of tiny leaves counts as one.
 */
function parts({ vertices, faces }: Indexed) {
  const parent = vertices.map((_, i) => i)
  const find = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (const [a, b, c] of faces) {
    parent[find(a)] = find(b)
    parent[find(b)] = find(c)
  }
  const extent = new Map<number, number[]>()
  vertices.forEach((p, i) => {
    const key = find(i)
    let box = extent.get(key)
    if (!box) {
      box = [...p, ...p]
      extent.set(key, box)
    }
    for (let k = 0; k < 3; k++) {
      box[k] = Math.min(box[k], p[k])
      box[k + 3] = Math.max(box[k + 3], p[k])
    }
  })
  const isSmall = [...extent].reduce((set, [key, box]) => {
    const long = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2])
    return long < SMALL_PART ? set.add(key) : set
  }, new Set<number>())
  const joined = new Set<number>()
  const cells = new Map<string, number>()
  vertices.forEach((p, i) => {
    if (!isSmall.has(find(i))) return
    const cell = p.map((v) => Math.floor(v / NEAR)).join(',')
    const first = cells.get(cell)
    if (first === undefined) cells.set(cell, i)
    else if (find(first) !== find(i) && isSmall.has(find(first))) {
      // Joined parts stay "small": neighbors keep joining them.
      parent[find(i)] = find(first)
      joined.add(find(first))
    }
  })
  const groups = new Map<number, number[][]>()
  for (const face of faces) {
    const key = find(face[0])
    const group = groups.get(key)
    if (group) group.push(face)
    else groups.set(key, [face])
  }
  const wasJoined = new Set([...joined].map(find))
  return [...groups].map(([key, group]) => ({
    vertices,
    faces: group,
    isCrown: wasJoined.has(key),
  }))
}

/** Only the corners its faces use. */
function compact({ vertices, faces }: Indexed): Indexed {
  const ids = new Map<number, number>()
  const kept: Vec[] = []
  const next = faces.map((f) =>
    f.map((v) => {
      let id = ids.get(v)
      if (id === undefined) {
        id = kept.push(vertices[v]) - 1
        ids.set(v, id)
      }
      return id
    }),
  )
  return { vertices: kept, faces: next }
}

/**
 * The triangles in groups that are welded and shared out by themselves: a
 * model's meshes, those of much the same color together. A gold figurehead
 * stays a part of its own, and the seams between a trunk's meshes stay shut.
 */
function byColor(shape: Triangle[]) {
  const meshes = new Map<number, Triangle[]>()
  for (const triangle of shape) {
    const list = meshes.get(triangle.mesh ?? 0)
    if (list) list.push(triangle)
    else meshes.set(triangle.mesh ?? 0, [triangle])
  }
  const groups: { color: Vec; triangles: Triangle[] }[] = []
  for (const triangles of meshes.values()) {
    const color = mean(triangles.map((t) => t.color))
    const like = groups.find((g) => Math.hypot(...sub(g.color, color)) < 0.3)
    if (like) for (const t of triangles) like.triangles.push(t)
    else groups.push({ color, triangles: [...triangles] })
  }
  return groups.map((g) => g.triangles)
}

const mean = (points: Vec[]) =>
  [0, 1, 2].map(
    (k) => points.reduce((sum, p) => sum + p[k], 0) / points.length,
  ) as Vec

/**
 * Fewer faces, part by part, so that a small leaf or rung isn't spent on the
 * detail of a large trunk. Each part gets faces by its area.
 */
function simplify(shape: Triangle[], target: number) {
  const welded: Indexed = { vertices: [], faces: [] }
  for (const group of byColor(shape)) {
    const mesh = cluster(
      group.map((t) => t.points),
      1e-3,
    )
    const offset = welded.vertices.length
    for (const v of mesh.vertices) welded.vertices.push(v)
    for (const f of mesh.faces) welded.faces.push(f.map((v) => v + offset))
  }
  const twoSided = shape.filter((t) => t.twoSided).length > shape.length / 2
  if (welded.faces.length <= target) {
    const isOpen = twoSided && !isClosed(welded)
    return { mesh: welded, sides: welded.faces.map(() => isOpen) }
  }
  const all = parts(welded)
    .map((part) => {
      const shaped = spread(part)
      const area = areaOf(part)
      const long = Math.max(...shaped.size)
      const weight = area ** 0.6 * long ** 0.6
      return { part, shaped, weight, area, long, isCrown: part.isCrown }
    })
    .sort((a, b) => b.weight - a.weight || b.area - a.area)
  const sides: boolean[] = []
  let weight = all.reduce((sum, part) => sum + part.weight, 0)
  let room = target
  const result: Indexed = { vertices: [], faces: [] }
  for (const { part: whole, shaped, weight: own, long, isCrown } of all) {
    if (room < 3) break
    const share = Math.max(3, Math.round((room * own) / weight))
    weight -= own
    const [width, height, depth] = shaped.size
    let part = compact(whole)
    // A closed solid hides its own back, whatever its material says: drawing
    // it from both sides would show the far wall through the near one.
    const isOpen = twoSided && !isClosed(part)
    const isSheet = twoSided && depth < 0.4 * height && width < 4 * height
    let drawBoth = isOpen
    if (part.faces.length > share) {
      if (isSheet && (share < 40 || isCrown)) {
        part = fan(shaped, Math.min(share, 24))
        drawBoth = true
      } else {
        if (part.faces.length > 1500) {
          part = cluster(
            part.faces.map((f) => f.map((v) => part.vertices[v])),
            1 / 48,
          )
        }
        // A trunk or a rung needs a few faces to stay a solid.
        part = collapse(
          part,
          Math.max(share, long > 1 ? 48 : long > 0.4 ? 32 : 16),
        )
      }
    }
    // What still doesn't fit is merged on a coarser and coarser grid.
    for (let grid = 24; part.faces.length > room && grid >= 6; grid -= 6) {
      part = cluster(
        part.faces.map((f) => f.map((v) => part.vertices[v])),
        2 / grid,
      )
    }
    if (part.faces.length > room) continue
    const offset = result.vertices.length
    result.vertices.push(...part.vertices)
    for (const f of part.faces) {
      result.faces.push(f.map((v) => v + offset))
      sides.push(drawBoth)
    }
    room -= part.faces.length
  }
  return { mesh: result, sides }
}

/** Whether every edge is shared by two faces that agree which side is out. */
function isClosed({ faces }: Indexed) {
  const edges = new Set<string>()
  for (const f of faces) {
    for (let k = 0; k < 3; k++) edges.add(`${f[k]},${f[(k + 1) % 3]}`)
  }
  return [...edges].every((edge) => {
    const [a, b] = edge.split(',')
    return edges.has(`${b},${a}`)
  })
}

/** What each view of the source shows: a source triangle per pixel. */
function lookAtSource(source: Triangle[]) {
  return turns.map((turn) =>
    nearest(
      source.map((t) => t.points.map((p) => project(p, turn))),
      new Int32Array(VIEW_SIZE * VIEW_SIZE),
    ),
  )
}

const normalOf = ([a, b, c]: Vec[]): Vec => {
  const n = cross(sub(b, a), sub(c, a))
  const length = Math.hypot(...n) || 1
  return [n[0] / length, n[1] / length, n[2] / length]
}

type Measure = {
  /** Summed color and pixel count of what the source shows on each face. */
  sum: number[][]
  /** How far the drawn mini is from the source, per face. */
  error: number[]
  colors: Vec[]
}

/**
 * Colors every face with the average of the source where the face is seen,
 * then draws the mini the app's way (farthest first) and compares.
 */
function measure(
  { vertices, faces }: Indexed,
  twoSided: boolean[],
  source: Triangle[],
  seen: Int32Array[],
): Measure {
  const normals = faces.map((f) => normalOf(f.map((i) => vertices[i])))
  const sum = faces.map(() => [0, 0, 0, 0])
  const views = turns.map((turn) => {
    const screen: Screen[] = vertices.map((v) => project(v, turn))
    const triangles = faces.map((f, i) => {
      const n = normals[i]
      const facing = project([n[0], n[1], n[2]], turn)[2]
      return twoSided[i] || facing > 0 ? f.map((v) => screen[v]) : []
    })
    return triangles
  })
  const own = new Int32Array(VIEW_SIZE * VIEW_SIZE)
  views.forEach((triangles, view) => {
    nearest(
      triangles.map((t) =>
        t.length
          ? t
          : [
              [0, 0, 0],
              [0, 0, 0],
              [0, 0, 0],
            ],
      ),
      own,
    )
    for (let pixel = 0; pixel < own.length; pixel++) {
      const face = own[pixel]
      const from = seen[view][pixel]
      if (face < 0 || from < 0) continue
      const { color } = source[from]
      const total = sum[face]
      total[0] += color[0]
      total[1] += color[1]
      total[2] += color[2]
      total[3]++
    }
  })
  const colors = sum.map(
    ([r, g, b, n]): Vec => (n ? [r / n, g / n, b / n] : [0, 0, 0]),
  )
  const error = faces.map(() => 0)
  const painted = new Int32Array(VIEW_SIZE * VIEW_SIZE)
  views.forEach((triangles, view) => {
    painted.fill(-1)
    const order = triangles
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.length)
      .map(({ t, i }) => ({ t, i, depth: t[0][2] + t[1][2] + t[2][2] }))
      .sort((a, b) => a.depth - b.depth || a.i - b.i)
    for (const { t, i } of order) {
      cover(t, (pixel) => {
        painted[pixel] = i
      })
    }
    for (let pixel = 0; pixel < painted.length; pixel++) {
      const face = painted[pixel]
      if (face < 0) continue
      const from = seen[view][pixel]
      if (from < 0) {
        error[face] += 0.3
        continue
      }
      const real = source[from].color
      const shown = colors[face]
      // Lit the same way, so a turned face counts as wrong too.
      const a = bakedLight(normalOf(source[from].points), source[from].twoSided)
      const b = bakedLight(normals[face], twoSided[face])
      for (let k = 0; k < 3; k++) {
        error[face] += (real[k] * a - shown[k] * b) ** 2
      }
    }
  })
  return { sum, error, colors }
}

const RAYS = Array.from({ length: 48 }, (_, i): Vec => {
  const y = 1 - (2 * (i + 0.5)) / 48
  const r = Math.sqrt(1 - y * y)
  const a = i * Math.PI * (3 - Math.sqrt(5))
  return [Math.cos(a) * r, y, Math.sin(a) * r]
})

function hits(origin: Vec, ray: Vec, [a, b, c]: Vec[], reach: number) {
  const e1 = sub(b, a)
  const e2 = sub(c, a)
  const p = cross(ray, e2)
  const det = dot(e1, p)
  if (Math.abs(det) < 1e-9) return false
  const t = sub(origin, a)
  const u = dot(t, p) / det
  if (u < 0 || u > 1) return false
  const q = cross(t, e1)
  const v = dot(ray, q) / det
  if (v < 0 || u + v > 1) return false
  const distance = dot(e2, q) / det
  return distance > 0.02 && distance < reach
}

/** 0 in the open, up to 1 deep in a corner. */
function occlusion(corners: Vec[], n: Vec, others: Vec[][]) {
  const center = [0, 1, 2].map(
    (k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3 + n[k] * 0.01,
  ) as Vec
  let total = 0
  let blocked = 0
  for (const ray of RAYS) {
    const weight = dot(ray, n)
    if (weight <= 0.1) continue
    total += weight
    if (others.some((o) => o !== corners && hits(center, ray, o, 0.45))) {
      blocked += weight
    }
  }
  return total ? blocked / total : 0
}

/** A face's longest edge, as its two corners, and its length. */
function longest({ vertices, faces }: Indexed, face: number) {
  const corners = faces[face]
  const lengths = corners.map((v, k) =>
    Math.hypot(...sub(vertices[v], vertices[corners[(k + 1) % 3]])),
  )
  const k = lengths.indexOf(Math.max(...lengths))
  return { a: corners[k], b: corners[(k + 1) % 3], length: lengths[k] }
}

/**
 * Halves a face's longest edge, and the faces on it. A neighbor with a longer
 * edge of its own is halved first, so no sliver appears.
 */
function split(
  mesh: Indexed,
  twoSided: boolean[],
  face: number,
  depth = 0,
): boolean {
  const { vertices, faces } = mesh
  const { a, b, length } = longest(mesh, face)
  if (length < 0.05) return false
  const shares = (f: number[]) => f.includes(a) && f.includes(b)
  if (depth < 4) {
    const other = faces.findIndex(
      (f, i) =>
        i !== face && shares(f) && longest(mesh, i).length > length * 1.001,
    )
    if (other >= 0) split(mesh, twoSided, other, depth + 1)
  }
  const middle =
    vertices.push(vertices[a].map((v, i) => (v + vertices[b][i]) / 2) as Vec) -
    1
  const count = faces.length
  for (let i = 0; i < count; i++) {
    const f = faces[i]
    if (!shares(f)) continue
    const other = f.map((v) => (v === a ? middle : v))
    faces[i] = f.map((v) => (v === b ? middle : v))
    faces.push(other)
    twoSided.push(twoSided[i])
  }
  return true
}

/** Splits the longest edges first, so large flat faces become a grid. */
function even(mesh: Indexed, twoSided: boolean[]) {
  while (mesh.faces.length < EVEN_FACES) {
    let best = -1
    let length = LONG_EDGE
    for (let i = 0; i < mesh.faces.length; i++) {
      const edge = longest(mesh, i).length
      if (edge > length) {
        length = edge
        best = i
      }
    }
    if (best < 0 || !split(mesh, twoSided, best)) return
  }
}

/** Each face's value, averaged with the faces around it that face its way. */
function smoothed({ faces }: Indexed, normals: Vec[], values: number[]) {
  const around = new Map<number, number[]>()
  faces.forEach((f, i) => {
    for (const v of f) {
      const list = around.get(v)
      if (list) list.push(i)
      else around.set(v, [i])
    }
  })
  return faces.map((f, i) => {
    const near = new Set(f.flatMap((v) => around.get(v) ?? []))
    let sum = 0
    let count = 0
    for (const j of near) {
      if (dot(normals[i], normals[j]) < 0.7) continue
      sum += values[j]
      count++
    }
    return count ? sum / count : values[i]
  })
}

export function bakeMini({ shape, fine }: Source) {
  const toUnit = normalizer(fine)
  const source = toUnit(fine)
  const seen = lookAtSource(source)
  let { mesh, sides: twoSided } = simplify(toUnit(shape), COARSE_FACES)
  even(mesh, twoSided)
  let measured = measure(mesh, twoSided, source, seen)

  // Faces no view ever shows are only weight.
  const visible = mesh.faces.map((_, i) => measured.sum[i][3] > 0)
  mesh = { ...mesh, faces: mesh.faces.filter((_, i) => visible[i]) }
  twoSided = twoSided.filter((_, i) => visible[i])

  while (mesh.faces.length < FACE_BUDGET) {
    measured = measure(mesh, twoSided, source, seen)
    const worst = measured.error
      .map((error, i) => ({ error, i }))
      // Under a few pixels in all views together, nobody would see it.
      .filter(({ error }) => error > 3)
      .sort((a, b) => b.error - a.error || a.i - b.i)
    const room = FACE_BUDGET - mesh.faces.length
    let done = 0
    for (const { i } of worst.slice(0, Math.ceil(room / 6))) {
      if (mesh.faces.length >= FACE_BUDGET) break
      if (split(mesh, twoSided, i)) done++
    }
    if (!done) break
  }

  // Round to the file's grid first, so what follows sees the file's shape.
  const ids = new Map<string, number>()
  const vertices: Vec[] = []
  const snapped: { corners: number[]; twoSided: boolean }[] = []
  mesh.faces.forEach((face, i) => {
    const corners = face.map((v) => {
      const p = mesh.vertices[v].map((n) => Math.round(n * UNIT)) as Vec
      const key = p.join(',')
      let id = ids.get(key)
      if (id === undefined) {
        id = vertices.push(p) - 1
        ids.set(key, id)
      }
      return id
    })
    if (new Set(corners).size === 3) {
      snapped.push({ corners, twoSided: twoSided[i] })
    }
  })
  const flat: Indexed = {
    vertices: vertices.map((p) => p.map((v) => v / UNIT) as Vec),
    faces: snapped.map((f) => f.corners),
  }
  const sides = snapped.map((f) => f.twoSided)
  const { sum, colors } = measure(flat, sides, source, seen)
  const shapes = flat.faces.map((f) => f.map((i) => flat.vertices[i]))
  const normals = shapes.map(normalOf)
  const corner = shapes.map((shape, i) => {
    const n = normals[i]
    const hidden = occlusion(shape, n, shapes)
    if (!sides[i]) return hidden
    const back: Vec = [-n[0], -n[1], -n[2]]
    return Math.min(hidden, occlusion(shape, back, shapes))
  })
  const smooth = smoothed(flat, normals, corner)
  const baked = shapes
    .map((_, i) => {
      const n = normals[i]
      const hidden = smooth[i]
      const shade = bakedLight(n, sides[i]) * (1 - 0.3 * hidden)
      // A little lift, so black pieces still show on the dark dock.
      // As much livelier than the texture as the dock's pictures are.
      const [r, g, b] = colors[i]
      const gray = 0.3 * r + 0.59 * g + 0.11 * b
      const color = colors[i].map((c) => {
        const strong = Math.max(0, gray + (c - gray) * SATURATION)
        const lit = Math.min(1, 0.07 + strong * shade * BRIGHTNESS)
        return Math.round((lit * 255) / 3) * 3
      }) as MiniFace['color']
      return {
        face: { corners: flat.faces[i] as MiniFace['corners'], color },
        twoSided: sides[i],
        isSeen: sum[i][3] > 0,
      }
    })
    .filter((f) => f.isSeen)
    // Two-sided first, as the format asks; then by color, which keeps faces
    // of one color together.
    .sort(
      (a, b) =>
        Number(b.twoSided) - Number(a.twoSided) ||
        a.face.color.join().localeCompare(b.face.color.join()),
    )

  const used = new Map<number, number>()
  const kept: Vec[] = []
  const faces = baked.slice(0, MAX_MINI_FACES).map(({ face }) => ({
    color: face.color,
    corners: face.corners.map((v) => {
      let id = used.get(v)
      if (id === undefined) {
        id = kept.push(vertices[v]) - 1
        used.set(v, id)
      }
      return id
    }) as MiniFace['corners'],
  }))
  const bytes = encodeMini(kept, faces, baked.filter((f) => f.twoSided).length)
  // Never write a file the app would refuse.
  miniPainter(decodeMini(bytes.buffer as ArrayBuffer), 10, 10)
  return bytes
}

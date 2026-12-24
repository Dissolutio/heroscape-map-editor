/**
 * The mini models that turn on the Active Piece (docs/icon-studio.md): the
 * file format, and drawing one on a 2D canvas. Light is baked into the face
 * colors, so there is nothing to light while the app runs.
 *
 * A file is, little-endian: "HXM1", the vertex count, the face count and the
 * number of two-sided faces (u16 each), then each vertex (3 × i8), then each
 * face (3 × u16 vertex indexes and 3 × u8 sRGB). Two-sided faces come first.
 * y is up; x and z turn around 0.
 */

export const MAX_MINI_FACES = 400
export const MAX_MINI_BYTES = 6 * 1024
/** How far the view looks down on a mini, in radians. */
export const MINI_TILT = (25 * Math.PI) / 180
const MAGIC = 'HXM1'
const HEADER_BYTES = 10
const UNIT = 127
/** How far each drawn edge moves out, in canvas pixels. */
const SEAM = 0.6

export type MiniFace = {
  corners: [number, number, number]
  color: [number, number, number]
}

export type Mini = {
  vertices: Float32Array
  corners: Uint16Array
  colors: string[]
  /** A unit normal per face, toward its front. */
  normals: Float32Array
  /** This many faces, from the start, are drawn from both sides. */
  twoSided: number
}

/**
 * The light baked into a face with this normal: soft, from above, with a
 * little from one side to part the walls. A factor for its sRGB color.
 */
export function bakedLight(
  [x, y, z]: readonly [number, number, number],
  twoSided = false,
) {
  const flip = twoSided && y < 0 ? -1 : 1
  const up = y * flip
  const side = (0.6 * x + 0.8 * z) * flip
  return 0.74 + 0.34 * Math.max(0, up) - 0.1 * Math.max(0, -up) + 0.2 * side
}

export function encodeMini(
  vertices: ReadonlyArray<readonly [number, number, number]>,
  faces: readonly MiniFace[],
  twoSided: number,
) {
  const bytes = new Uint8Array(
    HEADER_BYTES + vertices.length * 3 + faces.length * 9,
  )
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < 4; i++) bytes[i] = MAGIC.charCodeAt(i)
  view.setUint16(4, vertices.length, true)
  view.setUint16(6, faces.length, true)
  view.setUint16(8, twoSided, true)
  let at = HEADER_BYTES
  for (const vertex of vertices) {
    for (const value of vertex) {
      view.setInt8(at++, Math.max(-UNIT, Math.min(UNIT, Math.round(value))))
    }
  }
  for (const { corners, color } of faces) {
    for (const corner of corners) {
      view.setUint16(at, corner, true)
      at += 2
    }
    for (const value of color) bytes[at++] = value
  }
  return bytes
}

/** Throws unless the bytes are a whole, sound mini. */
export function decodeMini(buffer: ArrayBuffer): Mini {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  const isOurs = [...MAGIC].every((c, i) => bytes[i] === c.charCodeAt(0))
  if (buffer.byteLength < HEADER_BYTES || !isOurs) {
    throw new Error('Not a mini model')
  }
  const vertexCount = view.getUint16(4, true)
  const faceCount = view.getUint16(6, true)
  const twoSided = view.getUint16(8, true)
  if (
    !vertexCount ||
    !faceCount ||
    faceCount > MAX_MINI_FACES ||
    twoSided > faceCount ||
    buffer.byteLength !== HEADER_BYTES + vertexCount * 3 + faceCount * 9
  ) {
    throw new Error('A broken mini model')
  }
  const vertices = new Float32Array(vertexCount * 3)
  for (let i = 0; i < vertices.length; i++) {
    vertices[i] = view.getInt8(HEADER_BYTES + i) / UNIT
  }
  const corners = new Uint16Array(faceCount * 3)
  const colors: string[] = []
  let at = HEADER_BYTES + vertexCount * 3
  for (let face = 0; face < faceCount; face++) {
    for (let k = 0; k < 3; k++) {
      const corner = view.getUint16(at, true)
      if (corner >= vertexCount) throw new Error('A broken mini model')
      corners[face * 3 + k] = corner
      at += 2
    }
    colors.push(`rgb(${bytes[at]},${bytes[at + 1]},${bytes[at + 2]})`)
    at += 3
  }
  return buildMini(vertices, corners, colors, twoSided)
}

export function buildMini(
  vertices: Float32Array,
  corners: Uint16Array,
  colors: string[],
  twoSided: number,
): Mini {
  const normals = new Float32Array(corners.length)
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i] * 3, corners[i + 1] * 3, corners[i + 2] * 3]
    const ux = vertices[b] - vertices[a]
    const uy = vertices[b + 1] - vertices[a + 1]
    const uz = vertices[b + 2] - vertices[a + 2]
    const vx = vertices[c] - vertices[a]
    const vy = vertices[c + 1] - vertices[a + 1]
    const vz = vertices[c + 2] - vertices[a + 2]
    const x = uy * vz - uz * vy
    const y = uz * vx - ux * vz
    const z = ux * vy - uy * vx
    const length = Math.hypot(x, y, z) || 1
    normals.set([x / length, y / length, z / length], i)
  }
  return { vertices, corners, colors, normals, twoSided }
}

/**
 * A drawing function for one mini on a canvas of this size. It keeps its
 * work arrays, so a frame allocates next to nothing. `turn` is in radians.
 */
export function miniPainter(mini: Mini, width: number, height: number) {
  const { vertices, corners, colors, normals, twoSided } = mini
  const cos = Math.cos(MINI_TILT)
  const sin = Math.sin(MINI_TILT)
  // The space the mini needs over a whole turn, so its size never changes.
  let radius = 0
  let low = Infinity
  let high = -Infinity
  for (let i = 0; i < vertices.length; i += 3) {
    const r = Math.hypot(vertices[i], vertices[i + 2])
    radius = Math.max(radius, r)
    low = Math.min(low, vertices[i + 1] * cos - r * sin)
    high = Math.max(high, vertices[i + 1] * cos + r * sin)
  }
  const scale = 0.97 * Math.min(width / (2 * radius), height / (high - low))
  const middle = (high + low) / 2
  const count = vertices.length / 3
  const screenX = new Float32Array(count)
  const screenY = new Float32Array(count)
  const near = new Float32Array(count)
  const depth = new Float32Array(corners.length / 3)
  const order: number[] = []

  /** The faces to draw at this turn, the farthest first. */
  function arrange(turn: number) {
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    for (let v = 0; v < count; v++) {
      const x = vertices[v * 3]
      const y = vertices[v * 3 + 1]
      const z = vertices[v * 3 + 2]
      const toward = z * c - x * s
      screenX[v] = width / 2 + (x * c + z * s) * scale
      screenY[v] = height / 2 - (y * cos - toward * sin - middle) * scale
      near[v] = toward * cos + y * sin
    }
    order.length = 0
    for (let face = 0; face < depth.length; face++) {
      const i = face * 3
      if (face >= twoSided) {
        const facing =
          (normals[i + 2] * c - normals[i] * s) * cos + normals[i + 1] * sin
        if (facing <= 0) continue
      }
      depth[face] =
        near[corners[i]] + near[corners[i + 1]] + near[corners[i + 2]]
      order.push(face)
    }
    return order.sort((a, b) => depth[a] - depth[b] || a - b)
  }

  // Outward unit normals of a face's three edges, x and y in turn.
  const edges = new Float32Array(6)
  const points = [0, 0, 0]
  let target: CanvasRenderingContext2D

  /**
   * The face, every edge moved out by half a pixel, or the background shows
   * through the seams. A sharp corner reaches no further than three pixels.
   */
  function outline(a: number, b: number, c: number) {
    points[0] = a
    points[1] = b
    points[2] = c
    for (let k = 0; k < 3; k++) {
      const v = points[k]
      const w = points[(k + 1) % 3]
      const x = screenX[w] - screenX[v]
      const y = screenY[w] - screenY[v]
      const length = Math.sqrt(x * x + y * y) || 1
      edges[k * 2] = y / length
      edges[k * 2 + 1] = -x / length
    }
    for (let k = 0; k < 3; k++) {
      const before = ((k + 2) % 3) * 2
      let x = edges[before] + edges[k * 2]
      let y = edges[before + 1] + edges[k * 2 + 1]
      // Where the two moved edges meet.
      const spread = Math.max(
        0.1,
        1 + edges[before] * edges[k * 2] + edges[before + 1] * edges[k * 2 + 1],
      )
      x = screenX[points[k]] + (x * SEAM) / spread
      y = screenY[points[k]] + (y * SEAM) / spread
      if (k === 0) target.moveTo(x, y)
      else target.lineTo(x, y)
    }
  }

  function paint(context: CanvasRenderingContext2D, turn: number) {
    target = context
    context.clearRect(0, 0, width, height)
    let color = ''
    for (const face of arrange(turn)) {
      // Faces of one color in a row share a path: fewer fills.
      if (colors[face] !== color) {
        if (color) context.fill()
        color = colors[face]
        context.fillStyle = color
        context.beginPath()
      }
      const a = corners[face * 3]
      let b = corners[face * 3 + 1]
      let c = corners[face * 3 + 2]
      // One turning order, or faces seen from behind would cut holes in
      // the others of their path.
      if (
        (screenX[b] - screenX[a]) * (screenY[c] - screenY[a]) <
        (screenY[b] - screenY[a]) * (screenX[c] - screenX[a])
      ) {
        ;[b, c] = [c, b]
      }
      outline(a, b, c)
      context.closePath()
    }
    if (color) context.fill()
  }

  return { paint, arrange, screenX, screenY, near }
}

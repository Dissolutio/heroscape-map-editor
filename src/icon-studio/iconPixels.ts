import type { IconLook } from './iconSettings'

/**
 * The picture adjustments, as plain arithmetic on pixels. Canvas filters
 * differ between browsers; this gives the same result everywhere.
 */

/** Pixels, 4 floats each: color multiplied by alpha, all 0 to 1. */
export type Layer = { size: number; data: Float32Array }

/** Averages blocks of `factor` × `factor` pixels into one. */
export function shrink(
  pixels: Uint8ClampedArray,
  size: number,
  factor: number,
): Layer {
  const data = new Float32Array(size * size * 4)
  const width = size * factor
  const scale = 1 / (factor * factor * 255)
  for (let y = 0; y < width; y++) {
    const row = Math.floor(y / factor) * size
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4
      const to = (row + Math.floor(x / factor)) * 4
      const alpha = pixels[from + 3] / 255
      data[to] += pixels[from] * alpha * scale
      data[to + 1] += pixels[from + 1] * alpha * scale
      data[to + 2] += pixels[from + 2] * alpha * scale
      data[to + 3] += pixels[from + 3] * scale
    }
  }
  return { size, data }
}

export function alphaOf({ size, data }: Layer) {
  const alpha = new Float32Array(size * size)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
  return alpha
}

function blurLines(
  from: Float32Array,
  to: Float32Array,
  size: number,
  radius: number,
  step: number,
  lineStep: number,
) {
  // A box with fractional ends, so the softness slider moves smoothly.
  const whole = Math.floor(radius)
  const part = radius - whole
  const width = 2 * radius + 1
  for (let line = 0; line < size; line++) {
    const start = line * lineStep
    const at = (i: number) => (i < 0 || i >= size ? 0 : from[start + i * step])
    let sum = 0
    for (let i = -whole; i <= whole; i++) sum += at(i)
    for (let i = 0; i < size; i++) {
      to[start + i * step] =
        (sum + part * (at(i - whole - 1) + at(i + whole + 1))) / width
      sum += at(i + whole + 1) - at(i - whole)
    }
  }
}

/** Three box blurs, close to a Gaussian with this standard deviation. */
export function blur(alpha: Float32Array, size: number, deviation: number) {
  if (deviation <= 0) return alpha
  const radius = (Math.sqrt(4 * deviation * deviation + 1) - 1) / 2
  const from = alpha.slice()
  const to = new Float32Array(alpha.length)
  for (let pass = 0; pass < 3; pass++) {
    blurLines(from, to, size, radius, 1, size)
    blurLines(to, from, size, radius, size, 1)
  }
  return from
}

/** Squared distance to the nearest seed along one line (Felzenszwalb). */
function distanceLine(
  grid: Float64Array,
  offset: number,
  step: number,
  size: number,
) {
  const values = new Float64Array(size)
  const seeds = new Int32Array(size)
  const starts = new Float64Array(size + 1)
  let last = 0
  for (let i = 0; i < size; i++) values[i] = grid[offset + i * step]
  starts[0] = -Infinity
  starts[1] = Infinity
  for (let i = 1; i < size; i++) {
    let start: number
    do {
      const seed = seeds[last]
      start = (values[i] - values[seed] + i * i - seed * seed) / (i - seed) / 2
    } while (start <= starts[last] && --last > -1)
    last++
    seeds[last] = i
    starts[last] = start
    starts[last + 1] = Infinity
  }
  for (let i = 0, k = 0; i < size; i++) {
    while (starts[k + 1] < i) k++
    grid[offset + i * step] = values[seeds[k]] + (i - seeds[k]) ** 2
  }
}

/** Grows a shape by `width` pixels on every side, with smooth edges. */
export function grow(alpha: Float32Array, size: number, width: number) {
  const grid = new Float64Array(alpha.length)
  for (let i = 0; i < alpha.length; i++) {
    // Half-covered edge pixels say how far into the pixel the edge lies.
    grid[i] =
      alpha[i] <= 0.02
        ? 1e12
        : alpha[i] >= 1
          ? 0
          : Math.max(0, 0.5 - alpha[i]) ** 2
  }
  for (let x = 0; x < size; x++) distanceLine(grid, x, size, size)
  for (let y = 0; y < size; y++) distanceLine(grid, y * size, 1, size)
  return Float32Array.from(grid, (squared) =>
    Math.min(1, Math.max(0, width + 0.5 - Math.sqrt(squared))),
  )
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Brightness, contrast and saturation, in that order. */
export function adjustColors(
  { size, data }: Layer,
  { brightness, contrast, saturation }: IconLook['pop'],
): Layer {
  const result = new Float32Array(data.length)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]
    if (alpha <= 0) continue
    const tone = (value: number) =>
      clamp(((value / alpha) * brightness - 0.5) * contrast + 0.5)
    const red = tone(data[i])
    const green = tone(data[i + 1])
    const blue = tone(data[i + 2])
    const gray = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    result[i] = clamp(gray + (red - gray) * saturation) * alpha
    result[i + 1] = clamp(gray + (green - gray) * saturation) * alpha
    result[i + 2] = clamp(gray + (blue - gray) * saturation) * alpha
    result[i + 3] = alpha
  }
  return { size, data: result }
}

/** Fades to nothing at the icon's edges, so no shadow is cut off hard. */
function edgeFade(position: number, size: number) {
  const near = clamp(
    Math.min(position + 0.5, size - position - 0.5) / (size * 0.2),
  )
  return near * near * (3 - 2 * near)
}

/** Stacks shadow, outline and piece into ordinary image pixels. */
export function composeIcon(
  piece: Layer,
  castShadow: Float32Array,
  contactShadow: Float32Array,
  { shadow, pop }: Pick<IconLook, 'shadow' | 'pop'>,
): Uint8ClampedArray<ArrayBuffer> {
  const { size } = piece
  const cast = blur(castShadow, size, (shadow.softness / 100) * size)
  const contact = blur(contactShadow, size, 0.02 * size)
  const { data } = adjustColors(piece, pop)
  const outline =
    pop.outlineWidth > 0
      ? grow(alphaOf(piece), size, (pop.outlineWidth / 100) * size)
      : undefined
  const outlineColor = [1, 3, 5].map(
    (at) => Number.parseInt(pop.outlineColor.slice(at, at + 2), 16) / 255,
  )
  const result = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const fade = edgeFade(i % size, size) * edgeFade(Math.floor(i / size), size)
    const dark =
      1 -
      (1 - cast[i] * shadow.darkness * fade) *
        (1 - contact[i] * shadow.contact * fade)
    const ring = outline?.[i] ?? 0
    const underPiece = 1 - data[i * 4 + 3]
    const alpha = data[i * 4 + 3] + underPiece * (ring + (1 - ring) * dark)
    if (alpha <= 0) continue
    for (let channel = 0; channel < 3; channel++) {
      // Shadows are black: they add to alpha only.
      const color =
        data[i * 4 + channel] + underPiece * ring * outlineColor[channel]
      result[i * 4 + channel] = Math.round((color / alpha) * 255)
    }
    result[i * 4 + 3] = Math.round(alpha * 255)
  }
  return result
}

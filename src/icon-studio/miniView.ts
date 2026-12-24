/** A small depth-buffered renderer: what a viewer of a mini can see. */
import { MINI_TILT } from '../data/pieceMini'
import type { Vec } from './miniMesh'

export const VIEW_SIZE = 180
/** Turns looked at: enough to meet every side. */
export const VIEWS = 24

export type Screen = [number, number, number]

/** The same view as the app's (pieceMini.ts), at a fixed scale. */
export function project([x, y, z]: Vec, turn: number): Screen {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const cos = Math.cos(MINI_TILT)
  const sin = Math.sin(MINI_TILT)
  const toward = z * c - x * s
  // Minis fit a cylinder of radius 1 and height 2.
  const scale = VIEW_SIZE / 2.9
  return [
    VIEW_SIZE / 2 + (x * c + z * s) * scale,
    VIEW_SIZE / 2 - (y * cos - toward * sin) * scale,
    toward * cos + y * sin,
  ]
}

/** Calls `plot` for every pixel whose center the triangle covers. */
export function cover(
  [a, b, c]: Screen[],
  plot: (pixel: number, depth: number) => void,
) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  if (Math.abs(area) < 1e-9) return
  const top = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
  const bottom = Math.min(VIEW_SIZE - 1, Math.max(a[1], b[1], c[1]))
  const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
  const right = Math.min(VIEW_SIZE - 1, Math.max(a[0], b[0], c[0]))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const px = x + 0.5
      const py = y + 0.5
      const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area
      const v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area
      const w = 1 - u - v
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue
      plot(y * VIEW_SIZE + x, u * a[2] + v * b[2] + w * c[2])
    }
  }
}

/** For each pixel, the number of the nearest triangle, or -1. */
export function nearest(triangles: Screen[][], out: Int32Array) {
  const depths = new Float32Array(out.length).fill(-Infinity)
  out.fill(-1)
  triangles.forEach((triangle, i) => {
    cover(triangle, (pixel, depth) => {
      if (depth <= depths[pixel]) return
      depths[pixel] = depth
      out[pixel] = i
    })
  })
  return out
}

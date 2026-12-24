export type Vec = [number, number, number]

/** A source triangle: counterclockwise from outside, one sRGB color (0–1). */
export type Triangle = {
  points: [Vec, Vec, Vec]
  color: Vec
  twoSided: boolean
  /** The mesh it came from: each is simplified by itself. */
  mesh?: number
}

/** A model as read from the studio. */
export type Source = {
  /** The model's own triangles: the shape to simplify. */
  shape: Triangle[]
  /** The same surface in small triangles: where the colors are. */
  fine: Triangle[]
}

/** A triangle as numbers: nine coordinates, a color, two-sided, its mesh. */
export type Row = number[]

const round = (v: number) => Math.round(v * 1e4) / 1e4

/** Flat and rounded, so the triangles cross to Node cheaply. */
export const toRows = (triangles: Triangle[]): Row[] =>
  triangles.map((t) => [
    ...t.points.flat().map(round),
    ...t.color.map(round),
    t.twoSided ? 1 : 0,
    t.mesh ?? 0,
  ])

const fromRow = (r: Row): Triangle => ({
  points: [r.slice(0, 3), r.slice(3, 6), r.slice(6, 9)] as Triangle['points'],
  color: r.slice(9, 12) as Vec,
  twoSided: !!r[12],
  mesh: r[13],
})

export const fromRows = (rows: { shape: Row[]; fine: Row[] }): Source => ({
  shape: rows.shape.map(fromRow),
  fine: rows.fine.map(fromRow),
})

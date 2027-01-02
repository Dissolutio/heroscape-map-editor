import { OPS, type PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'

export type Point = [number, number]
type Matrix = [number, number, number, number, number, number]
type Bounds = [number, number, number, number]
type Shape = {
  points: Point[]
  bounds: Bounds
  color: number[]
  curved: boolean
}
type Word = { text: string; x: number; y: number; center: Point }
type Page = {
  width: number
  height: number
  words: Word[]
  shapes: Shape[]
  grid: [Point, Point][]
  strokes?: { points: [Point, Point]; color: number[] }[]
}
export type Panel = Pick<Page, 'words' | 'shapes' | 'grid' | 'strokes'> & {
  level: number
}

const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]

const includesColor = (color: number[], target: number[], tolerance: number) =>
  color.every((channel, i) => Math.abs(channel - target[i]) <= tolerance)

const rgbChannels = (input: unknown): number[] => {
  const color = Array.isArray(input) && input.length === 1 ? input[0] : input
  if (typeof color === 'string') {
    const hex = /^#([\da-f]{6})$/i.exec(color)?.[1]
    if (hex)
      return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  }
  return Array.from(color as ArrayLike<number>)
}

export const centerOf = ([x0, y0, x1, y1]: Bounds): Point => [
  (x0 + x1) / 2,
  (y0 + y1) / 2,
]

export function containsPoint(points: Point[], [x, y]: Point) {
  let inside = false
  for (let i = 0; i < points.length; i++) {
    const [px, py] = points[i]
    const [nx, ny] = points[(i + 1) % points.length]
    if (py > y !== ny > y && x < ((nx - px) * (y - py)) / (ny - py) + px)
      inside = !inside
  }
  return inside
}

export function areaOf(points: Point[]) {
  return (
    Math.abs(
      points.reduce((area, [x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length]
        return area + x * ny - y * nx
      }, 0),
    ) / 2
  )
}

export async function readPdfPage(page: PDFPageProxy): Promise<Page> {
  const viewport = page.getViewport({ scale: 1 })
  const [operators, text] = await Promise.all([
    page.getOperatorList(),
    page.getTextContent(),
  ])
  const words = text.items.flatMap((item): Word[] => {
    if (!('str' in item) || !item.str.trim()) return []
    const [x, y] = viewport.convertToViewportPoint(
      item.transform[4],
      item.transform[5],
    )
    return [
      {
        text: item.str.trim(),
        x,
        y: y - item.height,
        center: [x + item.width / 2, y - item.height / 2],
      },
    ]
  })
  const shapes: Shape[] = []
  const grid: [Point, Point][] = []
  const strokes: NonNullable<Page['strokes']> = []
  const black = [0, 0, 0]
  let state = {
    matrix: viewport.transform as Matrix,
    fill: black,
    stroke: black,
    fillOpacity: 1,
    strokeOpacity: 1,
  }
  const stack: (typeof state)[] = []
  let paths: { points: Point[]; curved: boolean }[] = []
  const point = (x: number, y: number): Point => {
    const [a, b, c, d, e, f] = state.matrix
    return [a * x + c * y + e, b * x + d * y + f]
  }
  function construct(ops: number[], values: number[]) {
    let path = paths[paths.length - 1]
    let i = 0
    for (const op of ops) {
      switch (op) {
        case OPS.moveTo:
          path = { points: [point(values[i], values[i + 1])], curved: false }
          paths.push(path)
          i += 2
          break
        case OPS.lineTo:
          path?.points.push(point(values[i], values[i + 1]))
          i += 2
          break
        case OPS.curveTo:
        case OPS.curveTo2:
        case OPS.curveTo3: {
          const size = op === OPS.curveTo ? 6 : 4
          if (path) {
            path.curved = true
            path.points.push(point(values[i + size - 2], values[i + size - 1]))
          }
          i += size
          break
        }
        case OPS.rectangle: {
          const [x, y, width, height] = values.slice(i, i + 4)
          path = {
            points: [
              point(x, y),
              point(x + width, y),
              point(x + width, y + height),
              point(x, y + height),
            ],
            curved: false,
          }
          paths.push(path)
          i += 4
          break
        }
      }
    }
  }

  function paint(filled: boolean) {
    for (const { points, curved } of paths) {
      if (
        !filled &&
        !curved &&
        points.length === 2 &&
        state.strokeOpacity >= 0.98 &&
        !includesColor(state.stroke, [192, 192, 192], 8)
      ) {
        strokes.push({ points: [points[0], points[1]], color: state.stroke })
      }
      if (
        !filled &&
        points.length === 2 &&
        includesColor(state.stroke, [192, 192, 192], 8)
      ) {
        grid.push([points[0], points[1]])
      }
      if (filled && state.fillOpacity >= 0.98 && points.length >= 3) {
        const xs = points.map(([x]) => x)
        const ys = points.map(([, y]) => y)
        shapes.push({
          points,
          curved,
          color: state.fill,
          bounds: [
            Math.min(...xs),
            Math.min(...ys),
            Math.max(...xs),
            Math.max(...ys),
          ],
        })
      }
    }
    paths = []
  }
  function constructCompactPath(data: ArrayLike<number>) {
    const ops: number[] = []
    const values: number[] = []
    for (let i = 0; i < data.length; ) {
      switch (data[i++]) {
        case 0:
          ops.push(OPS.moveTo)
          values.push(data[i++], data[i++])
          break
        case 1:
          ops.push(OPS.lineTo)
          values.push(data[i++], data[i++])
          break
        case 2:
          ops.push(OPS.curveTo)
          values.push(
            data[i++],
            data[i++],
            data[i++],
            data[i++],
            data[i++],
            data[i++],
          )
          break
        case 3:
          ops.push(OPS.curveTo2)
          values.push(data[i++], data[i++], data[i++], data[i++])
          break
        case 4:
          ops.push(OPS.closePath)
          break
      }
    }
    construct(ops, values)
  }
  function paintCompactPath(op: number) {
    switch (op) {
      case OPS.fill:
      case OPS.eoFill:
      case OPS.fillStroke:
      case OPS.eoFillStroke:
      case OPS.closeFillStroke:
      case OPS.closeEOFillStroke:
        paint(true)
        break
      case OPS.stroke:
      case OPS.closeStroke:
        paint(false)
        break
      case OPS.endPath:
        paths = []
        break
    }
  }
  for (let i = 0; i < operators.fnArray.length; i++) {
    const args = operators.argsArray[i]
    switch (operators.fnArray[i]) {
      case OPS.save:
      case OPS.paintFormXObjectBegin:
        stack.push(state)
        if (operators.fnArray[i] === OPS.paintFormXObjectBegin && args?.[0]) {
          state = { ...state, matrix: multiply(state.matrix, args[0]) }
        }
        break
      case OPS.restore:
      case OPS.paintFormXObjectEnd:
        state = stack.pop() ?? state
        break
      case OPS.transform:
        state = { ...state, matrix: multiply(state.matrix, args as Matrix) }
        break
      case OPS.setGState: {
        const opacity = (args[0] as [string, number][]).find(
          ([key]) => key === 'ca',
        )
        if (opacity) state = { ...state, fillOpacity: opacity[1] }
        const strokeOpacity = (args[0] as [string, number][]).find(
          ([key]) => key === 'CA',
        )
        if (strokeOpacity) state = { ...state, strokeOpacity: strokeOpacity[1] }
        break
      }
      case OPS.setFillRGBColor:
        state = { ...state, fill: rgbChannels(args) }
        break
      case OPS.setStrokeRGBColor:
        state = { ...state, stroke: rgbChannels(args) }
        break
      case OPS.constructPath:
        if (typeof args[0] === 'number') {
          const path = (args[1] as ArrayLike<ArrayLike<number> | null>)?.[0]
          if (path) constructCompactPath(path)
          paintCompactPath(args[0])
        } else {
          construct(args[0], args[1])
        }
        break
      case OPS.fill:
      case OPS.eoFill:
      case OPS.fillStroke:
      case OPS.eoFillStroke:
      case OPS.closeFillStroke:
      case OPS.closeEOFillStroke:
        paint(true)
        break
      case OPS.stroke:
      case OPS.closeStroke:
        paint(false)
        break
      case OPS.endPath:
        paths = []
        break
    }
  }
  return {
    width: viewport.width,
    height: viewport.height,
    words,
    shapes,
    grid,
    strokes,
  }
}

export function readPanels({
  words,
  shapes,
  grid,
  strokes = [],
  width,
  height,
}: Page): Panel[] {
  const anchors = words.flatMap((word) => {
    if (/^start$/i.test(word.text)) return [{ ...word, level: 0 }]
    const match = /^level\s*:?\s*(\d+)\s*$/i.exec(word.text)
    if (match) return [{ ...word, level: Number(match[1]) }]
    if (!/^level\s*:?$/i.test(word.text)) return []
    const following = words.find(
      (w) =>
        w.x > word.x &&
        w.x - word.x < 65 &&
        Math.abs(w.y - word.y) < 3 &&
        /^\d+$/.test(w.text),
    )
    return following ? [{ ...word, level: Number(following.text) }] : []
  })
  if (!anchors.some(({ level }) => level > 0) && !grid.length) return []
  return anchors.map(({ x, y, level }) => {
    const left = x - 5
    const right = Math.min(
      width,
      ...anchors.filter((a) => a.x > x + 5).map((a) => a.x - 5),
    )
    const bottom = Math.min(
      height,
      ...anchors
        .filter((a) => Math.abs(a.x - x) < 5 && a.y > y + 5)
        .map((a) => a.y - 2),
    )
    const contains = ([px, py]: Point) =>
      left <= px && px < right && y <= py && py < bottom
    return {
      level,
      words: words.filter((w) => contains(w.center)),
      shapes: shapes.filter((s) => contains(centerOf(s.bounds))),
      grid: grid.filter(([a]) => contains(a)),
      strokes: strokes.filter((s) =>
        contains(
          centerOf([
            Math.min(...s.points.map((p) => p[0])),
            Math.min(...s.points.map((p) => p[1])),
            Math.max(...s.points.map((p) => p[0])),
            Math.max(...s.points.map((p) => p[1])),
          ]),
        ),
      ),
    }
  })
}

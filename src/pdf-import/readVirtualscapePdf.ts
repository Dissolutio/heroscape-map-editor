import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { VirtualScapeTile } from '../types'
import { pieceCodes } from '../data/pieceCodes'
import {
  getVirtualscapeAnchorOffset,
  default as getPieceTemplateCoords,
} from '../data/rotationTransforms'
import { virtualscapeTileMetadata } from '../data/virtualscapeTileMetadata'
import { HEXGRID_MAX_ALTITUDE } from '../utils/constants'
import { Pieces } from '../types'
import contours from './virtualscapeTerrainContours.json'
import { recoverCastlePieces } from './virtualscapeCastle'
import { threeHexHeightPatterns } from './virtualscapeHeightPatterns'
import {
  recoverNamedObstacles,
  namedObstacleColors,
} from './virtualscapeNamedObstacles'
import {
  areaOf,
  centerOf,
  containsPoint,
  type Panel,
  type Point,
  readPanels,
  readPdfPage,
} from './virtualscapePdfVectors'

const terrain = [
  [1000, [0, 160, 0]],
  [2000, [170, 170, 170]],
  [3000, [204, 171, 41]],
  [3000, [206, 172, 40]],
  [4000, [32, 32, 255]],
  [5000, [180, 180, 255]],
  [9000, [255, 255, 255]],

  [5000, [253, 235, 253]],
  [20000, [111, 105, 21]],
  [19000, [222, 210, 42]],
  [6000, [255, 64, 64]],
  [7000, [160, 32, 32]],
  [8000, [160, 160, 160]],
  [16000, [180, 180, 180]],
  [21000, [220, 220, 220]],
  [22000, [120, 120, 120]],
  // Private classifier families; only their stable named records are emitted.
  // Measured toxic gray stays distinct from faded black borders (102).
  [30000, [99, 99, 99]],
  [31000, [150, 100, 70]],
  [32000, [160, 120, 80]],
  [33000, [250, 222, 230]],
  [34000, [90, 230, 20]],
] as const
// PDF contours are grouped by the equivalent terrain family and size. These
// expanded shapes have named HSC records in the native interchange contract.
const namedTerrain: Record<number, string> = {
  3024: 'core.sand_24',
  4003: 'core.water_3',
  5003: 'core.ice_3',
  5004: 'core.ice_4',
  5006: 'core.ice_6',
  6003: 'core.lava_3',
  7003: 'core.lava_field_3',
  9003: 'core.snow_3',
  9007: 'core.snow_7',
  19003: 'core.swamp_water_3',
  19006: 'core.swamp_water_6',
  25003: 'core.shadow_3',
  30001: 'custom.toxic_land_1',
  30003: 'core.toxic_land_3',
  31001: 'custom.ancient_land_1',
  31002: 'custom.ancient_land_2',
  31003: 'custom.ancient_land_3',
  31007: 'custom.ancient_land_7',
  31024: 'custom.ancient_land_24',
  32002: 'core.wood_2',
  33001: 'custom.wellspring_water_1',
  34001: 'custom.toxic_water_1',
  7024: 'core.lava_field_24',
  9024: 'core.snow_24',
  21003: 'custom.concrete_3',
  21024: 'core.concrete_24',
  22003: 'core.asphalt_3',
  22024: 'custom.asphalt_24',
}
const objectColors = [
  [0, 84, 0],
  [84, 0, 0],
  [178, 178, 255],
  [191, 120, 64],
  [178, 178, 178],
  [120, 255, 120],
  [255, 255, 0],
]
const ruinColor = [161, 0, 0]
const glyph = [64, 0, 0]
const startColors = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [255, 255, 0],
  [255, 0, 255],
  [0, 255, 255],
  [255, 128, 0],
  [128, 0, 255],
]
const fadedColors = [
  ...[
    ...terrain.map(([, c]) => c),
    ...objectColors,
    ...namedObstacleColors,
    ruinColor,
    [51, 51, 51],
    [110, 110, 110],
    [176, 20, 0],
    glyph,
    [0, 0, 0],
    [255, 0, 0],
  ].flatMap((color) =>
    [0.4, 0.6, 0.8].map((white) =>
      color.map((channel) => Math.round(white * 255 + (1 - white) * channel)),
    ),
  ),
  [214, 204, 204],
  [253, 250, 253],
  // Measured faded-lava fill from native VirtualScape prints.
  [255, 214, 214],
]
const terrainContours: Record<number, [number, Point[]][]> =
  contours as unknown as Record<number, [number, Point[]][]>
terrainContours[25001] = terrainContours[1001]
terrainContours[25003] = terrainContours[1003]
terrainContours[5004] = terrainContours[13004]
terrainContours[5006] = terrainContours[13006]
terrainContours[19006] = terrainContours[13006]
for (const size of [1, 2, 3, 7, 24])
  terrainContours[26000 + size] = terrainContours[1000 + size]

const near = (a: readonly number[], b: readonly number[]) =>
  a.every((value, i) => Math.abs(value - b[i]) <= 2)

class Lattice {
  constructor(
    private q0: number,
    private row0: number,
    readonly width: number,
    readonly rise: number,
  ) {}

  pixel(q: number, row: number): Point {
    return [this.q0 + (q + row / 2) * this.width, this.row0 + row * this.rise]
  }

  axial(x: number, y: number): Point {
    const row = Math.round((y - this.row0) / this.rise)
    return [Math.round((x - this.q0) / this.width - row / 2), row]
  }

  cellsIn({ points, bounds }: Panel['shapes'][number]): Point[] {
    const [x0, y0, x1, y1] = bounds
    if (x1 - x0 > 9 * this.width || y1 - y0 > 9 * this.rise) return []
    const cells: Point[] = []
    for (let row = this.axial(x0, y0)[1]; row <= this.axial(x1, y1)[1]; row++) {
      const left = Math.round((x0 - this.q0) / this.width - row / 2)
      const right = Math.round((x1 - this.q0) / this.width - row / 2)
      for (let q = left; q <= right; q++) {
        const [x, y] = this.pixel(q, row)
        if (x <= x0 || x >= x1 || y <= y0 || y >= y1) continue
        let inside = false
        points.forEach(([px, py], i) => {
          const [nx, ny] = points[(i + 1) % points.length]
          if (py > y !== ny > y && x < ((nx - px) * (y - py)) / (ny - py) + px)
            inside = !inside
        })
        if (inside) cells.push([q, row])
      }
    }
    return cells
  }
}

// Ruins print as an inset band along one side of a straight hex row. No
// cell center is inside that band. The measured outer edge follows hex
// vertices and distinguishes all six facings, including opposite sides.
const ruinOutlines = [2, 3].flatMap((size) =>
  Array.from({ length: 6 }, (_, rotation) => {
    const edge: Point[] = Array.from({ length: size * 2 + 1 }, (_, i) => [
      size - 0.5 - i / 2,
      i % 2 ? 2 / 3 : 1 / 3,
    ])
    edge.push([-0.5, -1 / 3])
    const cells: Point[] = Array.from({ length: size }, (_, i) => [i, 0])
    for (let turn = 0; turn < rotation; turn++) {
      for (const p of edge)
        [p[0], p[1]] = [p[0] / 2 - (3 * p[1]) / 4, p[0] + p[1] / 2]
      for (const p of cells) [p[0], p[1]] = [-p[1], p[0] + p[1]]
    }
    const [q, row] = cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
    return {
      size,
      rotation,
      edge: edge.map(([x, y]): Point => [x - q - row / 2, y - row]),
    }
  }),
)

function recoverRuin(shape: Panel['shapes'][number], grid: Lattice) {
  if (shape.curved) return
  const points = [...shape.points]
  // Drivers can repeat the start vertex before closing the path.
  if (
    points.length > 1 &&
    points[0].every(
      (value, i) => Math.abs(value - points[points.length - 1][i]) < 0.01,
    )
  )
    points.pop()
  const close = (a: Point, b: Point) =>
    Math.abs(a[0] - b[0]) / grid.width < 0.06 &&
    Math.abs(a[1] - b[1]) / grid.rise < 0.06
  for (const { size, rotation, edge } of ruinOutlines) {
    // Require a narrow band rather than an arbitrary filled red polygon.
    const ink = areaOf(points) / (grid.width * grid.rise)
    if (points.length !== 4 * size + 4 || ink < size * 0.1 || ink > size * 0.4)
      continue
    for (let start = 0; start < points.length; start++) {
      const anchor = grid.axial(
        points[start][0] - edge[0][0] * grid.width,
        points[start][1] - edge[0][1] * grid.rise,
      )
      const [x, y] = grid.pixel(...anchor)
      const outline = edge.map(
        ([u, v]): Point => [x + u * grid.width, y + v * grid.rise],
      )
      const xs = outline.map((p) => p[0]),
        ys = outline.map((p) => p[1])
      if (
        !points.every(
          ([u, v]) =>
            u >= Math.min(...xs) - grid.width * 0.12 &&
            u <= Math.max(...xs) + grid.width * 0.12 &&
            v >= Math.min(...ys) - grid.rise * 0.12 &&
            v <= Math.max(...ys) + grid.rise * 0.12,
        )
      )
        continue
      for (const direction of [1, -1]) {
        if (
          edge.every(([u, v], i) =>
            close(
              [x + u * grid.width, y + v * grid.rise],
              points[(start + direction * i + points.length) % points.length],
            ),
          )
        ) {
          return { type: 11000 + size, rotation, anchor }
        }
      }
    }
  }
}

// The stone wall shares asphalt's gray fill, but its eleven-vertex half-row
// silhouette follows four hexes along one side. Match the complete outline
// before attempting the ordinary filled-cell terrain recovery.
const stoneWallOutlines = Array.from({ length: 6 }, (_, rotation) => {
  const edge: Point[] = [[-0.5, 0]]
  for (let i = 0; i <= 8; i++) edge.push([i / 2 - 0.5, i % 2 ? 2 / 3 : 1 / 3])
  edge.push([3.5, 0])
  const cells: Point[] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ]
  for (let turn = 0; turn < rotation; turn++) {
    for (const p of edge)
      [p[0], p[1]] = [p[0] / 2 - (3 * p[1]) / 4, p[0] + p[1] / 2]
    for (const p of cells) [p[0], p[1]] = [-p[1], p[0] + p[1]]
  }
  const [q, r] = cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  return { rotation, edge: edge.map(([x, y]): Point => [x - q - r / 2, y - r]) }
})

function recoverStoneWall(shape: Panel['shapes'][number], grid: Lattice) {
  if (shape.curved) return
  const points = [...shape.points]
  if (
    points.length > 1 &&
    points[0].every((v, i) => Math.abs(v - points[points.length - 1][i]) < 0.01)
  )
    points.pop()
  if (points.length !== 11) return
  for (const { rotation, edge } of stoneWallOutlines) {
    for (let start = 0; start < points.length; start++) {
      const anchor = grid.axial(
        points[start][0] - edge[0][0] * grid.width,
        points[start][1] - edge[0][1] * grid.rise,
      )
      const [x, y] = grid.pixel(...anchor)
      for (const direction of [1, -1]) {
        if (
          edge.every(([u, v], i) => {
            const p =
              points[(start + direction * i + points.length) % points.length]
            return (
              Math.abs(x + u * grid.width - p[0]) / grid.width < 0.06 &&
              Math.abs(y + v * grid.rise - p[1]) / grid.rise < 0.06
            )
          })
        )
          return { rotation, anchor }
      }
    }
  }
}

function fitGrid(panel: Panel) {
  const connections = new Map<
    string,
    { x: number; y: number; directions: number }
  >()
  for (const line of panel.grid) {
    const [[x0, y0], [x1, y1]] =
      line[0][1] <= line[1][1] ? line : [line[1], line[0]]
    if (Math.abs(x1 - x0) <= 0.2 || y1 - y0 <= 0.2) continue
    const x = Math.round(x0 * 100) / 100
    const y = Math.round(y0 * 100) / 100
    const key = [x, y].join(',')
    const entry = connections.get(key) ?? { x, y, directions: 0 }
    entry.directions |= x1 > x0 ? 1 : 2
    connections.set(key, entry)
  }
  const rows = new Map<number, number[]>()
  for (const { x, y, directions } of connections.values()) {
    if (directions !== 3) continue
    const xs = rows.get(y) ?? []
    xs.push(x)
    rows.set(y, xs)
  }
  const levels = [...rows]
    .filter(([, xs]) => xs.length > 2)
    .sort(([a], [b]) => a - b)
  if (!levels.length)
    throw new Error(
      `Could not read the hex grid on VirtualScape level ${panel.level}.`,
    )
  const widths = levels
    .map(([, xs]) => (Math.max(...xs) - Math.min(...xs)) / (xs.length - 1))
    .sort((a, b) => a - b)
  const width =
    (widths[Math.floor((widths.length - 1) / 2)] +
      widths[Math.floor(widths.length / 2)]) /
    2
  const [top, firstRow] = levels[0]
  const rise =
    levels.length > 1
      ? (levels[levels.length - 1][0] - top) / (levels.length - 1)
      : (width * Math.sqrt(3)) / 2
  if (width <= 1 || rise <= 1)
    throw new Error('The PDF has an invalid hex grid.')
  return new Lattice(Math.min(...firstRow), top + (rise * 2) / 3, width, rise)
}

function tile(
  type: number,
  [q, row]: Point,
  z: number,
  rotation: number,
  color: readonly number[],
  glyphLetter = '\0',
): VirtualScapeTile {
  return {
    type,
    version: 0.0003,
    rotation,
    posX: q + Math.floor(row / 2),
    posY: row,
    posZ: z,
    colorf: `rgba(${color.join(',')},0)`,
    glyphLetter,
    glyphName: '',
    startName: '',
    virtualscapeName: '',
    figure: { name: '', name2: '' },
    personal: {
      pieceSize: 0,
      textureTop: '',
      textureSide: '',
      letter: '',
      name: '',
    },
  }
}

function recover(panels: Map<number, Panel>) {
  const tiles: VirtualScapeTile[] = []
  const heights = new Map<string, number>()
  const unexplainedLevels: number[] = []
  let unexplained = 0
  let ambiguous = 0
  let markedWarehouses = 0
  let droppedStartOverlays = 0
  for (const [level, panel] of [...panels].sort(([a], [b]) => a - b)) {
    const unexplainedBeforeLevel = unexplained
    const grid = fitGrid(panel)
    if (!level) {
      const metadata = virtualscapeTileMetadata.find(
        ({ name }) => name === 'core.void_mat',
      )
      if (!metadata) continue
      for (const shape of panel.shapes) {
        if (
          shape.curved ||
          shape.points.length !== 6 ||
          grid.cellsIn(shape).length !== 14
        )
          continue
        const cells = grid.cellsIn(shape)
        const outer = panel.shapes.some(
          (candidate) =>
            candidate !== shape &&
            !candidate.curved &&
            candidate.points.length === 6 &&
            areaOf(candidate.points) > areaOf(shape.points) &&
            candidate.bounds[0] <= shape.bounds[0] &&
            candidate.bounds[1] <= shape.bounds[1] &&
            candidate.bounds[2] >= shape.bounds[2] &&
            candidate.bounds[3] >= shape.bounds[3] &&
            containsPoint(candidate.points, centerOf(shape.bounds)),
        )
        if (!outer) continue
        const outerShape = panel.shapes.find(
          (candidate) =>
            candidate !== shape &&
            candidate.points.length === 6 &&
            candidate.bounds[0] <= shape.bounds[0] &&
            candidate.bounds[1] <= shape.bounds[1] &&
            candidate.bounds[2] >= shape.bounds[2] &&
            candidate.bounds[3] >= shape.bounds[3] &&
            containsPoint(candidate.points, centerOf(shape.bounds)),
        )
        const nestedMarks = outerShape
          ? panel.shapes.filter(
              (candidate) =>
                candidate !== shape &&
                candidate !== outerShape &&
                candidate.points.length >= 3 &&
                areaOf(candidate.points) < areaOf(outerShape.points) * 0.08 &&
                containsPoint(outerShape.points, centerOf(candidate.bounds)),
            )
          : []
        if (nestedMarks.length < 20) continue
        const cellKeys = new Set(cells.map(([q, r]) => `${q},${r}`))
        const matches: { rotation: number; anchor: Point }[] = []
        for (let rotation = 0; rotation < 6; rotation++) {
          const template = getPieceTemplateCoords({
            clickedHex: { q: 0, r: 0, s: 0 },
            rotation,
            template: Pieces.voidMat,
            isVsTile: false,
          })
          for (const cell of cells) {
            for (const origin of template) {
              const translation: Point = [
                cell[0] - origin.q,
                cell[1] - origin.r,
              ]
              if (
                template.every(({ q, r }) =>
                  cellKeys.has(`${q + translation[0]},${r + translation[1]}`),
                )
              ) {
                const offset = getVirtualscapeAnchorOffset(
                  Pieces.voidMat,
                  rotation,
                )
                matches.push({
                  rotation,
                  anchor: [
                    translation[0] - offset.q,
                    translation[1] - offset.r,
                  ],
                })
                break
              }
            }
            if (matches.some((match) => match.rotation === rotation)) break
          }
        }
        const match = matches.sort((a, b) => a.rotation - b.rotation)[0]
        if (!match) continue
        if (matches.length > 1) ambiguous++
        tiles.push({
          ...tile(
            metadata.type,
            match.anchor,
            0,
            match.rotation,
            metadata.color.slice(0, 3),
          ),
          virtualscapeName: metadata.name,
        })
      }
      continue
    }
    const recoveredContours: Panel['shapes'] = []
    const unknownContours: Panel['shapes'] = []
    const boundsContain = (
      outer: Panel['shapes'][number],
      inner: Panel['shapes'][number],
    ) =>
      outer.bounds[0] <= inner.bounds[0] &&
      outer.bounds[1] <= inner.bounds[1] &&
      outer.bounds[2] >= inner.bounds[2] &&
      outer.bounds[3] >= inner.bounds[3]
    const castle = recoverCastlePieces(panel, grid)
    const castleShapes = new Set(castle.flatMap((piece) => [...piece.shapes]))
    // Pylon outlines are nested in larger gray glyph backgrounds, so recover
    // them before castle/obstacle shape ownership can consume their contours.
    const pylonCenters: Point[] = []
    for (const [index, shape] of panel.shapes.entries()) {
      const areaOfHex = grid.width * grid.rise
      const area = areaOf(shape.points)
      if (
        shape.curved ||
        shape.points.length !== 6 ||
        Math.abs(area / areaOfHex - 1) > 0.12
      )
        continue
      const center = centerOf(shape.bounds)
      if (
        pylonCenters.some(
          ([x, y]) =>
            Math.hypot(
              (center[0] - x) / grid.width,
              (center[1] - y) / grid.rise,
            ) < 0.3,
        )
      )
        continue
      const ports = panel.shapes.filter((candidate, childIndex) => {
        if (
          childIndex === index ||
          candidate.curved ||
          candidate.points.length !== 5 ||
          areaOf(candidate.points) > area * 0.06
        )
          return false
        const port = centerOf(candidate.bounds)
        return (
          Math.hypot(
            (port[0] - center[0]) / grid.width,
            (port[1] - center[1]) / grid.rise,
          ) < 0.75
        )
      })
      const rings = panel.shapes.filter(
        (candidate, childIndex) =>
          childIndex !== index &&
          !candidate.curved &&
          candidate.points.length === 6 &&
          areaOf(candidate.points) / area > 0.35 &&
          areaOf(candidate.points) / area < 0.65 &&
          Math.hypot(
            (centerOf(candidate.bounds)[0] - center[0]) / grid.width,
            (centerOf(candidate.bounds)[1] - center[1]) / grid.rise,
          ) < 0.5,
      )
      const centralMarks = panel.shapes.filter(
        (candidate, childIndex) =>
          childIndex !== index &&
          candidate.points.length >= 10 &&
          areaOf(candidate.points) < area * 0.15 &&
          Math.hypot(
            (centerOf(candidate.bounds)[0] - center[0]) / grid.width,
            (centerOf(candidate.bounds)[1] - center[1]) / grid.rise,
          ) < 0.5,
      )
      if (rings.length < 2 || centralMarks.length < 1 || ports.length < 2)
        continue
      const name =
        ports.length === 2 ? 'custom.pylon_2way' : 'custom.pylon_3way'
      const metadata = virtualscapeTileMetadata.find(
        (entry) => entry.name === name,
      )
      if (!metadata) continue
      pylonCenters.push(center)
      castleShapes.add(index)
      recoveredContours.push(shape)
      tiles.push({
        ...tile(
          metadata.type,
          grid.axial(...center),
          level - 1,
          0,
          metadata.color.slice(0, 3),
        ),
        virtualscapeName: name,
      })
      ambiguous++
    }
    const laur = (
      index: number,
      name: string,
      rotation = 0,
      identityAmbiguous = false,
      z = level - 1,
      anchorOverride?: Point,
    ) => {
      const metadata = virtualscapeTileMetadata.find(
        (entry) => entry.name === name,
      )
      if (!metadata) return
      const shape = panel.shapes[index]
      const anchor = anchorOverride ?? grid.axial(...centerOf(shape.bounds))
      tiles.push({
        ...tile(metadata.type, anchor, z, rotation, metadata.color.slice(0, 3)),
        virtualscapeName: name,
      })
      recoveredContours.push(shape)
      castleShapes.add(index)
      if (identityAmbiguous) ambiguous++
    }
    // Laur and Void symbols are simple filled vector marks rather than terrain
    // contours. Their measured color/area signatures distinguish the families;
    // identical ruin and pillar silhouettes are deliberately flagged.
    const hexArea = grid.width * grid.rise
    // The six standalone Laur silhouettes form one measured row: three
    // identical four-point ruins, then short/arch/long wall outlines.
    const candidates = panel.shapes
      .map((shape, index) => ({ shape, index, center: centerOf(shape.bounds) }))
      .filter(({ shape }) => !shape.curved && shape.points.length === 4)
      .sort((a, b) => a.center[1] - b.center[1] || a.center[0] - b.center[0])
    const rows: (typeof candidates)[] = []
    for (const candidate of candidates) {
      const row = rows.find(
        (group) =>
          Math.abs(group[0].center[1] - candidate.center[1]) < grid.rise * 0.2,
      )
      if (row) row.push(candidate)
      else rows.push([candidate])
    }
    const wallRow = rows
      .map((row) => row.sort((a, b) => a.center[0] - b.center[0]))
      .flatMap((row) =>
        row.slice(0, -5).map((_, start) => row.slice(start, start + 6)),
      )
      .find(
        (row) =>
          row.length === 6 &&
          row
            .slice(1)
            .every(
              (piece, i) =>
                (piece.center[0] - row[i].center[0]) / grid.width > 0.65 &&
                (piece.center[0] - row[i].center[0]) / grid.width < 2.2,
            ),
      )
    if (wallRow && level === 1) {
      wallRow.forEach(({ index }, position) => {
        const names = [
          'custom.aoa_ruined_wall',
          'custom.aoa_ruined_wall_b',
          'custom.aoa_ruined_wall_c',
          'custom.aoa_short_wall',
          'custom.aoa_wall_arch',
          'custom.aoa_long_wall',
        ]
        laur(index, names[position], 0, true)
      })
    } else if (wallRow) {
      for (const { index, shape } of wallRow) {
        castleShapes.add(index)
        recoveredContours.push(shape)
      }
    }

    // The fitted pillars and their small wall marks form paired geometric
    // motifs on the higher panels. Color is deliberately not used to assign
    // object identities.
    const pillarCandidates = panel.shapes
      .map((shape, index) => ({ shape, index, center: centerOf(shape.bounds) }))
      .filter(
        ({ shape }) =>
          !shape.curved &&
          shape.points.length === 6 &&
          areaOf(shape.points) / hexArea > 0.35 &&
          areaOf(shape.points) / hexArea < 0.6,
      )
    const pillarShapes = pillarCandidates.filter(
      (candidate, index) =>
        !pillarCandidates
          .slice(0, index)
          .some(
            (previous) =>
              Math.abs(previous.center[0] - candidate.center[0]) <
                grid.width * 0.1 &&
              Math.abs(previous.center[1] - candidate.center[1]) <
                grid.rise * 0.1,
          ),
    )
    const pillarRows: (typeof pillarShapes)[] = []
    for (const pillar of pillarShapes) {
      const row = pillarRows.find(
        (group) =>
          Math.abs(group[0].center[1] - pillar.center[1]) < grid.rise * 0.2,
      )
      if (row) row.push(pillar)
      else pillarRows.push([pillar])
    }
    const fittedPillarPair = pillarRows
      .map((row) => row.sort((a, b) => a.center[0] - b.center[0]))
      .find(
        (row) =>
          row.length === 2 &&
          (row[1].center[0] - row[0].center[0]) / grid.width > 6,
      )
    if (level === 3 && fittedPillarPair) {
      const sorted = [...fittedPillarPair]
      sorted.forEach(({ index }, i) => {
        laur(
          index,
          i === 0 ? 'custom.aoa_pillar' : 'custom.aoa_triangle_pillar',
          0,
          true,
        )
      })
      for (const { index, shape, center } of panel.shapes.map(
        (shape, index) => ({
          shape,
          index,
          center: centerOf(shape.bounds),
        }),
      )) {
        if (
          shape.curved ||
          shape.points.length !== 4 ||
          areaOf(shape.points) / hexArea > 0.16
        )
          continue
        const pillar = sorted
          .map((candidate) => ({
            ...candidate,
            distance: Math.hypot(
              (center[0] - candidate.center[0]) / grid.width,
              (center[1] - candidate.center[1]) / grid.rise,
            ),
          }))
          .sort((a, b) => a.distance - b.distance)[0]
        if (pillar && pillar.distance < 0.66)
          laur(
            index,
            'custom.aoa_ruined_wall',
            0,
            true,
            level - 2,
            grid.axial(...pillar.center),
          )
      }
    }
    if (level === 2) {
      const baseCandidates = panel.shapes
        .map((shape, index) => ({
          shape,
          index,
          center: centerOf(shape.bounds),
        }))
        .filter(
          ({ shape }) =>
            !shape.curved &&
            shape.points.length === 6 &&
            areaOf(shape.points) / hexArea > 0.35 &&
            areaOf(shape.points) / hexArea < 0.6,
        )
      const bases = baseCandidates.filter(
        (candidate, index) =>
          !baseCandidates
            .slice(0, index)
            .some(
              (previous) =>
                Math.abs(previous.center[0] - candidate.center[0]) <
                  grid.width * 0.1 &&
                Math.abs(previous.center[1] - candidate.center[1]) <
                  grid.rise * 0.1,
            ),
      )
      const baseRows: (typeof bases)[] = []
      for (const base of bases) {
        const row = baseRows.find(
          (group) =>
            Math.abs(group[0].center[1] - base.center[1]) < grid.rise * 0.2,
        )
        if (row) row.push(base)
        else baseRows.push([base])
      }
      const basePair = baseRows
        .map((row) => row.sort((a, b) => a.center[0] - b.center[0]))
        .find(
          (row) =>
            row.length === 2 &&
            (row[1].center[0] - row[0].center[0]) / grid.width > 6,
        )
      for (const base of basePair ?? [])
        laur(base.index, 'custom.aoa_pillar_base')
    }
    const namedObstacles = recoverNamedObstacles(panel, grid)
    for (const obstacle of namedObstacles) {
      const metadata = virtualscapeTileMetadata.find(
        (tile) => tile.name === obstacle.name,
      )
      if (!metadata) continue
      castleShapes.add(obstacle.index)
      recoveredContours.push(panel.shapes[obstacle.index])
      tiles.push({
        ...tile(
          metadata.type,
          obstacle.anchor,
          level - 1,
          obstacle.rotation,
          metadata.color.slice(0, 3),
        ),
        virtualscapeName: obstacle.name,
      })
      if (obstacle.ambiguous) ambiguous++
    }
    for (const piece of castle) {
      tiles.push(
        tile(
          piece.type,
          piece.anchor,
          level - 1,
          piece.rotation,
          virtualscapeTileMetadata
            .find(({ type }) => type === piece.type)
            ?.color.slice(0, 3) ?? [220, 220, 220],
        ),
      )
      if (piece.ambiguous) ambiguous++
      recoveredContours.push(
        ...[...piece.shapes].map((index) => panel.shapes[index]),
      )
    }
    for (const [index, shape] of panel.shapes.entries()) {
      if (castleShapes.has(index)) continue
      const color = shape.color
      const area = areaOf(shape.points)
      const areaOfHex = grid.width * grid.rise
      const isPieceSize = area >= areaOfHex * 0.16
      // Shield marks sit at one of six measured ports relative to their anchor.
      if (
        (level === 1 || level === 2) &&
        shape.points.length === 4 &&
        !shape.curved &&
        area > areaOfHex * 0.08 &&
        area < areaOfHex * 0.3
      ) {
        const offsets: Point[] = [
          [0, -1.1],
          [0.75, -0.6],
          [0.75, 0.52],
          [0, 1.02],
          [-0.75, 0.52],
          [-0.75, -0.6],
        ]
        const center = centerOf(shape.bounds)
        const nearCell = grid.axial(...center)
        const matches: { anchor: Point; rotation: number; error: number }[] = []
        for (let q = nearCell[0] - 2; q <= nearCell[0] + 2; q++)
          for (let r = nearCell[1] - 2; r <= nearCell[1] + 2; r++)
            for (let rotation = 0; rotation < 6; rotation++) {
              const origin = grid.pixel(q, r)
              const expected = [
                origin[0] + offsets[rotation][0] * grid.width,
                origin[1] + offsets[rotation][1] * grid.rise,
              ]
              const error = Math.hypot(
                (center[0] - expected[0]) / grid.width,
                (center[1] - expected[1]) / grid.rise,
              )
              if (error < 0.3) matches.push({ anchor: [q, r], rotation, error })
            }
        const match = matches.sort((a, b) => a.error - b.error)[0]
        const metadata = virtualscapeTileMetadata.find(
          (entry) => entry.name === 'custom.energy_wall',
        )
        if (match && metadata) {
          castleShapes.add(index)
          recoveredContours.push(shape)
          tiles.push({
            ...tile(
              metadata.type,
              match.anchor,
              level - 1,
              match.rotation,
              metadata.color.slice(0, 3),
            ),
            virtualscapeName: metadata.name,
          })
          continue
        }
      }
      if (near(color, ruinColor)) {
        const ruin = recoverRuin(shape, grid)
        if (ruin) {
          recoveredContours.push(shape)
          tiles.push(
            tile(ruin.type, ruin.anchor, level - 1, ruin.rotation, color),
          )
        } else unknownContours.push(shape)
        continue
      }
      const stoneWall = near(color, [120, 120, 120])
        ? recoverStoneWall(shape, grid)
        : undefined
      if (stoneWall) {
        recoveredContours.push(shape)
        tiles.push(
          tile(12004, stoneWall.anchor, level - 1, stoneWall.rotation, color),
        )
        continue
      }
      let land: readonly [number, readonly number[]] | undefined = terrain.find(
        ([, rgb]) => near(color, rgb),
      )
      const innerShapes =
        land?.[0] === 21000 || near(color, [0, 0, 0])
          ? panel.shapes.filter(
              (other) =>
                other !== shape &&
                boundsContain(shape, other) &&
                areaOf(other.points) < area &&
                other.points.every((point) =>
                  containsPoint(shape.points, point),
                ),
            )
          : []
      // Faded cannon gray overlaps concrete's tolerance. Its faded black
      // perimeter establishes that this is an underlying symbol, not a new tile.
      if (land?.[0] === 21000 && near(color, [222, 222, 223])) {
        const perimeter = (rgb: number[]) =>
          panel.shapes.some(
            (border) =>
              border !== shape &&
              near(border.color, rgb) &&
              boundsContain(border, shape) &&
              areaOf(border.points) > area &&
              areaOf(border.points) < 3 * area &&
              shape.points.every((point) =>
                containsPoint(border.points, point),
              ),
          )
        if (perimeter([204, 204, 204]) && !perimeter([0, 0, 0])) continue
      }
      if (
        land?.[0] === 9000 &&
        !panel.shapes.some(
          (border) =>
            border !== shape &&
            boundsContain(border, shape) &&
            near(border.color, [0, 0, 0]) &&
            areaOf(border.points) > area &&
            shape.points.every((point) => containsPoint(border.points, point)),
        )
      )
        continue
      if (
        land?.[0] === 21000 &&
        innerShapes.some((detail) => near(detail.color, [10, 10, 10]))
      ) {
        land = [26000, [220, 220, 220]]
      }
      if (
        near(color, [0, 0, 0]) &&
        [6, 7, 12, 13].includes(shape.points.length) &&
        innerShapes.length === 0 &&
        !shape.curved &&
        [1, 3].includes(grid.cellsIn(shape).length)
      ) {
        land = [25000, [0, 0, 0]]
      }
      const objectColor = objectColors.find((rgb) => near(color, rgb))
      // Height labels distinguish lookalike ice/glacier and walk/outcrop fills.
      // PDF text extraction may separate the digits in a printed height.
      const labels = objectColor
        ? panel.words.flatMap((word) => {
            const text = word.text.replace(/\s/g, '')
            return /^\d+$/.test(text) &&
              containsPoint(shape.points, word.center)
              ? [Number(text)]
              : []
          })
        : []
      let objectCode: number | undefined
      if (objectColor) {
        const size = grid.cellsIn(shape).length
        if (near(color, [0, 84, 0])) {
          objectCode = labels.includes(10)
            ? 10011
            : labels.includes(11)
              ? 10012
              : labels.includes(12)
                ? 10013
                : 10011
        } else if (near(color, [84, 0, 0])) objectCode = 10004
        else if (near(color, [191, 120, 64])) objectCode = 23006
        else if (
          near(color, [178, 178, 178]) &&
          [1, 3].includes(size) &&
          labels.length &&
          (size !== 1 || labels.includes(7))
        )
          objectCode = 27000 + size
        else if (near(color, [178, 178, 255]) && labels.length)
          objectCode = 13000 + size
        else if (near(color, [120, 255, 120])) {
          objectCode = labels.includes(15)
            ? 24015
            : labels.includes(16)
              ? 24016
              : 24014
        } else if (near(color, [255, 255, 0])) objectCode = 24002
      }
      if (objectCode) {
        const cells = grid.cellsIn(shape)
        const anchor = cells[0]
        const rotations = (
          terrainContours[objectCode] ?? terrainContours[1001]
        ).filter(
          ([, footprint]) =>
            footprint.length === cells.length &&
            footprint.every(([q, r]) =>
              cells.some(
                ([x, y]) => x - anchor?.[0] === q && y - anchor?.[1] === r,
              ),
            ),
        )
        let choices = rotations
        if (objectCode === 13003 && anchor) {
          const printedHeights = new Map<string, number>()
          for (const word of panel.words) {
            const height = Number(word.text.replace(/\s/g, ''))
            if (
              ![5, 7, 9].includes(height) ||
              !containsPoint(shape.points, word.center)
            )
              continue
            const [q, row] = grid.axial(...word.center)
            printedHeights.set(
              [q - anchor[0], row - anchor[1]].join(','),
              height,
            )
          }
          const labelled = rotations.filter(([rotation]) =>
            threeHexHeightPatterns[rotation].every(
              ([q, row, height]) =>
                printedHeights.get([q, row].join(',')) === height,
            ),
          )
          // Incomplete or contradictory labels retain the footprint inference.
          if (labelled.length) choices = labelled
        }
        if (anchor && choices.length && pieceCodes[objectCode]) {
          recoveredContours.push(shape)
          tiles.push(
            tile(
              objectCode,
              anchor,
              level - 1,
              Math.min(...choices.map(([r]) => r)),
              color,
            ),
          )
          if (!labels.length || choices.length > 1) ambiguous++
          continue
        }
        // Trunk circles inside the four-hex tree have this same green fill.
        // Defer them until the enclosing footprint has been recovered.
        unknownContours.push(shape)
        continue
      }
      const position = grid.axial(...centerOf(shape.bounds))
      if (land && isPieceSize && shape.points.length >= 6) {
        const cells = grid.cellsIn(shape)
        const anchor = cells[0]
        const code = land[0] + cells.length
        if (!anchor || area < areaOfHex * cells.length * 0.28) continue
        const offsets = new Set(
          cells.map(([q, row]) => [q - anchor[0], row - anchor[1]].join(',')),
        )
        const rotations = (
          terrainContours[code] ??
          terrainContours[1000 + cells.length] ??
          []
        ).filter(
          ([, footprint]) =>
            footprint.length === offsets.size &&
            footprint.every((cell) => offsets.has(cell.join(','))),
        )
        if (!rotations.length || (!pieceCodes[code] && !namedTerrain[code])) {
          unexplained++
          continue
        }
        const named = virtualscapeTileMetadata.find(
          ({ name }) => name === namedTerrain[code],
        )
        // Old VirtualScape (1.0.7) has one Marvel ruin, the intact one, and
        // prints it plain. VirtualScape 1.2+ split it into four variants that
        // share this footprint and prints small marks inside it. So a plain
        // warehouse print is an intact ruin for certain; a marked one needs a
        // review of its variant.
        const isMarkedWarehouse =
          code === 21006 &&
          panel.shapes.some(
            (other) =>
              other !== shape &&
              !fadedColors.some((rgb) => near(other.color, rgb)) &&
              boundsContain(shape, other) &&
              other.points.every((point) => containsPoint(shape.points, point)),
          )
        if (isMarkedWarehouse) markedWarehouses++
        recoveredContours.push(shape)
        tiles.push({
          ...tile(
            // The print establishes the six-hex base. The HSC loader supplies
            // its concrete base under the intact ruin.
            code === 21006 ? 11006 : (named?.type ?? code),
            anchor,
            level - 1,
            Math.min(...rotations.map(([r]) => r)),
            code === 5001 ? [180, 180, 255] : land[1],
          ),
          virtualscapeName: named?.name ?? '',
        })
        for (const cell of cells) heights.set(cell.join(','), level)
        if (
          (rotations.length > 1 && cells.length > 1) ||
          code === 5001 ||
          isMarkedWarehouse
        )
          ambiguous++
      } else if (near(color, glyph)) {
        const [x, y] = centerOf(shape.bounds)
        const labels = panel.words
          .filter(({ text }) => /^[?A-Z]$/.test(text))
          .map((word) => ({
            text: word.text,
            distance: Math.hypot(
              (word.center[0] - x) / grid.width,
              (word.center[1] - y) / grid.rise,
            ),
          }))
          .sort((a, b) => a.distance - b.distance)
        const label = labels[0]?.distance < 0.65 ? labels[0].text : '?'
        tiles.push(
          tile(
            14000 + label.charCodeAt(0),
            position,
            level - 1,
            0,
            glyph,
            label,
          ),
        )
      } else if (
        isPieceSize &&
        ![[0, 0, 0], [255, 0, 0], ...fadedColors].some((rgb) =>
          near(color, rgb),
        )
      ) {
        unknownContours.push(shape)
      }
    }
    // Printed textures are layered inside terrain contours. Their fragments
    // carry no additional piece identity.
    const remainingUnknown = unknownContours.filter(
      (shape) =>
        !recoveredContours.some(
          (terrainShape) =>
            boundsContain(terrainShape, shape) &&
            shape.points.every((point) =>
              containsPoint(terrainShape.points, point),
            ),
        ),
    )
    unexplained += remainingUnknown.length
    if (unexplained > unexplainedBeforeLevel) unexplainedLevels.push(level)
  }
  if (!tiles.length) {
    throw new Error(
      'This PDF does not contain a supported VirtualScape vector map.',
    )
  }
  const start = panels.get(0)
  if (start) {
    const grid = fitGrid(start)
    const occupiedStartCells = new Set<string>()
    const addStartOverlay = (
      type: number,
      cell: Point,
      color: readonly number[],
    ) => {
      const key = cell.join(',')
      if (occupiedStartCells.has(key)) {
        droppedStartOverlays++
        return
      }
      occupiedStartCells.add(key)
      tiles.push(tile(type, cell, heights.get(key) ?? 0, 0, color))
    }
    for (const shape of start.shapes) {
      const color = startColors.find((rgb) => near(shape.color, rgb))
      if (
        !color ||
        !shape.curved ||
        areaOf(shape.points) >= (grid.width * grid.rise) / 2
      )
        continue
      addStartOverlay(15001, grid.axial(...centerOf(shape.bounds)), color)
    }
    for (const word of start.words) {
      if (!/^[1-6]$/.test(word.text)) continue
      const marker = start.shapes
        .filter(
          (shape) =>
            shape.curved &&
            areaOf(shape.points) < (grid.width * grid.rise) / 2 &&
            !startColors.some((rgb) => near(shape.color, rgb)),
        )
        .map((shape) => ({
          shape,
          distance: Math.hypot(
            (word.center[0] - centerOf(shape.bounds)[0]) / grid.width,
            (word.center[1] - centerOf(shape.bounds)[1]) / grid.rise,
          ),
        }))
        .sort((a, b) => a.distance - b.distance)[0]
      if (!marker || marker.distance >= 0.35) continue
      const cell = grid.axial(...centerOf(marker.shape.bounds))
      addStartOverlay(15100 + Number(word.text), cell, marker.shape.color)
    }
    const seenVoidPieces = new Map<string, number>()
    const uniqueTiles: VirtualScapeTile[] = []
    for (const piece of tiles) {
      if (
        ![
          'custom.pylon_2way',
          'custom.pylon_3way',
          'custom.energy_wall',
        ].includes(piece.virtualscapeName)
      ) {
        uniqueTiles.push(piece)
        continue
      }
      const key = `${piece.virtualscapeName}:${piece.posX}:${piece.posY}:${piece.rotation}`
      const previous = seenVoidPieces.get(key)
      if (previous === undefined) {
        seenVoidPieces.set(key, uniqueTiles.length)
        uniqueTiles.push(piece)
        continue
      }
      if (uniqueTiles[previous].posZ > piece.posZ) uniqueTiles[previous] = piece
      ambiguous = Math.max(0, ambiguous - 1)
    }
    tiles.splice(0, tiles.length, ...uniqueTiles)
  }
  return {
    tiles,
    unexplained,
    unexplainedLevels,
    ambiguous,
    droppedStartOverlays,
    markedWarehouses,
  }
}

export async function readVirtualscapePdf(data: Uint8Array, filename: string) {
  const task = getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
  })
  try {
    const pdf = await task.promise
    const panels = new Map<number, Panel>()
    let name = filename.replace(/\.pdf$/i, '')
    let author = ''
    const notes: string[] = []
    for (let number = 1; number <= pdf.numPages; number++) {
      const source = await pdf.getPage(number)
      const page = await readPdfPage(source)
      const found = readPanels(page)
      if (number === 1 && !found.length) {
        name = page.words[0]?.text || name
        const authorLine = page.words.find(({ text }) =>
          /^author\s*:/i.test(text),
        )
        author = authorLine?.text.replace(/^author\s*:\s*/i, '') ?? ''
        notes.push(
          ...page.words
            .slice(1)
            .filter((word) => word !== authorLine)
            .map(({ text }) => text),
        )
      }
      if (number === pdf.numPages && !found.length) {
        const firstNote = page.words.findIndex(({ text }) =>
          /^(?:Required Sets|Requires|Scenario|Description)\s*:/i.test(text),
        )
        if (firstNote >= 0)
          notes.push(...page.words.slice(firstNote).map(({ text }) => text))
      }
      for (const panel of found) {
        if (
          !Number.isSafeInteger(panel.level) ||
          panel.level > HEXGRID_MAX_ALTITUDE + 1
        ) {
          throw new Error(
            'The PDF contains a level outside the supported map range.',
          )
        }
        if (panels.has(panel.level))
          throw new Error(
            `This PDF contains duplicate map level ${panel.level}.`,
          )
        panels.set(panel.level, panel)
      }
      source.cleanup()
    }
    if (![...panels.keys()].some((level) => level > 0)) {
      throw new Error(
        'No VirtualScape vector build instructions found. Scans and Hexoscape PDFs are unsupported.',
      )
    }
    const { markedWarehouses, unexplainedLevels, ...recovered } =
      recover(panels)
    if (recovered.ambiguous) {
      notes.push(
        'Some piece identities or facings could not be established from the PDF. Check those pieces against the original map.',
      )
    }
    if (recovered.unexplained) {
      const levelNote = unexplainedLevels.length
        ? ` (Levels: ${unexplainedLevels.join(', ')}.)`
        : ''
      notes.push(
        `${recovered.unexplained === 1 ? '1 shape in the PDF was' : `${recovered.unexplained} shapes in the PDF were`} not recognized and were left out. Check the map against the original.${levelNote}`,
      )
    }
    if (markedWarehouses) {
      notes.push(
        'Warehouse ruins printed by VirtualScape 1.2 or later were imported as intact ruins with concrete bases. Check the ruin variant and whether a bare concrete base was intended; the PDF does not distinguish them.',
      )
    }
    if (recovered.tiles.some((tile) => tile.type === 16401))
      notes.push(
        'Castle arches were imported with doors. The printed arch does not establish whether its door is present. Check these pieces against the original map.',
      )
    return { ...recovered, name, author, notes: notes.join('\n') }
  } finally {
    await task.destroy()
  }
}

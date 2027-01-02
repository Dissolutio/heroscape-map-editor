import {
  getTicallaOrientationLine,
  isTicallaJungle,
} from '../pdf-svg-shared/ticallaOrientationLine'
import {
  BufferGeometry,
  Shape,
  ShapeGeometry,
  ShapePath,
  ShapeUtils,
  Vector2,
} from 'three'
import { getPieceGameHeight, piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getBoardPieceOriginHexes } from '../pdf-svg-shared/boardPieceOriginHexes'
import { getExportBorderColor } from '../pdf-svg-shared/exportBorderColor'
import {
  get1HexOutlineSvgPolygonPoints,
  get2HexOutlineSvgPolygonPoints,
  get2HexSvgPolygonPointsAt00,
  get3HexOutlineSvgPolygonPoints,
  get3HexSvgPolygonPointsAt00,
  get3HexStraightSvgPolygonPointsAt00,
  getBattlementSvgStrokePolygons,
  getFortressBannerStripePolygons,
  getCastleArchSvgFilledSilhouettePoints,
  getCastleCornerShapeSvgPolygonPoints,
  getCastleEndShapeSvgPolygonPoints,
  getCastleStraightShapeSvgPolygonPoints,
  get4HexOutlineSvgPolygonPoints,
  get4HexSvgPolygonPointsAt00,
  get5HexOutlineSvgPolygonPoints,
  get5HexStraightSvgPolygonPointsAt00,
  get6HexOutlineSvgPolygonPoints,
  get6HexSvgPolygonPointsAt00,
  get7HexOutlineSvgPolygonPoints,
  get7HexSvgPolygonPointsAt00,
  get7HexWallWalkOutlineSvgPolygonPoints,
  get7HexWallWalkSvgPolygonPointsAt00,
  get9HexWallWalkOutlineSvgPolygonPoints,
  get9HexWallWalkSvgPolygonPointsAt00,
  get24HexOutlineSvgPolygonPoints,
  get24HexSvgPolygonPointsAt00,
  genWoodPlankPath1,
  genWoodPlankPath2,
  genWoodPlankPath3,
  generateArrowPath,
  getHexagonSvgPolygonPointsAt00,
  getLadderSvgPolygonPoints,
  getLadderSvgStrokePolygons,
  getFortifiedWallSvgPolygonPoints,
  getJungleTriangleShape,
  getLaurLongWallSvgPolygonPoints,
  getLaurPillarShape,
  getLaurShortWallPolygonPoints,
  getLaurWallRuinSvgPolygonPoints,
  getRoadWallSvgPolygonPoints,
  getShipBowSvgPolygonPoints,
  getShipWallSvgPolygonPoints,
  getHiveBlobSvgStrokePolygons,
  getMarvel6HexOutlineSvgPolygonPoints,
  getMarvel6HexSvgPolygonPointsAt00,
  getMarvelRuinsSvgFilledPolygons,
  getRuins2SvgFilledPolygons,
  getRuins3SvgFilledPolygons,
} from '../pdf-svg-shared/hexPolygonPoints'
import { svgHiveBlobD } from '../svg-map/svg-hive'
import {
  getSvgHexBorderColor,
  getSvgHexFillColor,
  getOutcropTextColor,
} from '../svg-map/getSvgHexColors'
import {
  roadCobblestonePaths,
  snowIceFlakePath,
  toxicNuclearPaths,
} from './svgDecorationPaths'
import { getVoidMatExportGeometry } from '../pdf-svg-shared/voidMatExportGeometry'
import {
  getVoidPylonExportShapes,
  getVoidPylonExportTransform,
} from '../pdf-svg-shared/voidPylonExportSymbol'
import {
  SHROUDSHROOM13_ORIGIN_LINE_COLOR,
  SHROUDSHROOM13_ORIGIN_LINE_WIDTH,
  getShroudshroom13OriginLine,
} from '../pdf-svg-shared/shroudshroom13OriginLine'
import {
  xTransformForMultiHex3Rotation,
  yTransformForMultiHex3Rotation,
} from '../pdf-svg-shared/textRotations'
import {
  type BoardHexes,
  type CubeCoordinate,
  HexTerrain,
  Pieces,
} from '../types'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import {
  HEXGRID_HEX_RADIUS,
  SVG_HEX_APOTHEM,
  SVG_HEX_RADIUS,
  SVG_BORDER_WIDTH,
  SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH,
} from '../utils/constants'
import { isFluidTerrainHex } from '../utils/board-utils'
import { getBoardHex3DCoords, hexUtilsHexToPixel } from '../utils/map-utils'
import {
  svgColors,
  virtualscapeTileColors,
  voidAndPylonsExportColors,
} from '../world/maphex/hexColors'

/**
 * SVGLoader curves are sampled at 24 points per curve. This is roughly an
 * 0.009-world-unit chord error for a radius-1 circular arc; the authored hive
 * artwork is scaled from SVG_HEX_RADIUS to HEXGRID_HEX_RADIUS.
 */
export const SVG_CURVE_SEGMENTS = 24
const BORDER_WIDTH = (SVG_BORDER_WIDTH / SVG_HEX_RADIUS) * HEXGRID_HEX_RADIUS
/** Smaller than their hex, to leave the land in view. PDF and SVG fill it. */
const overlayScales: Record<string, number | undefined> = {
  [HexTerrain.startZone]: 0.5,
  [HexTerrain.glyphPower]: 0.7,
  [HexTerrain.glyphTreasure]: 0.7,
}
export type FlatTileCoverage = 'full' | 'partial' | 'none'

export type FlatTileLabel = {
  text: string
  /** The middle of the printed letters, not a baseline or a text start. */
  position: [number, number, number]
  /** Size in world units, like SVG font sizes. */
  fontSize: number
  /** Wider text is made smaller until it fits. */
  maxWidth: number
  /** The SVG view's text color for this piece. */
  color: string
  /** Omit the contrast outline around this label. */
  noOutline?: boolean
  /**
   * Set for words written along a wall: the wall's direction on the board, in
   * radians from +X toward +Z. Without it, the text is upright on screen.
   */
  wallAngle?: number
}

/**
 * Every size for flat label text, in hex radii. Change these to tune how the
 * labels look; positions come from the piece's shape.
 */
export const FLAT_LABEL_SIZES = {
  height: { fontSize: 0.8, maxWidth: 0.9 },
  glyph: { fontSize: 0.56, maxWidth: 0.68 },
  castleDoor: { fontSize: 0.7, maxWidth: 2.2 },
  laurArch: { fontSize: 0.5, maxWidth: 2.2 },
} as const

export type FlatTileRecipe = {
  inventoryID: string
  coverage: FlatTileCoverage
  missing: string[]
  fillColor: string
  borderColor: string
  fillGeometry?: BufferGeometry
  borderGeometry?: BufferGeometry
  decorations: FlatTileDecoration[]
  labels: FlatTileLabel[]
  label: Pick<FlatTileLabel, 'text' | 'position'>
}

export type FlatTileDecoration = {
  geometry: BufferGeometry
  color: string
  rotatesWithPiece?: boolean
}

export type FlatTileInput = {
  inventoryID: string
  rotation: number
  pieceCoords: CubeCoordinate
  altitude: number
  boardHexes?: BoardHexes
}

export type FlatTileTransform = {
  position: [number, number, number]
  rotationY: number
}

type ShapePoints = {
  corners: Array<{ x: number; y: number }>
}

type FootprintGeometrySource = {
  fill: ShapePoints
  outline: ShapePoints
}

const outlineSources = (
  size: number,
  isWallWalk: boolean,
  isMarvel: boolean,
  borderWidth = BORDER_WIDTH,
): FootprintGeometrySource | undefined => {
  switch (size) {
    case 1:
      return {
        fill: getHexagonSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get1HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 2:
      return {
        fill: get2HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get2HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 3:
      return {
        fill: get3HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get3HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 4:
      return {
        fill: get4HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get4HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 5:
      return {
        fill: get5HexStraightSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get5HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 6:
      return isMarvel
        ? {
            fill: getMarvel6HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: getMarvel6HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              borderWidth,
            ),
          }
        : {
            fill: get6HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get6HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              borderWidth,
            ),
          }
    case 7:
      return isWallWalk
        ? {
            fill: get7HexWallWalkSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get7HexWallWalkOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              borderWidth,
            ),
          }
        : {
            fill: get7HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get7HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              borderWidth,
            ),
          }
    case 9:
      return {
        fill: get9HexWallWalkSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get9HexWallWalkOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    case 24:
      return {
        fill: get24HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get24HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          borderWidth,
        ),
      }
    default:
      return undefined
  }
}

const samePoint = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < 1e-8 && Math.abs(a.y - b.y) < 1e-8

const getClosedLoops = (points: ShapePoints['corners']) => {
  const loops: Array<Array<{ x: number; y: number }>> = []
  let current: Array<{ x: number; y: number }> = []
  for (const point of points) {
    if (current.length > 2 && samePoint(point, current[0])) {
      loops.push(current)
      current = []
    } else {
      current.push(point)
    }
  }
  if (current.length > 2) loops.push(current)
  return loops
}

const pathFromSvgPoints = (points: Array<{ x: number; y: number }>) => {
  const path = new Shape()
  path.moveTo(points[0].x, -points[0].y)
  for (const point of points.slice(1)) path.lineTo(point.x, -point.y)
  path.closePath()
  return path
}

const geometryForPoints = (
  points: ShapePoints['corners'],
  includeInterior = false,
) => {
  const loops = includeInterior ? getClosedLoops(points) : [points]
  const outer = loops[0]?.filter(
    (point, index, list) => index === 0 || !samePoint(point, list[index - 1]),
  )
  if (!outer || outer.length < 3) return undefined

  const shape = pathFromSvgPoints(outer)
  for (const loop of loops.slice(1)) {
    const interior = loop.filter(
      (point, index, list) => index === 0 || !samePoint(point, list[index - 1]),
    )
    if (interior.length >= 3) shape.holes.push(pathFromSvgPoints(interior))
  }
  const geometry = new ShapeGeometry(shape, SVG_CURVE_SEGMENTS)
  // SVG coordinates are +y down; world coordinates are +z down-map. This
  // flip plus the rotation keeps the generated top-facing normal at +Y.
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

type SvgTransform = [number, number, number, number, number, number]

const IDENTITY_TRANSFORM: SvgTransform = [1, 0, 0, 1, 0, 0]

const multiplySvgTransforms = (
  left: SvgTransform,
  right: SvgTransform,
): SvgTransform => [
  left[0] * right[0] + left[2] * right[1],
  left[1] * right[0] + left[3] * right[1],
  left[0] * right[2] + left[2] * right[3],
  left[1] * right[2] + left[3] * right[3],
  left[0] * right[4] + left[2] * right[5] + left[4],
  left[1] * right[4] + left[3] * right[5] + left[5],
]

const svgTransformFor = (value: string | undefined): SvgTransform => {
  if (!value) return IDENTITY_TRANSFORM
  const operations = value.matchAll(/([a-z]+)\(([^)]*)\)/gi)
  let transform = IDENTITY_TRANSFORM
  for (const [, name, rawArguments] of operations) {
    const args = rawArguments
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    let operation = IDENTITY_TRANSFORM
    if (name.toLowerCase() === 'translate') {
      operation = [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0]
    } else if (name.toLowerCase() === 'scale') {
      operation = [args[0] ?? 1, 0, 0, args[1] ?? args[0] ?? 1, 0, 0]
    } else if (name.toLowerCase() === 'rotate') {
      const radians = ((args[0] ?? 0) * Math.PI) / 180
      const cosine = Math.cos(radians)
      const sine = Math.sin(radians)
      const rotation: SvgTransform = [cosine, sine, -sine, cosine, 0, 0]
      const centerX = args[1] ?? 0
      const centerY = args[2] ?? 0
      operation = multiplySvgTransforms(
        multiplySvgTransforms([1, 0, 0, 1, centerX, centerY], rotation),
        [1, 0, 0, 1, -centerX, -centerY],
      )
    }
    transform = multiplySvgTransforms(transform, operation)
  }
  return transform
}

const transformSvgPoint = (transform: SvgTransform, x: number, y: number) => ({
  x: transform[0] * x + transform[2] * y + transform[4],
  y: transform[1] * x + transform[3] * y + transform[5],
})

const flatGeometryFromSvgPath = (
  pathData: string,
  transform: SvgTransform,
  fillColor: string,
): FlatTileDecoration[] => {
  const tokens =
    pathData.match(/[a-zA-Z]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi) ??
    []
  const path = new ShapePath()
  let index = 0
  let command = ''
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0

  const nextPoint = (relative: boolean) => {
    const nextX = Number(tokens[index++])
    const nextY = Number(tokens[index++])
    return transformSvgPoint(
      transform,
      relative ? x + nextX : nextX,
      relative ? y + nextY : nextY,
    )
  }

  while (index < tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) command = tokens[index++]
    if (!command) throw new Error('Unsupported SVG decoration path')
    const relative = command === command.toLowerCase()
    switch (command.toUpperCase()) {
      case 'M': {
        const point = nextPoint(relative)
        path.moveTo(point.x, point.y)
        x = Number(tokens[index - 2]) + (relative ? x : 0)
        y = Number(tokens[index - 1]) + (relative ? y : 0)
        startX = x
        startY = y
        command = relative ? 'l' : 'L'
        break
      }
      case 'L': {
        const point = nextPoint(relative)
        path.lineTo(point.x, point.y)
        x = Number(tokens[index - 2]) + (relative ? x : 0)
        y = Number(tokens[index - 1]) + (relative ? y : 0)
        break
      }
      case 'H': {
        const nextX = Number(tokens[index++])
        x = relative ? x + nextX : nextX
        const point = transformSvgPoint(transform, x, y)
        path.lineTo(point.x, point.y)
        break
      }
      case 'V': {
        const nextY = Number(tokens[index++])
        y = relative ? y + nextY : nextY
        const point = transformSvgPoint(transform, x, y)
        path.lineTo(point.x, point.y)
        break
      }
      case 'C': {
        const values = tokens.slice(index, index + 6).map(Number)
        index += 6
        const points = [
          transformSvgPoint(
            transform,
            relative ? x + values[0] : values[0],
            relative ? y + values[1] : values[1],
          ),
          transformSvgPoint(
            transform,
            relative ? x + values[2] : values[2],
            relative ? y + values[3] : values[3],
          ),
          transformSvgPoint(
            transform,
            relative ? x + values[4] : values[4],
            relative ? y + values[5] : values[5],
          ),
        ]
        path.bezierCurveTo(
          points[0].x,
          points[0].y,
          points[1].x,
          points[1].y,
          points[2].x,
          points[2].y,
        )
        x = relative ? x + values[4] : values[4]
        y = relative ? y + values[5] : values[5]
        break
      }
      case 'Z': {
        path.currentPath?.closePath()
        x = startX
        y = startY
        command = ''
        break
      }
      default:
        throw new Error(`Unsupported SVG decoration path command: ${command}`)
    }
  }

  return svgShapePathToFlatGeometries(path, {
    scale: HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS,
    fillColor,
  })
}

const terrainDecorationsForPiece = (
  inventoryID: string,
): FlatTileDecoration[] => {
  const piece = piecesSoFar[inventoryID]
  if (!piece || !isDecoratedTerrain(piece.terrain)) return []

  let hexes: CubeCoordinate[]
  try {
    hexes = getPieceTemplateCoords({
      clickedHex: { q: 0, r: 0, s: 0 },
      rotation: 0,
      template: piece.template,
      isVsTile: false,
    })
  } catch {
    hexes = [{ q: 0, r: 0, s: 0 }]
  }
  const uniqueHexes = new Map(
    hexes.map((hex) => [`${hex.q},${hex.r},${hex.s}`, hex]),
  )
  const decorations: FlatTileDecoration[] = []
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  for (const hex of uniqueHexes.values()) {
    const isAuxiliary = hex.q !== 0 || hex.r !== 0 || hex.s !== 0
    const paths =
      piece.terrain === HexTerrain.snow || piece.terrain === HexTerrain.ice
        ? [
            {
              d: snowIceFlakePath,
              transform: `scale(${0.105 * SVG_HEX_RADIUS}) translate(-28.7, -1074.2)`,
              color:
                piece.terrain === HexTerrain.snow
                  ? svgColors.snowDecor
                  : svgColors.iceDecor,
            },
          ]
        : piece.terrain === HexTerrain.road ||
            piece.terrain === HexTerrain.wallWalk
          ? roadCobblestonePaths.map((d) => ({
              d,
              transform: `translate(${-28.812 * 11}, ${-2038.11 * 11}) scale(11)`,
              color: svgColors.roadDecor,
            }))
          : piece.terrain === HexTerrain.toxic ||
              piece.terrain === HexTerrain.toxicWater
            ? toxicNuclearPaths.map((d) => ({
                d,
                transform: `translate(${-28.73 * 11}, ${-1556.155 * 11}) scale(11)`,
                color:
                  piece.terrain === HexTerrain.toxic
                    ? svgColors.toxicLandDecor
                    : svgColors.toxicWaterDecor,
              }))
            : [
                genWoodPlankPath1(SVG_HEX_RADIUS, SVG_BORDER_WIDTH),
                genWoodPlankPath2(SVG_HEX_RADIUS, SVG_BORDER_WIDTH),
                genWoodPlankPath3(SVG_HEX_RADIUS, SVG_BORDER_WIDTH),
              ].map(({ path }) => ({
                d: path,
                transform: isAuxiliary ? 'rotate(180)' : undefined,
                color: svgColors.cannon,
              }))
    const pixel = hexUtilsHexToPixel(hex)
    for (const { d, transform, color } of paths) {
      const cellDecorations = flatGeometryFromSvgPath(
        d,
        svgTransformFor(transform),
        color,
      )
      for (const decoration of cellDecorations) {
        if (piece.size === 1) decoration.rotatesWithPiece = false
        decoration.geometry.translate(pixel.x * scale, 0, pixel.y * scale)
      }
      decorations.push(...cellDecorations)
    }
  }
  return decorations
}

const reverseGeometryWinding = (geometry: BufferGeometry) => {
  const index = geometry.getIndex()
  if (index) {
    for (let triangle = 0; triangle < index.count; triangle += 3) {
      const second = index.getX(triangle + 1)
      const third = index.getX(triangle + 2)
      index.setX(triangle + 1, third)
      index.setX(triangle + 2, second)
    }
    index.needsUpdate = true
  } else {
    const position = geometry.getAttribute('position')
    for (let triangle = 0; triangle < position.count; triangle += 3) {
      for (const attribute of Object.values(geometry.attributes)) {
        const array = attribute.array
        const itemSize = attribute.itemSize
        for (let component = 0; component < itemSize; component += 1) {
          const secondIndex = (triangle + 1) * itemSize + component
          const thirdIndex = (triangle + 2) * itemSize + component
          const second = array[secondIndex]
          array[secondIndex] = array[thirdIndex]
          array[thirdIndex] = second
        }
        attribute.needsUpdate = true
      }
    }
  }
  geometry.computeVertexNormals()
  return geometry
}

const signedArea = (points: Vector2[]) => ShapeUtils.area(points)

const createHiveDecorations = (
  fillColor: string,
  showColorBorders: boolean,
): FlatTileDecoration[] => {
  const path = parseHiveBlobPath()
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  const shiftX = -2 * ((Math.sqrt(3) / 2) * SVG_HEX_RADIUS) * scale
  const shiftY = -SVG_HEX_RADIUS * scale
  const { corners: footprint } = get6HexSvgPolygonPointsAt00(SVG_HEX_RADIUS)
  const { corners: outline } = get6HexOutlineSvgPolygonPoints(
    SVG_HEX_RADIUS,
    SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH,
  )
  const blobFill = svgShapePathToFlatGeometries(path, {
    scale,
    shiftX,
    shiftZ: shiftY,
    fillColor,
  })
  const blobStrokePoints = getHiveBlobSvgStrokePolygons(
    SVG_HEX_RADIUS,
    SVG_BORDER_WIDTH / 2.4,
  )
    .map((polygon) =>
      polygon.map((point) => ({
        x: point.x * scale + shiftX,
        y: point.y * scale + shiftY,
      })),
    )
    .flatMap((polygon) => [...polygon, polygon[0]])
  const blobStrokeGeometry = geometryForPoints(blobStrokePoints, true)
  const blobStroke = blobStrokeGeometry
    ? [{ geometry: blobStrokeGeometry, color: '#000000' }]
    : []
  const ellipseDecorations = [
    [9.4113, 82.45652, 16.650465, 10.742236, SVG_BORDER_WIDTH / 4],
    [12.63397, 101.25543, 14.502019, 8.5937881, SVG_BORDER_WIDTH / 4],
    [49.15758, 77.35397, 25.244253, 12.622127, SVG_BORDER_WIDTH / 2.8],
    [49.96326, 98.30132, 23.901474, 8.3252325, SVG_BORDER_WIDTH / 3.6],
  ].flatMap(([cx, cy, rx, ry, svgStrokeWidth]) => {
    const halfWidth = (svgStrokeWidth * scale) / 2
    const ring = ellipsePoints(
      cx,
      cy,
      rx + halfWidth / scale,
      ry + halfWidth / scale,
    )
    const inner = ellipsePoints(
      cx,
      cy,
      rx - halfWidth / scale,
      ry - halfWidth / scale,
    )
    const scaledRing = ring.map((point) => ({
      x: point.x * scale,
      y: point.y * scale,
    }))
    const scaledInner = inner.map((point) => ({
      x: point.x * scale,
      y: point.y * scale,
    }))
    const ringGeometry = geometryForPoints(
      [...scaledRing, scaledRing[0], ...scaledInner, scaledInner[0]],
      true,
    )
    const fillGeometry = geometryForPoints(scaledInner)
    return [
      ...(ringGeometry ? [{ geometry: ringGeometry, color: '#000000' }] : []),
      ...(fillGeometry ? [{ geometry: fillGeometry, color: fillColor }] : []),
    ]
  })

  const layers = [
    ...polygonsToDecorations([svgPointsToWorld(footprint)], fillColor),
    ...polygonsToDecorations(
      [svgPointsToWorld(outline)],
      borderColorFor(Pieces.hive, HexTerrain.hive, showColorBorders),
    ),
    ...blobFill,
    ...blobStroke,
    ...ellipseDecorations,
  ]
  // Separate overlapping hive artwork to avoid depth fighting.
  layers.forEach(({ geometry }, index) => {
    geometry.translate(0, index * 0.0008, 0)
  })
  return layers
}

const parseHiveBlobPath = () => {
  const tokens =
    svgHiveBlobD.match(
      /[a-zA-Z]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi,
    ) ?? []
  const path = new ShapePath()
  let index = 0
  let x = 0
  let y = 0

  while (index < tokens.length) {
    const command = tokens[index++]
    if (command === 'm' || command === 'M') {
      const nextX = Number(tokens[index++])
      const nextY = Number(tokens[index++])
      x = command === 'm' ? x + nextX : nextX
      y = command === 'm' ? y + nextY : nextY
      path.moveTo(x, y)
    } else if (command === 'c' || command === 'C') {
      const relative = command === 'c'
      const control1X = Number(tokens[index++])
      const control1Y = Number(tokens[index++])
      const control2X = Number(tokens[index++])
      const control2Y = Number(tokens[index++])
      const endX = Number(tokens[index++])
      const endY = Number(tokens[index++])
      const nextX = relative ? x + endX : endX
      const nextY = relative ? y + endY : endY
      path.bezierCurveTo(
        relative ? x + control1X : control1X,
        relative ? y + control1Y : control1Y,
        relative ? x + control2X : control2X,
        relative ? y + control2Y : control2Y,
        nextX,
        nextY,
      )
      x = nextX
      y = nextY
    } else if (command.toLowerCase() === 'z') {
      path.currentPath?.closePath()
    } else {
      throw new Error(`Unsupported hive SVG path command: ${command}`)
    }
  }
  return path
}

const ellipsePoints = (cx: number, cy: number, rx: number, ry: number) => {
  const points = Array.from({ length: 48 }, (_, index) => {
    const angle = (index / 48) * Math.PI * 2
    return {
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    }
  })
  return points
}

const polygonsToDecorations = (
  polygons: Array<Array<{ x: number; y: number }>>,
  color: string,
) =>
  polygons.flatMap((corners) => {
    const geometry = geometryForPoints(corners)
    return geometry ? [{ geometry, color }] : []
  })

const svgPointListToWorld = (value: string) => {
  const coordinates =
    value.match(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi) ?? []
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  const points = []
  for (let index = 0; index + 1 < coordinates.length; index += 2) {
    points.push({
      x: Number(coordinates[index]) * scale,
      y: Number(coordinates[index + 1]) * scale,
    })
  }
  return points
}

const svgPointsToWorld = (points: Array<{ x: number; y: number }>) => {
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  return points.map((point) => ({
    x: point.x * scale,
    y: point.y * scale,
  }))
}

const capsulePoints = (
  start: { x: number; y: number },
  end: { x: number; y: number },
  width: number,
) => {
  const angle = Math.atan2(end.y - start.y, end.x - start.x)
  const radius = width / 2
  const points = []
  for (let index = 0; index <= 8; index += 1) {
    const theta = angle - Math.PI / 2 + (Math.PI * index) / 8
    points.push({
      x: end.x + radius * Math.cos(theta),
      y: end.y + radius * Math.sin(theta),
    })
  }
  for (let index = 0; index <= 8; index += 1) {
    const theta = angle + Math.PI / 2 + (Math.PI * index) / 8
    points.push({
      x: start.x + radius * Math.cos(theta),
      y: start.y + radius * Math.sin(theta),
    })
  }
  return points
}

const strokePolygonsToDecorations = (
  polygons: Array<Array<{ x: number; y: number }>>,
  color: string,
) => {
  const loops = polygons.flatMap((polygon) => [...polygon, polygon[0]])
  const geometry = geometryForPoints(loops, true)
  return geometry ? [{ geometry, color }] : []
}

const artworkDecorationsForPiece = (
  inventoryID: string,
  fillColor: string,
  showColorBorders: boolean,
): FlatTileDecoration[] => {
  const width = (SVG_BORDER_WIDTH / SVG_HEX_RADIUS) * HEXGRID_HEX_RADIUS
  const castleColor = svgColors.castleInterior
  const svgWidth = SVG_BORDER_WIDTH
  if (inventoryID === Pieces.shroudshroom13) {
    const line = getShroudshroom13OriginLine(
      0,
      SVG_HEX_RADIUS,
      SVG_BORDER_WIDTH,
    )
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          capsulePoints(
            { x: line.x1, y: line.y1 },
            { x: line.x2, y: line.y2 },
            SHROUDSHROOM13_ORIGIN_LINE_WIDTH,
          ),
        ),
      ],
      SHROUDSHROOM13_ORIGIN_LINE_COLOR,
    )
  }
  if (inventoryID === Pieces.fortifiedWall) {
    return polygonsToDecorations(
      [
        svgPointListToWorld(
          getFortifiedWallSvgPolygonPoints(SVG_HEX_RADIUS, svgWidth).points,
        ),
      ],
      fillColor,
    )
  }
  if (inventoryID === Pieces.roadWall) {
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          getRoadWallSvgPolygonPoints(SVG_HEX_RADIUS, 0).corners,
        ),
      ],
      fillColor,
    )
  }
  if (inventoryID === Pieces.shipWall || inventoryID === Pieces.shipBow) {
    const corners =
      inventoryID === Pieces.shipWall
        ? getShipWallSvgPolygonPoints(SVG_HEX_RADIUS, 0).corners
        : getShipBowSvgPolygonPoints(SVG_HEX_RADIUS, 0).corners
    return polygonsToDecorations([svgPointsToWorld(corners)], fillColor)
  }
  if (
    inventoryID === Pieces.laurWallSquarePillar ||
    inventoryID === Pieces.laurWallPillarStackable ||
    inventoryID === Pieces.laurWallTrianglePillar
  ) {
    const { squarePoints, trianglePoints } = getLaurPillarShape(
      SVG_HEX_RADIUS,
      svgWidth,
    )
    const points =
      inventoryID === Pieces.laurWallTrianglePillar
        ? trianglePoints
        : squarePoints
    return polygonsToDecorations(
      [svgPointListToWorld(points)],
      // Always the wall's pink: black on dark purple can't be read.
      svgColors.outlineLaurWall,
    )
  }
  if (
    inventoryID === Pieces.laurWallShort ||
    inventoryID === Pieces.laurWallShortStackable
  ) {
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          getLaurShortWallPolygonPoints(SVG_HEX_RADIUS, 0.5).corners,
        ),
      ],
      fillColor,
    )
  }
  if (
    inventoryID === Pieces.laurWallLong ||
    inventoryID === Pieces.laurWallLongStackable ||
    inventoryID === Pieces.laurWallArch
  ) {
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          getLaurLongWallSvgPolygonPoints(SVG_HEX_RADIUS).corners,
        ),
      ],
      fillColor,
    )
  }
  if (
    inventoryID === Pieces.laurWallRuin1 ||
    inventoryID === Pieces.laurWallRuin2 ||
    inventoryID === Pieces.laurWallRuin3
  ) {
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          getLaurWallRuinSvgPolygonPoints(SVG_HEX_RADIUS).corners,
        ),
      ],
      fillColor,
    )
  }
  if (inventoryID === Pieces.deflectorShield) {
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          getLaurLongWallSvgPolygonPoints(SVG_HEX_RADIUS).corners,
        ),
      ],
      svgColors.deflectorShield,
    )
  }
  if (inventoryID === Pieces.voidMat || inventoryID === Pieces.voidMarker) {
    const { outline } = getVoidMatExportGeometry({
      inventoryID,
      pieceCoords: { q: 0, r: 0, s: 0 },
      rotation: 0,
    })
    return polygonsToDecorations(
      [svgPointsToWorld(outline)],
      voidAndPylonsExportColors.voidMat,
    )
  }
  const pylonShapes = getVoidPylonExportShapes(inventoryID)
  if (pylonShapes) {
    const transform = svgTransformFor(
      getVoidPylonExportTransform(SVG_HEX_RADIUS),
    )
    const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
    return pylonShapes.flatMap((shape) => {
      const color =
        shape.fill === 'black'
          ? voidAndPylonsExportColors.voidPylonBlack
          : shape.fill === 'lightGray'
            ? voidAndPylonsExportColors.voidPylonLightGray
            : voidAndPylonsExportColors.voidPylonGray
      if (shape.type === 'path') {
        return flatGeometryFromSvgPath(
          shape.d.endsWith('Z') || shape.d.endsWith('z')
            ? shape.d
            : `${shape.d} Z`,
          transform,
          color,
        )
      }
      const points = ellipsePoints(shape.cx, shape.cy, shape.rx, shape.ry).map(
        (point) => {
          const transformed = transformSvgPoint(transform, point.x, point.y)
          return { x: transformed.x * scale, y: transformed.y * scale }
        },
      )
      return polygonsToDecorations([points], color)
    })
  }
  if (inventoryID === Pieces.cannon) {
    const radius = SVG_HEX_RADIUS * 0.5
    const arrowWidth = (radius * 2 * 12) / 17.46
    return [
      ...polygonsToDecorations(
        [svgPointsToWorld(ellipsePoints(0, 0, radius, radius))],
        fillColor,
      ),
      ...flatGeometryFromSvgPath(
        generateArrowPath(arrowWidth),
        IDENTITY_TRANSFORM,
        '#FFFFFF',
      ),
    ]
  }
  if (inventoryID === Pieces.ropeLadder) {
    const radius = SVG_HEX_RADIUS * 0.4
    const diameter = radius * 2
    const apothem = SVG_HEX_APOTHEM
    const arrowWidth = diameter / 1.3
    const rectangle = [
      { x: apothem - diameter / 2, y: -diameter / 2 },
      { x: apothem + diameter / 2, y: -diameter / 2 },
      { x: apothem + diameter / 2, y: diameter / 2 },
      { x: apothem - diameter / 2, y: diameter / 2 },
    ]
    return [
      ...polygonsToDecorations([svgPointsToWorld(rectangle)], fillColor),
      ...flatGeometryFromSvgPath(
        generateArrowPath(arrowWidth),
        svgTransformFor(`translate(${apothem}, -17)`),
        '#FFFFFF',
      ),
      ...flatGeometryFromSvgPath(
        generateArrowPath(arrowWidth),
        svgTransformFor(`translate(${apothem}, 15) rotate(180)`),
        '#FFFFFF',
      ),
    ]
  }
  if (isTicallaJungle(inventoryID)) {
    const line = getTicallaOrientationLine(
      SVG_HEX_RADIUS,
      SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH,
    )
    return polygonsToDecorations(
      [
        svgPointsToWorld(
          capsulePoints(
            { x: line.x1, y: line.y1 },
            { x: line.x2, y: line.y2 },
            SHROUDSHROOM13_ORIGIN_LINE_WIDTH,
          ),
        ),
      ],
      SHROUDSHROOM13_ORIGIN_LINE_COLOR,
    )
  }
  if (
    piecesSoFar[inventoryID].terrain === HexTerrain.palm ||
    piecesSoFar[inventoryID].terrain === HexTerrain.brush
  ) {
    const triangle = getJungleTriangleShape(SVG_HEX_RADIUS, svgWidth).points
    return [
      ...polygonsToDecorations(
        [svgPointListToWorld(triangle)],
        borderColorFor(
          inventoryID,
          piecesSoFar[inventoryID].terrain,
          showColorBorders,
        ),
      ),
    ]
  }
  if (inventoryID === Pieces.hive)
    return createHiveDecorations(fillColor, showColorBorders)
  if (inventoryID === Pieces.ruins2) {
    return strokePolygonsToDecorations(
      getRuins2SvgFilledPolygons(HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS / 5),
      fillColor,
    )
  }
  if (inventoryID === Pieces.ruins3) {
    return strokePolygonsToDecorations(
      getRuins3SvgFilledPolygons(HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS / 5),
      fillColor,
    )
  }
  if (
    inventoryID === Pieces.marvel ||
    inventoryID === Pieces.marvelBroken ||
    inventoryID === Pieces.marvelNoUpper ||
    inventoryID === Pieces.marvelNoUpperBroken
  ) {
    return strokePolygonsToDecorations(
      getMarvelRuinsSvgFilledPolygons(HEXGRID_HEX_RADIUS, 2 * width),
      fillColor,
    )
  }
  if (inventoryID === Pieces.battlement) {
    const [outerBorder, innerFill] = getBattlementSvgStrokePolygons(
      HEXGRID_HEX_RADIUS,
      width / 2,
    )
    return [
      ...polygonsToDecorations([outerBorder], svgColors.battlementBorder),
      ...polygonsToDecorations([innerFill], fillColor),
    ]
  }
  if (inventoryID === Pieces.fortressBanner) {
    const [outerBorder, innerFill] = getBattlementSvgStrokePolygons(
      HEXGRID_HEX_RADIUS,
      width / 2,
    )
    return [
      ...polygonsToDecorations([innerFill], fillColor),
      ...polygonsToDecorations(
        getFortressBannerStripePolygons(HEXGRID_HEX_RADIUS),
        '#ffffff',
      ),
      ...polygonsToDecorations([outerBorder], svgColors.battlementBorder),
    ]
  }
  if (inventoryID === Pieces.ladder) {
    const { corners } = getLadderSvgPolygonPoints(HEXGRID_HEX_RADIUS, 0)
    const strokePolygons = getLadderSvgStrokePolygons(
      HEXGRID_HEX_RADIUS,
      width / 4,
    )
    return [
      ...polygonsToDecorations([corners], fillColor),
      ...strokePolygonsToDecorations(strokePolygons.slice(0, 2), '#000000'),
      ...polygonsToDecorations(strokePolygons.slice(2), '#000000'),
    ]
  }
  if (
    inventoryID === Pieces.castleBaseCorner ||
    inventoryID === Pieces.castleWallCorner
  ) {
    return polygonsToDecorations(
      [getCastleCornerShapeSvgPolygonPoints(HEXGRID_HEX_RADIUS, width).corners],
      castleColor,
    )
  }
  if (
    inventoryID === Pieces.castleBaseStraight ||
    inventoryID === Pieces.castleWallStraight
  ) {
    return polygonsToDecorations(
      [
        getCastleStraightShapeSvgPolygonPoints(HEXGRID_HEX_RADIUS, width)
          .corners,
      ],
      castleColor,
    )
  }
  if (
    inventoryID === Pieces.castleBaseEnd ||
    inventoryID === Pieces.castleWallEnd
  ) {
    return polygonsToDecorations(
      [getCastleEndShapeSvgPolygonPoints(HEXGRID_HEX_RADIUS, width).corners],
      castleColor,
    )
  }
  if (
    inventoryID === Pieces.castleArch ||
    inventoryID === Pieces.castleArchNoDoor
  ) {
    const arch = getCastleArchSvgFilledSilhouettePoints(
      HEXGRID_HEX_RADIUS,
      width,
      width / 4,
    ).corners
    return polygonsToDecorations([arch], castleColor)
  }
  return []
}

/** The same text colors as SvgMapHex and SvgMapBoardPiece. */
const labelColorFor = (inventoryID: string, terrain: string) => {
  switch (terrain) {
    case HexTerrain.glyphPower:
    case HexTerrain.glyphTreasure:
      return svgColors.glyphText
    case HexTerrain.shroudshroom:
      return svgColors.shroudshroomText
    case HexTerrain.outcrop:
    case HexTerrain.lavaRockOutcrop:
    case HexTerrain.toxicOutcrop:
    case HexTerrain.glacier:
      return getOutcropTextColor(terrain, false)
    case HexTerrain.tree:
    case HexTerrain.snowTree:
      return svgColors.evergreenText
    default:
      return inventoryID === Pieces.laurWallArch
        ? svgColors.evergreenText
        : svgColors.jungleText
  }
}

const artworkLabelsForPiece = (inventoryID: string, rotation = 0) => {
  const piece = piecesSoFar[inventoryID]
  if (!piece) return []

  const labels: FlatTileLabel[] = []
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  const addLabel = (
    text: string,
    x: number,
    y: number,
    size: { fontSize: number; maxWidth: number } = FLAT_LABEL_SIZES.height,
    wallAngle?: number,
  ) => {
    labels.push({
      text,
      position: [x * scale, 0, y * scale],
      fontSize: size.fontSize * HEXGRID_HEX_RADIUS,
      maxWidth: size.maxWidth * HEXGRID_HEX_RADIUS,
      color: labelColorFor(inventoryID, piece.terrain),
      ...((piece.terrain === HexTerrain.glyphPower ||
        piece.terrain === HexTerrain.glyphTreasure) && { noOutline: true }),
      ...(wallAngle === undefined ? {} : { wallAngle }),
    })
  }
  const offsetLabel = (text: string, x: number, y: number) =>
    addLabel(text, x, y)
  /** A word in the middle of a wall that runs along the piece's own +X. */
  const wallLabel = (
    text: string,
    distance: number,
    size: { fontSize: number; maxWidth: number },
  ) => {
    const angle = (rotation * Math.PI) / 3
    addLabel(
      text,
      distance * Math.cos(angle),
      distance * Math.sin(angle),
      size,
      angle,
    )
  }
  const normalizedRotation = ((rotation % 6) + 6) % 6
  const height = getPieceGameHeight(inventoryID)
  const glyphLetter = piece.glyphLetter
  const terrain = piece.terrain
  if (
    terrain === HexTerrain.glyphPower ||
    terrain === HexTerrain.glyphTreasure
  ) {
    addLabel(glyphLetter ?? '?', 0, 0, FLAT_LABEL_SIZES.glyph)
  } else if (
    (terrain === HexTerrain.tree ||
      terrain === HexTerrain.snowTree ||
      terrain === HexTerrain.palm ||
      terrain === HexTerrain.brush ||
      terrain === HexTerrain.outcrop ||
      terrain === HexTerrain.lavaRockOutcrop ||
      terrain === HexTerrain.toxicOutcrop ||
      terrain === HexTerrain.glacier) &&
    ![
      Pieces.tree415,
      Pieces.outcrop3,
      Pieces.lavaRockOutcrop3,
      Pieces.toxicOutcrop3,
      Pieces.glacier3,
      Pieces.glacier4,
      Pieces.glacier6,
    ].includes(inventoryID)
  ) {
    if (height != null) addLabel(`${height}`, 0, 0)
  } else if (terrain === HexTerrain.shroudshroom) {
    const text =
      inventoryID === Pieces.shroudshroom7
        ? 'Y'
        : inventoryID === Pieces.shroudshroom10
          ? 'M'
          : 'A'
    if (inventoryID === Pieces.shroudshroom13) {
      offsetLabel(
        text,
        xTransformForMultiHex3Rotation[normalizedRotation] ?? 0,
        yTransformForMultiHex3Rotation[normalizedRotation] ?? 0,
      )
    } else {
      addLabel(text, 0, 0)
    }
  } else if (inventoryID === Pieces.tree415) {
    // The middle of the four hexes. The SVG's own numbers for this piece are
    // where its text starts, not its middle.
    const angle = (rotation * Math.PI) / 3
    const x = 1.5 * SVG_HEX_APOTHEM
    const y = 0.75 * SVG_HEX_RADIUS
    if (height != null) {
      addLabel(
        `${height}`,
        x * Math.cos(angle) - y * Math.sin(angle),
        x * Math.sin(angle) + y * Math.cos(angle),
      )
    }
  } else if (
    inventoryID === Pieces.outcrop3 ||
    inventoryID === Pieces.lavaRockOutcrop3 ||
    inventoryID === Pieces.toxicOutcrop3 ||
    inventoryID === Pieces.glacier3
  ) {
    const ring = [
      [2 * SVG_HEX_APOTHEM, 0],
      [SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-2 * SVG_HEX_APOTHEM, 0],
      [-SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
    ]
    const index = Math.floor(normalizedRotation)
    offsetLabel('5', 0, 0)
    for (const [label, point] of [
      ['9', ring[index]],
      ['7', ring[(index + 1) % ring.length]],
    ] as const) {
      if (point) offsetLabel(label, point[0], point[1])
    }
  } else if (inventoryID === Pieces.glacier4) {
    const ring = [
      [2 * SVG_HEX_APOTHEM, 0],
      [SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-2 * SVG_HEX_APOTHEM, 0],
      [-SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
    ]
    const outer = [
      [3 * SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [0, 3 * SVG_HEX_RADIUS],
      [-3 * SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-3 * SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [0, -3 * SVG_HEX_RADIUS],
      [3 * SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
    ]
    const index = Math.floor(normalizedRotation)
    offsetLabel('7', 0, 0)
    const points = [ring[index], ring[(index + 1) % 6], outer[index]]
    for (const [label, point] of [
      ['11', points[0]],
      ['11', points[1]],
      ['9', points[2]],
    ] as const) {
      if (point) offsetLabel(label, point[0], point[1])
    }
  } else if (inventoryID === Pieces.glacier6) {
    const ring = [
      [2 * SVG_HEX_APOTHEM, 0],
      [SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-2 * SVG_HEX_APOTHEM, 0],
      [-SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
    ]
    const outer = [
      [3 * SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [0, 3 * SVG_HEX_RADIUS],
      [-3 * SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [-3 * SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [0, -3 * SVG_HEX_RADIUS],
      [3 * SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
    ]
    const extended = [
      [4 * SVG_HEX_APOTHEM, 0],
      [-2 * SVG_HEX_APOTHEM, 0],
      [-SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [SVG_HEX_APOTHEM, -1.5 * SVG_HEX_RADIUS],
      [-2 * SVG_HEX_APOTHEM, -3 * SVG_HEX_RADIUS],
      [2 * SVG_HEX_APOTHEM, -3 * SVG_HEX_RADIUS],
    ]
    const secondExtended = [
      [-SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
      [2 * SVG_HEX_APOTHEM, 3 * SVG_HEX_RADIUS],
      [-2 * SVG_HEX_APOTHEM, 3 * SVG_HEX_RADIUS],
      [-4 * SVG_HEX_APOTHEM, 0],
      [2 * SVG_HEX_APOTHEM, 0],
      [SVG_HEX_APOTHEM, 1.5 * SVG_HEX_RADIUS],
    ]
    const index = Math.floor(normalizedRotation)
    const positions = [
      ring[index],
      ring[(index + 1) % 6],
      outer[index],
      extended[index],
      secondExtended[index],
    ]
    offsetLabel('9', 0, 0)
    const texts = ['17', '17', '9', '17', '17']
    positions.forEach((point, positionIndex) => {
      if (point) offsetLabel(texts[positionIndex], point[0], point[1])
    })
  } else if (
    terrain === HexTerrain.castleBase ||
    terrain === HexTerrain.castleWall
  ) {
    if (
      inventoryID === Pieces.castleArch ||
      inventoryID === Pieces.castleArchNoDoor
    ) {
      // Like the 2D view: the word on the middle hex, and no height.
      wallLabel('D O O R', 2 * SVG_HEX_APOTHEM, FLAT_LABEL_SIZES.castleDoor)
    } else if (height != null && height > 0) {
      addLabel(`${height}`, 0, 0)
    }
  } else if (inventoryID === Pieces.laurWallArch) {
    const { corners } = getLaurLongWallSvgPolygonPoints(SVG_HEX_RADIUS)
    const xs = corners.map(({ x }) => x)
    wallLabel(
      'ARCH',
      (Math.min(...xs) + Math.max(...xs)) / 2,
      FLAT_LABEL_SIZES.laurArch,
    )
  }
  return labels
}

export const svgShapePathToFlatGeometries = (
  path: ShapePath,
  {
    scale,
    shiftX = 0,
    shiftZ = 0,
    fillColor,
  }: {
    scale: number
    shiftX?: number
    shiftZ?: number
    fillColor: string
  },
): FlatTileDecoration[] => {
  const decorations: FlatTileDecoration[] = []
  for (const shape of path.toShapes(false)) {
    const geometry = new ShapeGeometry(shape, SVG_CURVE_SEGMENTS)
    geometry.scale(scale, -scale, 1)
    // SVG y-down becomes world +Z. The reflection reverses triangle
    // winding, so reverse it once before sharing the geometry.
    geometry.rotateX(-Math.PI / 2)
    reverseGeometryWinding(geometry)
    geometry.translate(shiftX, 0, shiftZ)
    decorations.push({ geometry, color: fillColor })
  }
  return decorations
}

const geometryCache = new Map<string, FlatTileRecipe>()

const isDecoratedTerrain = (terrain: string) =>
  [
    HexTerrain.snow,
    HexTerrain.ice,
    HexTerrain.road,
    HexTerrain.wallWalk,
    HexTerrain.toxic,
    HexTerrain.toxicWater,
    HexTerrain.wood,
  ].includes(terrain as HexTerrain)

const getCoverage = (
  inventoryID: string,
  piece: (typeof piecesSoFar)[string],
  geometryAvailable: boolean,
) => {
  if (!geometryAvailable) {
    return {
      coverage: 'none' as const,
      missing: [`${piece.title} has no flat geometry recipe`],
    }
  }
  if (piece.terrain === HexTerrain.startZone) {
    return {
      coverage: 'partial' as const,
      missing: ['Legacy start-zone concentric circles are not represented'],
    }
  }
  if (inventoryID === Pieces.voidMat) {
    return {
      coverage: 'partial' as const,
      missing: ['Void Mat cell-grid strokes are not represented'],
    }
  }
  if (
    inventoryID === Pieces.twoWayPylon ||
    inventoryID === Pieces.threeWayPylon
  ) {
    return {
      coverage: 'partial' as const,
      missing: ['Thin black outlines on pylon panels are not represented'],
    }
  }
  if (
    piece.isHexTerrainPiece ||
    [
      HexTerrain.tree,
      HexTerrain.snowTree,
      HexTerrain.palm,
      HexTerrain.brush,
      HexTerrain.outcrop,
      HexTerrain.lavaRockOutcrop,
      HexTerrain.toxicOutcrop,
      HexTerrain.glacier,
      HexTerrain.shroudshroom,
      HexTerrain.glyphPower,
      HexTerrain.glyphTreasure,
    ].includes(piece.terrain as HexTerrain) ||
    [
      Pieces.fortifiedWall,
      Pieces.hive,
      Pieces.ruins2,
      Pieces.ruins3,
      Pieces.marvel,
      Pieces.marvelBroken,
      Pieces.marvelNoUpper,
      Pieces.marvelNoUpperBroken,
      Pieces.battlement,
      Pieces.ladder,
      Pieces.castleBaseCorner,
      Pieces.castleBaseStraight,
      Pieces.castleBaseEnd,
      Pieces.castleWallCorner,
      Pieces.castleWallStraight,
      Pieces.castleWallEnd,
      Pieces.castleArch,
      Pieces.castleArchNoDoor,
      Pieces.shipWall,
      Pieces.shipBow,
      Pieces.cannon,
      Pieces.ropeLadder,
      Pieces.roadWall,
      Pieces.laurWallSquarePillar,
      Pieces.laurWallPillarStackable,
      Pieces.laurWallTrianglePillar,
      Pieces.laurWallShort,
      Pieces.laurWallShortStackable,
      Pieces.laurWallLong,
      Pieces.laurWallLongStackable,
      Pieces.laurWallArch,
      Pieces.laurWallRuin1,
      Pieces.laurWallRuin2,
      Pieces.laurWallRuin3,
      Pieces.deflectorShield,
      Pieces.voidMarker,
    ].includes(inventoryID)
  ) {
    return { coverage: 'full' as const, missing: [] }
  }
  return {
    coverage: 'partial' as const,
    missing: [
      `${piece.title} SVG symbol is not represented beyond its footprint`,
    ],
  }
}

const svgColorHex = (inventoryID: string, terrain: string) => ({
  inventoryID,
  terrain,
  altitude: 0,
  rotation: 0,
  boardHexID: '',
  boardPieceID: '',
  pieceCoords: { q: 0, r: 0, s: 0 },
})

const fillColorFor = (inventoryID: string, terrain: string) => {
  const svgColor = getSvgHexFillColor(svgColorHex(inventoryID, terrain))
  return (
    (svgColor !== 'transparent' && svgColor) ||
    svgColors[inventoryID] ||
    svgColors[terrain] ||
    virtualscapeTileColors[terrain] ||
    '#808080'
  )
}

const borderColorFor = (
  inventoryID: string,
  terrain: string,
  showColorBorders = true,
) => {
  const hex = svgColorHex(inventoryID, terrain)
  const colorBorder = getSvgHexBorderColor(hex)
  if (
    terrain === HexTerrain.toxicOutcrop ||
    terrain === HexTerrain.castleWall ||
    terrain === HexTerrain.castleBase ||
    terrain === HexTerrain.laurWall
  )
    return colorBorder
  return getExportBorderColor({
    terrain,
    isFluid: isFluidTerrainHex(terrain),
    isSubLevel: false,
    useTerrainBorderColor: showColorBorders,
    colorBorder,
    defaultBorderColor: svgColors.glacierText,
  })
}

const piecesWithSvgHexFootprints = new Set([
  Pieces.castleBaseCorner,
  Pieces.castleBaseStraight,
  Pieces.castleBaseEnd,
  Pieces.castleWallCorner,
  Pieces.castleWallStraight,
  Pieces.castleWallEnd,
  Pieces.laurWallSquarePillar,
  Pieces.laurWallPillarStackable,
  Pieces.laurWallTrianglePillar,
  Pieces.shroudshroom7,
  Pieces.shroudshroom10,
  Pieces.shroudshroom13,
])

const piecesWithoutSvgHexFootprints = new Set([
  Pieces.fortifiedWall,
  Pieces.hive,
  Pieces.ruins2,
  Pieces.ruins3,
  Pieces.battlement,
  Pieces.ladder,
  Pieces.castleArch,
  Pieces.castleArchNoDoor,
  Pieces.shipWall,
  Pieces.shipBow,
  Pieces.cannon,
  Pieces.ropeLadder,
  Pieces.roadWall,
  Pieces.laurWallShort,
  Pieces.laurWallShortStackable,
  Pieces.laurWallLong,
  Pieces.laurWallLongStackable,
  Pieces.laurWallArch,
  Pieces.laurWallRuin1,
  Pieces.laurWallRuin2,
  Pieces.laurWallRuin3,
  Pieces.deflectorShield,
  Pieces.voidMat,
  Pieces.voidMarker,
  Pieces.twoWayPylon,
  Pieces.threeWayPylon,
])

const terrainsWithSvgHexFootprints = new Set([
  HexTerrain.tree,
  HexTerrain.snowTree,
  HexTerrain.palm,
  HexTerrain.brush,
  HexTerrain.outcrop,
  HexTerrain.lavaRockOutcrop,
  HexTerrain.toxicOutcrop,
  HexTerrain.glacier,
  HexTerrain.shroudshroom,
])

const hasSvgHexFootprint = (
  inventoryID: string,
  piece: (typeof piecesSoFar)[string],
) =>
  !piecesWithoutSvgHexFootprints.has(inventoryID) &&
  (piece.isHexTerrainPiece ||
    piecesWithSvgHexFootprints.has(inventoryID) ||
    terrainsWithSvgHexFootprints.has(piece.terrain as HexTerrain) ||
    piece.terrain === HexTerrain.glyphPower ||
    piece.terrain === HexTerrain.glyphTreasure ||
    piece.terrain === HexTerrain.startZone)

const makeRecipe = (
  inventoryID: string,
  showColorBorders: boolean,
): FlatTileRecipe | undefined => {
  const piece = piecesSoFar[inventoryID]
  if (!piece) return undefined
  const fillColor = fillColorFor(inventoryID, piece.terrain)
  const treeBorderTerrain = [
    HexTerrain.tree,
    HexTerrain.snowTree,
    HexTerrain.palm,
    HexTerrain.brush,
    HexTerrain.outcrop,
    HexTerrain.lavaRockOutcrop,
    HexTerrain.toxicOutcrop,
    HexTerrain.glacier,
    HexTerrain.glyphPower,
    HexTerrain.glyphTreasure,
  ].includes(piece.terrain as HexTerrain)
  const treeBorderPiece =
    treeBorderTerrain ||
    inventoryID === Pieces.hive ||
    inventoryID === Pieces.laurWallSquarePillar ||
    inventoryID === Pieces.laurWallPillarStackable ||
    inventoryID === Pieces.laurWallTrianglePillar ||
    inventoryID === Pieces.shroudshroom7 ||
    inventoryID === Pieces.shroudshroom10
  const outlineWidth = treeBorderPiece
    ? (SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH / SVG_HEX_RADIUS) *
      HEXGRID_HEX_RADIUS
    : BORDER_WIDTH
  const source = hasSvgHexFootprint(inventoryID, piece)
    ? outlineSources(
        piece.size,
        piece.terrain === HexTerrain.wallWalk,
        piece.template === Pieces.marvel,
        outlineWidth,
      )
    : undefined
  const isCastleArch =
    inventoryID === Pieces.castleArch || inventoryID === Pieces.castleArchNoDoor
  // The door silhouette overlaps its backing. Use the lower fill layer for
  // the backing so the two surfaces do not compete for the same depth.
  const fillPoints = isCastleArch
    ? get3HexStraightSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS).corners
    : source?.fill.corners
  const fillGeometry = fillPoints ? geometryForPoints(fillPoints) : undefined
  const borderGeometry =
    source && piece.terrain !== HexTerrain.startZone
      ? geometryForPoints(source.outline.corners, true)
      : undefined
  const overlayScale = overlayScales[piece.terrain]
  if (overlayScale)
    for (const geometry of [fillGeometry, borderGeometry])
      geometry?.scale(overlayScale, 1, overlayScale)
  const decorations = [
    ...artworkDecorationsForPiece(inventoryID, fillColor, showColorBorders),
    ...terrainDecorationsForPiece(inventoryID),
  ]
  const labels = artworkLabelsForPiece(inventoryID)
  const { coverage, missing } = getCoverage(
    inventoryID,
    piece,
    !!fillGeometry || !!borderGeometry || decorations.length > 0,
  )
  return {
    inventoryID,
    coverage,
    missing,
    fillColor,
    borderColor: borderColorFor(inventoryID, piece.terrain, showColorBorders),
    fillGeometry,
    borderGeometry,
    decorations,
    labels,
    label: {
      text: `${piece.title} (${inventoryID})`,
      position: [0, 0, 0],
    },
  }
}

/**
 * Recipes are cached by catalogue identity (including variants) and border
 * style, never by instance rotation or coordinates.
 */
export const getFlatTileRecipe = (
  inventoryID: string,
  showColorBorders = true,
) => {
  const cacheKey = `${inventoryID}\u0000${showColorBorders ? 'color' : 'plain'}`
  if (!geometryCache.has(cacheKey)) {
    const recipe = makeRecipe(inventoryID, showColorBorders)
    if (recipe) geometryCache.set(cacheKey, recipe)
  }
  return geometryCache.get(cacheKey)
}

export const getFlatTileArtworkLabels = (inventoryID: string, rotation = 0) =>
  artworkLabelsForPiece(inventoryID, rotation)

export const getFlatTileCoverage = (inventoryID: string) => {
  const recipe = getFlatTileRecipe(inventoryID)
  return recipe
    ? { coverage: recipe.coverage, missing: [...recipe.missing] }
    : { coverage: 'none' as const, missing: ['Not present in piecesSoFar'] }
}

export const getFlatTileTransform = ({
  inventoryID,
  rotation,
  pieceCoords,
  altitude,
  boardHexes = {},
}: FlatTileInput): FlatTileTransform => {
  const piece = piecesSoFar[inventoryID]
  const decoded = {
    boardPieceID: `flat-preview~${inventoryID}`,
    inventoryID,
    altitude,
    rotation,
    boardHexID: `${altitude + 1}~${pieceCoords.q}~${pieceCoords.r}`,
    pieceCoords,
    terrain: piece?.terrain ?? 'unknown',
  }
  // This follows the SVG origin-hex policy where an origin is represented in
  // occupancy. Pieces rendered through separate overlay paths intentionally
  // fall back to their BoardPiece coordinates, matching SvgMapBoardPiece.
  const resolvedOrigin = getBoardPieceOriginHexes([decoded], boardHexes)[0]?.hex
  const origin = resolvedOrigin ?? {
    ...pieceCoords,
    altitude: altitude + 1,
  }
  const position = getBoardHex3DCoords({
    ...pieceCoords,
    ...origin,
    altitude: origin.altitude ?? altitude + 1,
  })
  return {
    position: [position.x, position.y, position.z],
    // Cube rotation +1 takes east toward +Z; around world +Y that is a
    // negative Three.js angle. Keep fractional steps (notably 0.5) intact.
    rotationY: (-rotation * Math.PI) / 3,
  }
}

export const convertFlatTile = (input: FlatTileInput) => {
  const recipe = getFlatTileRecipe(input.inventoryID)
  if (!recipe) return undefined
  const transform = getFlatTileTransform(input)
  const labels = artworkLabelsForPiece(input.inventoryID, input.rotation).map(
    (label) => {
      return {
        ...label,
        position: [
          transform.position[0] + label.position[0],
          transform.position[1] + label.position[1],
          transform.position[2] + label.position[2],
        ] as [number, number, number],
      }
    },
  )
  return {
    recipe,
    transform,
    labels,
    // Kept as world-space metadata, outside the rotated geometry group.
    label: {
      ...recipe.label,
      position: transform.position,
    },
  }
}

export const rotateFlatTileCoordinate = (
  coordinate: CubeCoordinate,
  rotation: number,
): CubeCoordinate => hexUtilsRotateAroundOrigin_000(coordinate, rotation)

export const flatTilePolygonArea = (geometry: BufferGeometry) => {
  const positions = geometry.getAttribute('position')
  const index = geometry.getIndex()
  let area = 0
  const triangleIndexCount = index?.count ?? positions.count
  for (let triangle = 0; triangle < triangleIndexCount; triangle += 3) {
    const indices = index
      ? [
          index.getX(triangle),
          index.getX(triangle + 1),
          index.getX(triangle + 2),
        ]
      : [triangle, triangle + 1, triangle + 2]
    const a = new Vector2(
      positions.getX(indices[0]),
      positions.getZ(indices[0]),
    )
    const b = new Vector2(
      positions.getX(indices[1]),
      positions.getZ(indices[1]),
    )
    const c = new Vector2(
      positions.getX(indices[2]),
      positions.getZ(indices[2]),
    )
    area += Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2
  }
  return area
}

export const getFlatTileCatalogueCoverage = () =>
  Object.values(piecesSoFar)
    .map((piece) => {
      const coverage = getFlatTileCoverage(piece.id)
      return {
        inventoryID: piece.id,
        title: piece.title,
        coverage: coverage.coverage,
        missing: coverage.missing,
      }
    })
    .sort((a, b) => a.inventoryID.localeCompare(b.inventoryID))

export const renderFlatTileCoverageMarkdown = () => {
  const rows = getFlatTileCatalogueCoverage()
  const totals = rows.reduce(
    (counts, row) => {
      counts[row.coverage] += 1
      return counts
    },
    { full: 0, partial: 0, none: 0 },
  )
  return [
    '# Flat-tile SVG coverage',
    '',
    `Generated from \`piecesSoFar\` (${rows.length} catalogue entries).`,
    '',
    `| Status | Count |`,
    `| --- | ---: |`,
    `| Full | ${totals.full} |`,
    `| Partial | ${totals.partial} |`,
    `| None | ${totals.none} |`,
    '',
    '“Full” means the converter represents the piece’s flat SVG artwork at its',
    'own level, including decorations, piece symbols, and separate upright labels.',
    'It does not claim sublevel, overlay, or export-mode parity. Partial entries',
    'list the exact SVG feature not represented; none entries have no geometry.',
    '',
    'Coverage is based on the catalogue SVG branches and flat-preview output.',
    'Per-level filtering, overlay visibility, and the empty `undrawnExportPieces`',
    'set do not determine artwork coverage.',
    '',
    '| Piece ID | Catalogue name | Status | Missing / caveat |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      (row) =>
        `| \`${row.inventoryID}\` | ${row.title.replace(/\\/g, '\\\\').replace(/\|/g, '\\|')} | ${row.coverage} | ${row.missing.join('; ') || '—'} |`,
    ),
    '',
  ].join('\n')
}

// Exposed for tests that distinguish the area of a compound border ring from
// the solid footprint; ShapeUtils uses the same SVG point convention.
export const flatTileShapeLoopArea = (
  points: Array<{ x: number; y: number }>,
) => Math.abs(signedArea(points.map((point) => new Vector2(point.x, point.y))))

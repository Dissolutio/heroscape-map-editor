import {
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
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
import {
  get1HexOutlineSvgPolygonPoints,
  get2HexOutlineSvgPolygonPoints,
  get2HexSvgPolygonPointsAt00,
  get3HexOutlineSvgPolygonPoints,
  get3HexSvgPolygonPointsAt00,
  get3HexStraightSvgPolygonPointsAt00,
  getBattlementSvgStrokePolygons,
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
  getHexagonSvgPolygonPointsAt00,
  getLadderSvgPolygonPoints,
  getLadderSvgStrokePolygons,
  getHiveBlobSvgStrokePolygons,
  getMarvel6HexOutlineSvgPolygonPoints,
  getMarvel6HexSvgPolygonPointsAt00,
  getMarvelRuinsSvgFilledPolygons,
  getRuins2SvgFilledPolygons,
  getRuins3SvgFilledPolygons,
} from '../pdf-svg-shared/hexPolygonPoints'
import { svgHiveBlobD } from '../svg-map/svg-hive'
import {
  type BoardHexes,
  type CubeCoordinate,
  HexTerrain,
  Pieces,
} from '../types'
import { SvgHexDecor } from '../svg-map/SvgMapShapes'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import {
  HEXGRID_HEX_RADIUS,
  SVG_HEX_APOTHEM,
  SVG_HEX_RADIUS,
  SVG_BORDER_WIDTH,
} from '../utils/constants'
import { getBoardHex3DCoords, hexUtilsHexToPixel } from '../utils/map-utils'
import { svgColors, virtualscapeTileColors } from '../world/maphex/hexColors'

/**
 * SVGLoader curves are sampled at 24 points per curve. This is roughly an
 * 0.009-world-unit chord error for a radius-1 circular arc; the authored hive
 * artwork is scaled from SVG_HEX_RADIUS to HEXGRID_HEX_RADIUS.
 */
export const SVG_CURVE_SEGMENTS = 24
const BORDER_WIDTH = (SVG_BORDER_WIDTH / SVG_HEX_RADIUS) * HEXGRID_HEX_RADIUS
export type FlatTileCoverage = 'full' | 'partial' | 'none'

export type FlatTileLabel = {
  text: string
  position: [number, number, number]
}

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
  label: FlatTileLabel
}

export type FlatTileDecoration = {
  geometry: BufferGeometry
  color: string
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
): FootprintGeometrySource | undefined => {
  switch (size) {
    case 1:
      return {
        fill: getHexagonSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get1HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 2:
      return {
        fill: get2HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get2HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 3:
      return {
        fill: get3HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get3HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 4:
      return {
        fill: get4HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get4HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 5:
      return {
        fill: get5HexStraightSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get5HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 6:
      return isMarvel
        ? {
            fill: getMarvel6HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: getMarvel6HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              BORDER_WIDTH,
            ),
          }
        : {
            fill: get6HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get6HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              BORDER_WIDTH,
            ),
          }
    case 7:
      return isWallWalk
        ? {
            fill: get7HexWallWalkSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get7HexWallWalkOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              BORDER_WIDTH,
            ),
          }
        : {
            fill: get7HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
            outline: get7HexOutlineSvgPolygonPoints(
              HEXGRID_HEX_RADIUS,
              BORDER_WIDTH,
            ),
          }
    case 9:
      return {
        fill: get9HexWallWalkSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get9HexWallWalkOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
        ),
      }
    case 24:
      return {
        fill: get24HexSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS),
        outline: get24HexOutlineSvgPolygonPoints(
          HEXGRID_HEX_RADIUS,
          BORDER_WIDTH,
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
      const rotation: SvgTransform = [
        cosine,
        sine,
        -sine,
        cosine,
        0,
        0,
      ]
      const centerX = args[1] ?? 0
      const centerY = args[2] ?? 0
      operation = multiplySvgTransforms(
        multiplySvgTransforms(
          [1, 0, 0, 1, centerX, centerY],
          rotation,
        ),
        [1, 0, 0, 1, -centerX, -centerY],
      )
    }
    transform = multiplySvgTransforms(transform, operation)
  }
  return transform
}

const transformSvgPoint = (
  transform: SvgTransform,
  x: number,
  y: number,
) => ({
  x: transform[0] * x + transform[2] * y + transform[4],
  y: transform[1] * x + transform[3] * y + transform[5],
})

const flatGeometryFromSvgPath = (
  pathData: string,
  transform: SvgTransform,
  fillColor: string,
): FlatTileDecoration[] => {
  const tokens =
    pathData.match(
      /[a-zA-Z]|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi,
    ) ?? []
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

const svgDecorationElements = (
  node: ReactNode,
  parentTransform: SvgTransform,
  output: FlatTileDecoration[],
) => {
  if (Array.isArray(node)) {
    node.forEach((child) => {
      svgDecorationElements(child, parentTransform, output)
    })
    return
  }
  if (!isValidElement(node)) return

  const element = node as ReactElement<{
    children?: ReactNode
    d?: string
    fill?: string
    transform?: string
  }>
  if (element.type === Fragment) {
    svgDecorationElements(element.props.children, parentTransform, output)
    return
  }
  if (typeof element.type === 'function') {
    const Component = element.type as (
      props: typeof element.props,
    ) => ReactNode
    svgDecorationElements(
      Component(element.props),
      parentTransform,
      output,
    )
    return
  }

  const transform =
    element.type === 'g'
      ? multiplySvgTransforms(
          parentTransform,
          svgTransformFor(element.props.transform),
        )
      : parentTransform
  if (element.type === 'path' && element.props.d) {
    const fill = element.props.fill
    if (fill && fill !== 'none') {
      output.push(
        ...flatGeometryFromSvgPath(element.props.d, transform, fill),
      )
    }
    return
  }
  svgDecorationElements(element.props.children, transform, output)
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
  for (const hex of uniqueHexes.values()) {
    const boardHex = {
      id: `1~${hex.q}~${hex.r}`,
      ...hex,
      altitude: 1,
      pieceID: `${hex.q}~${hex.r}~${hex.s}~0~${inventoryID}`,
      inventoryID,
      terrain: piece.terrain,
      pieceRotation: 0,
      isObstacleOrigin: hex.q === 0 && hex.r === 0 && hex.s === 0,
      isObstacleAuxiliary: hex.q !== 0 || hex.r !== 0 || hex.s !== 0,
    }
    const cellDecorations: FlatTileDecoration[] = []
    svgDecorationElements(
      SvgHexDecor({ hex: boardHex }),
      IDENTITY_TRANSFORM,
      cellDecorations,
    )
    const pixel = hexUtilsHexToPixel(hex)
    const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
    for (const decoration of cellDecorations) {
      decoration.geometry.translate(pixel.x * scale, 0, pixel.y * scale)
    }
    decorations.push(...cellDecorations)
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

const createHiveDecorations = (fillColor: string): FlatTileDecoration[] => {
  const path = parseHiveBlobPath()
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  const shiftX = -2 * ((Math.sqrt(3) / 2) * SVG_HEX_RADIUS) * scale
  const shiftY = -SVG_HEX_RADIUS * scale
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

  return [...blobFill, ...blobStroke, ...ellipseDecorations]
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
): FlatTileDecoration[] => {
  const width = (SVG_BORDER_WIDTH / SVG_HEX_RADIUS) * HEXGRID_HEX_RADIUS
  const castleColor = svgColors.castleInterior
  if (inventoryID === Pieces.hive) return createHiveDecorations(fillColor)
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
    const underlay =
      get3HexStraightSvgPolygonPointsAt00(HEXGRID_HEX_RADIUS).corners
    const arch = getCastleArchSvgFilledSilhouettePoints(
      HEXGRID_HEX_RADIUS,
      width,
      width / 4,
    ).corners
    return [
      ...polygonsToDecorations([underlay], fillColor),
      ...polygonsToDecorations([arch], castleColor),
    ]
  }
  return []
}

const artworkLabelsForPiece = (inventoryID: string, rotation = 0) => {
  const piece = piecesSoFar[inventoryID]
  if (!piece) return []

  const labels: FlatTileLabel[] = []
  const center: [number, number, number] = [0, 0, 0]
  const height = getPieceGameHeight(inventoryID)
  const glyphLetter = piece.glyphLetter
  const terrain = piece.terrain
  if (
    terrain === HexTerrain.glyphPower ||
    terrain === HexTerrain.glyphTreasure
  ) {
    labels.push({ text: glyphLetter ?? '?', position: center })
  } else if (
    terrain === HexTerrain.tree ||
    terrain === HexTerrain.snowTree ||
    terrain === HexTerrain.palm ||
    terrain === HexTerrain.brush ||
    terrain === HexTerrain.outcrop ||
    terrain === HexTerrain.lavaRockOutcrop ||
    terrain === HexTerrain.toxicOutcrop ||
    terrain === HexTerrain.glacier
  ) {
    if (height != null) labels.push({ text: `${height}`, position: center })
  } else if (terrain === HexTerrain.shroudshroom) {
    const text =
      inventoryID === Pieces.shroudshroom7
        ? 'Y'
        : inventoryID === Pieces.shroudshroom10
          ? 'M'
          : 'A'
    labels.push({ text, position: center })
  } else if (
    terrain === HexTerrain.castleBase ||
    terrain === HexTerrain.castleWall
  ) {
    if (height != null && height > 0) {
      labels.push({ text: `${height}`, position: center })
    }
    if (
      inventoryID === Pieces.castleArch ||
      inventoryID === Pieces.castleArchNoDoor
    ) {
      const flipped = [2, 3, 4].includes(((rotation % 6) + 6) % 6)
      const x = (flipped ? -2 : 2) * SVG_HEX_APOTHEM
      const angle = (rotation * Math.PI) / 3
      const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
      labels.push({
        text: 'D O O R',
        position: [
          (x * Math.cos(angle)) * scale,
          0,
          (x * Math.sin(angle)) * scale,
        ],
      })
    }
  } else if (
    inventoryID === Pieces.laurWallArch
  ) {
    const pieceRotation = (((rotation % 6) + 6) % 6) * 60
    const svgX =
      pieceRotation === 150 || pieceRotation === 210
        ? -2.75 * SVG_HEX_APOTHEM
        : 0.65 * SVG_HEX_APOTHEM
    const angle = (rotation * Math.PI) / 3
    const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
    labels.push({
      text: 'ARCH',
      position: [
        (svgX * Math.cos(angle)) * scale,
        0,
        (svgX * Math.sin(angle)) * scale,
      ],
    })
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
  for (const shape of SVGLoader.createShapes(path)) {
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
  piece: (typeof piecesSoFar)[string],
  geometryAvailable: boolean,
) => {
  if (!geometryAvailable) {
    return {
      coverage: 'none' as const,
      missing: ['No flat artwork geometry for this catalogue piece'],
    }
  }
  if (piece.isHexTerrainPiece) {
    return { coverage: 'full' as const, missing: [] }
  }
  return {
    coverage: 'partial' as const,
    missing: [
      'Per-piece SVG artwork not represented by the footprint is incomplete',
    ],
  }
}

const fillColorFor = (inventoryID: string, terrain: string) =>
  svgColors[inventoryID] ??
  svgColors[terrain] ??
  virtualscapeTileColors[terrain] ??
  '#808080'

const borderColorFor = (size: number, terrain: string) => {
  if (
    terrain === HexTerrain.water ||
    terrain === HexTerrain.wellspringWater ||
    terrain === HexTerrain.toxicWater ||
    terrain === HexTerrain.swampWater ||
    terrain === HexTerrain.lava ||
    terrain === HexTerrain.ice ||
    terrain === HexTerrain.shadow
  ) {
    return svgColors.outlineWater
  }
  return (
    svgColors[`outline${size}`] ??
    (terrain === HexTerrain.road ? svgColors.outlineRoad5 : undefined) ??
    '#202020'
  )
}

const makeRecipe = (inventoryID: string): FlatTileRecipe | undefined => {
  const piece = piecesSoFar[inventoryID]
  if (!piece) return undefined
  const fillColor = fillColorFor(inventoryID, piece.terrain)
  const source = outlineSources(
    piece.size,
    piece.terrain === HexTerrain.wallWalk,
    inventoryID === Pieces.marvel ||
      inventoryID === Pieces.marvelBroken ||
      inventoryID === Pieces.marvelNoUpper ||
      inventoryID === Pieces.marvelNoUpperBroken,
  )
  const fillGeometry = source
    ? geometryForPoints(source.fill.corners)
    : undefined
  const borderGeometry = source
    ? geometryForPoints(source.outline.corners, true)
    : undefined
  const decorations = [
    ...artworkDecorationsForPiece(inventoryID, fillColor),
    ...terrainDecorationsForPiece(inventoryID),
  ]
  const labels = artworkLabelsForPiece(inventoryID)
  const { coverage, missing } = getCoverage(
    piece,
    (!!fillGeometry && !!borderGeometry) || decorations.length > 0,
  )
  return {
    inventoryID,
    coverage,
    missing,
    fillColor,
    borderColor: borderColorFor(piece.size, piece.terrain),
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
 * Geometry is cached by catalogue identity (including variants), never by
 * instance rotation or coordinates. Consumers share these immutable meshes.
 */
export const getFlatTileRecipe = (inventoryID: string) => {
  if (!geometryCache.has(inventoryID)) {
    const recipe = makeRecipe(inventoryID)
    if (recipe) geometryCache.set(inventoryID, recipe)
  }
  return geometryCache.get(inventoryID)
}

export const getFlatTileArtworkLabels = (
  inventoryID: string,
  rotation = 0,
) => artworkLabelsForPiece(inventoryID, rotation)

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
    '“Full” means the converter reproduces the simple grass, rock, or sand',
    'footprint fill and border only. It does not claim whole-SVG or export parity.',
    'Partial entries have a footprint recipe but omit the feature(s) listed below;',
    'none entries have no supported flat footprint recipe and must use the later',
    '3D-model fallback.',
    'The listed ruin, hive, ladder, battlement, and castle artwork is drawn',
    'with authored filled geometry in the flat preview. This is not whole-SVG',
    'or export parity.',
    '',
    'The catalogue, SVG dispatch branches, origin-hex policy, `undrawnExportPieces`,',
    'auxiliary paths, and per-level filtering are separate sources. SVG fall-through',
    'branches have not been exhaustively characterized. The empty',
    '`undrawnExportPieces` set is not evidence of full coverage.',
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

import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import {
  BufferGeometry,
  Shape,
  ShapeGeometry,
  ShapePath,
  ShapeUtils,
  Vector2,
} from 'three'
import { piecesSoFar } from '../data/pieces'
import { getBoardPieceOriginHexes } from '../pdf-svg-shared/boardPieceOriginHexes'
import {
  get1HexOutlineSvgPolygonPoints,
  get2HexOutlineSvgPolygonPoints,
  get2HexSvgPolygonPointsAt00,
  get3HexOutlineSvgPolygonPoints,
  get3HexSvgPolygonPointsAt00,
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
  getMarvel6HexOutlineSvgPolygonPoints,
  getMarvel6HexSvgPolygonPointsAt00,
} from '../pdf-svg-shared/hexPolygonPoints'
import { svgHiveBlobD } from '../svg-map/svg-hive'
import {
  type BoardHexes,
  type CubeCoordinate,
  HexTerrain,
  Pieces,
} from '../types'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import {
  HEXGRID_HEX_RADIUS,
  SVG_HEX_RADIUS,
  SVG_BORDER_WIDTH,
} from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  svgColors,
  virtualscapeTileColors,
} from '../world/maphex/hexColors'

/**
 * SVGLoader curves are sampled at 24 points per curve. This is roughly an
 * 0.009-world-unit chord error for a radius-1 circular arc; the authored hive
 * artwork is scaled from SVG_HEX_RADIUS to HEXGRID_HEX_RADIUS.
 */
export const SVG_CURVE_SEGMENTS = 24
const BORDER_WIDTH = (SVG_BORDER_WIDTH / SVG_HEX_RADIUS) * HEXGRID_HEX_RADIUS
const FLAT_TERRAINS = new Set([
  HexTerrain.grass,
  HexTerrain.rock,
  HexTerrain.sand,
])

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

const samePoint = (
  a: { x: number; y: number },
  b: { x: number; y: number },
) => Math.abs(a.x - b.x) < 1e-8 && Math.abs(a.y - b.y) < 1e-8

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
      (point, index, list) =>
        index === 0 || !samePoint(point, list[index - 1]),
    )
    if (interior.length >= 3) shape.holes.push(pathFromSvgPoints(interior))
  }
  const geometry = new ShapeGeometry(shape, SVG_CURVE_SEGMENTS)
  // SVG coordinates are +y down; world coordinates are +z down-map. This
  // flip plus the rotation keeps the generated top-facing normal at +Y.
  geometry.rotateX(-Math.PI / 2)
  return geometry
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

/**
 * Turn an open SVG stroke into a flat ribbon. Input points are SVG pixels;
 * the output is centered at y=0 and keeps SVG +y mapped to world +z.
 */
export const createStrokeRibbonGeometry = (
  points: Array<{ x: number; y: number }>,
  strokeWidth: number,
  scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS,
) => {
  if (points.length < 2 || strokeWidth <= 0) return new BufferGeometry()
  const scaled = points.map(
    (point) =>
      new Vector2(point.x * scale, point.y * scale),
  )
  const halfWidth = (strokeWidth * scale) / 2
  const left: Vector2[] = []
  const right: Vector2[] = []
  for (let index = 0; index < scaled.length; index += 1) {
    const previous = scaled[Math.max(index - 1, 0)]
    const next = scaled[Math.min(index + 1, scaled.length - 1)]
    const dx = next.x - previous.x
    const dy = next.y - previous.y
    const length = Math.hypot(dx, dy) || 1
    const nx = -dy / length
    const ny = dx / length
    left.push(
      new Vector2(
        scaled[index].x + nx * halfWidth,
        scaled[index].y + ny * halfWidth,
      ),
    )
    right.push(
      new Vector2(
        scaled[index].x - nx * halfWidth,
        scaled[index].y - ny * halfWidth,
      ),
    )
  }
  const ribbon = [...left, ...right.reverse()]
  const shape = new Shape()
  shape.moveTo(ribbon[0].x, -ribbon[0].y)
  for (const point of ribbon.slice(1)) shape.lineTo(point.x, -point.y)
  shape.closePath()
  const geometry = new ShapeGeometry(shape, SVG_CURVE_SEGMENTS)
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

const createHiveDecorations = (fillColor: string): FlatTileDecoration[] => {
  // SVGLoader.parse uses the platform DOMParser. The converter stays usable
  // from Node-based catalogue/unit tests; the browser route does the real
  // SVG parse and tessellation.
  if (typeof DOMParser === 'undefined') return []
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><path d="${svgHiveBlobD}" /></svg>`
  const parsed = new SVGLoader().parse(svg)
  const scale = HEXGRID_HEX_RADIUS / SVG_HEX_RADIUS
  const shiftX = -2 * ((Math.sqrt(3) / 2) * SVG_HEX_RADIUS) * scale
  const shiftY = -SVG_HEX_RADIUS * scale
  return parsed.paths.flatMap((path) =>
    svgShapePathToFlatGeometries(path, {
      scale,
      shiftX,
      shiftZ: shiftY,
      fillColor,
      strokeWidth: SVG_BORDER_WIDTH / 2.4,
    }),
  )
}

export const svgShapePathToFlatGeometries = (
  path: ShapePath,
  {
    scale,
    shiftX = 0,
    shiftZ = 0,
    fillColor,
    strokeWidth,
  }: {
    scale: number
    shiftX?: number
    shiftZ?: number
    fillColor: string
    strokeWidth: number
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
  for (const subPath of path.subPaths) {
    const sampled = subPath.getPoints(SVG_CURVE_SEGMENTS)
    if (sampled.length > 1) {
      const ribbon = createStrokeRibbonGeometry(sampled, strokeWidth, scale)
      ribbon.translate(shiftX, 0, shiftZ)
      decorations.push({ geometry: ribbon, color: '#000000' })
    }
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
      missing: ['No flat footprint geometry for this catalogue size'],
    }
  }
  if (
    piece.isHexTerrainPiece &&
    FLAT_TERRAINS.has(piece.terrain as HexTerrain) &&
    !isDecoratedTerrain(piece.terrain)
  ) {
    return { coverage: 'full' as const, missing: [] }
  }
  const missing = piece.isHexTerrainPiece
    ? [
        'Terrain decorations, optional labels, and level-specific filtering',
      ]
    : [
        'Piece symbols/auxiliary SVG, fall-through branches, and export visibility',
      ]
  if (inventoryID === Pieces.hive) {
    missing.push('Hive labels and non-path decorative marks')
  }
  return { coverage: 'partial' as const, missing }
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
  const source = outlineSources(
    piece.size,
    piece.terrain === HexTerrain.wallWalk,
    inventoryID === Pieces.marvel || inventoryID === Pieces.marvelBroken,
  )
  const fillGeometry = source
    ? geometryForPoints(source.fill.corners)
    : undefined
  const borderGeometry = source
    ? geometryForPoints(source.outline.corners, true)
    : undefined
  const { coverage, missing } = getCoverage(
    inventoryID,
    piece,
    !!fillGeometry && !!borderGeometry,
  )
  const fillColor = fillColorFor(inventoryID, piece.terrain)
  const decorations =
    inventoryID === Pieces.hive ? createHiveDecorations(fillColor) : []
  return {
    inventoryID,
    coverage,
    missing,
    fillColor,
    borderColor: borderColorFor(piece.size, piece.terrain),
    fillGeometry,
    borderGeometry,
    decorations,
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
  const resolvedOrigin = getBoardPieceOriginHexes(
    [decoded],
    boardHexes,
  )[0]?.hex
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
  return {
    recipe,
    transform,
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
    const a = new Vector2(positions.getX(indices[0]), positions.getZ(indices[0]))
    const b = new Vector2(positions.getX(indices[1]), positions.getZ(indices[1]))
    const c = new Vector2(positions.getX(indices[2]), positions.getZ(indices[2]))
    area += Math.abs(
      (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x),
    ) / 2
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
        `| \`${row.inventoryID}\` | ${row.title.replaceAll('|', '\\|')} | ${row.coverage} | ${row.missing.join('; ') || '—'} |`,
    ),
    '',
  ].join('\n')
}

// Exposed for tests that distinguish the area of a compound border ring from
// the solid footprint; ShapeUtils uses the same SVG point convention.
export const flatTileShapeLoopArea = (
  points: Array<{ x: number; y: number }>,
) =>
  Math.abs(
    signedArea(points.map((point) => new Vector2(point.x, point.y))),
  )


import { piecesSoFar } from '../../data/pieces'
import type { GraphicsTier } from '../../local-storage/settings'
import {
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  HexTerrain,
  Pieces,
} from '../../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../../utils/board-utils'
import { HEXGRID_HEX_RADIUS } from '../../utils/constants'
import { isFluidCapVisible } from '../../utils/fluidStacks'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../../utils/hex-utils'
import { genBoardHexID, getBoardHex3DCoords } from '../../utils/map-utils'
import type { GenericTerrainColorSettings } from '../maphex/genericTerrainColors'
import { hexTerrainColor, terrainCapColors } from '../maphex/hexColors'
import type { TerrainTextureManifest } from '../textures/terrainTextureManifest'

export const NON_INSTANCED_SUBTERRAIN_PIECES = new Set<string>([
  Pieces.glacier1,
  Pieces.outcrop1,
  Pieces.lavaRockOutcrop1,
  Pieces.toxicOutcrop1,
  Pieces.glacier3,
  Pieces.lavaRockOutcrop3,
  Pieces.outcrop3,
  Pieces.toxicOutcrop3,
  Pieces.glacier4,
  Pieces.glacier6,
  Pieces.hive,
])

export const LAND_HEX_SIDE_DIRECTIONS = [0, 1, 2, 3, 4, 5] as const

function isLandHexInstanceRenderable(
  hex: BoardHex,
  piece: BoardPiece | undefined,
  viewingLevel: number,
) {
  if (
    hex.altitude > viewingLevel ||
    hex.isVerticalClearanceHex ||
    !hex.boardPieceUID ||
    !piece ||
    NON_INSTANCED_SUBTERRAIN_PIECES.has(piece.inventoryID)
  ) {
    return false
  }
  const terrain = piecesSoFar[piece.inventoryID]?.terrain
  return Boolean(
    terrain && (isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)),
  )
}

export function packLandHexPbrTextureLayers(
  capNormalLayer: number,
  capOrmLayer: number,
  sideNormalLayer: number,
  sideOrmLayer: number,
  capNormalStrength = 1,
  capAoStrength = 1,
) {
  const layerCode =
    (((capNormalLayer + 1) * 7 + capOrmLayer + 1) * 3 + sideNormalLayer + 1) *
      4 +
    sideOrmLayer +
    1
  const normalStrength = quantizeLandCapPbrStrength(capNormalStrength)
  const aoStrength = quantizeLandCapPbrStrength(capAoStrength)
  return layerCode * 1024 + normalStrength * 32 + aoStrength
}

export function unpackLandHexPbrTextureLayers(code: number) {
  const layerCode = Math.floor(code / 1024)
  const strengthCode = code % 1024
  return {
    capNormalLayer: Math.floor(layerCode / 84) - 1,
    capOrmLayer: (Math.floor(layerCode / 12) % 7) - 1,
    sideNormalLayer: (Math.floor(layerCode / 4) % 3) - 1,
    sideOrmLayer: (layerCode % 4) - 1,
    capNormalStrength:
      Math.floor(strengthCode / 32) / LAND_CAP_PBR_STRENGTH_STEPS,
    capAoStrength: (strengthCode % 32) / LAND_CAP_PBR_STRENGTH_STEPS,
  }
}

export type LandHexInstanceDatum = {
  hex: BoardHex
  uid: string
  terrain: string
  isFluid: boolean
  x: number
  y: number
  z: number
  levels: number
  capLayer: number
  sideLayer: number
  capNormalLayer: number
  capOrmLayer: number
  capNormalStrength: number
  capAoStrength: number
  sideNormalLayer: number
  sideOrmLayer: number
  rotationSteps: number
  sideMask: number
  pieceEdgeMask: number | undefined
  fluidCapJoinMask: number
  capVisible: boolean
  capColor: string
  sideColor: string
}

export type LandHexHoverTarget = {
  uid: string
  hexID: string
  isCap: boolean
} | null

export type LandHexInstanceIndex = {
  indicesByUID: Map<string, number[]>
  indexByHexID: Map<string, number>
}

type LandHexInstanceKey = {
  uid: string
  hex: Pick<BoardHex, 'id'>
}

export type LandHexHoverTransition = {
  sideUpdates: { index: number; isHighlighted: boolean }[]
  capUpdates: { index: number; isHighlighted: boolean }[]
}

const LAND_CAP_HOVER_HIGHLIGHT = 1
const LAND_CAP_SELECTED_HIGHLIGHT = 2
const LAND_SIDE_HOVER_HIGHLIGHT = 4
const LAND_SIDE_SELECTED_HIGHLIGHT = 8
export const LAND_CAP_PBR_STRENGTH_STEPS = 31
export const LAND_HEX_FLUID_VISIBILITY_FLAG = 1 << 13
export const LAND_HEX_PIECE_EDGE_SHIFT = 1 << 14
export const LAND_HEX_PIECE_SEAMS_FLAG = 1 << 20
export const LAND_PIECE_SEAM_WIDTH = HEXGRID_HEX_RADIUS * 0.055

export const DEFAULT_LAND_SELECTION_TINT = 0.45
export const DEFAULT_LAND_SELECTION_EDGE = 0.35
export const LAND_SELECTION_EDGE_BAND_RATIO = 0.12

export type LandSelectionStyleOptions = {
  tint: number
  edge: number
}

function parseLandSelectionDial(value: string | null, fallback: number) {
  if (value === null || value.trim() === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.min(1, parsed)) : fallback
}

/**
 * Development startup dials for selected land highlights. Production builds
 * always use the defaults, regardless of URL parameters.
 */
export function getLandSelectionStyleOptions(
  search?: string,
): LandSelectionStyleOptions {
  if (!import.meta.env.DEV) {
    return {
      tint: DEFAULT_LAND_SELECTION_TINT,
      edge: DEFAULT_LAND_SELECTION_EDGE,
    }
  }

  const query =
    search ?? (typeof window === 'undefined' ? '' : window.location.search)
  const params = new URLSearchParams(query)
  return {
    tint: parseLandSelectionDial(
      params.get('selTint'),
      DEFAULT_LAND_SELECTION_TINT,
    ),
    edge: parseLandSelectionDial(
      params.get('selEdge'),
      DEFAULT_LAND_SELECTION_EDGE,
    ),
  }
}

// Tune these values and reload the map to preview cap relief.
export const SOLID_CAP_NORMAL_STRENGTH = 0.35
export const SOLID_CAP_AO_STRENGTH = 0.4
export const SOLID_CAP_NORMAL_STRENGTH_BY_LAYER: Readonly<
  Record<number, number>
> = {
  0: SOLID_CAP_NORMAL_STRENGTH,
  1: SOLID_CAP_NORMAL_STRENGTH,
}
export const SOLID_CAP_AO_STRENGTH_BY_LAYER: Readonly<Record<number, number>> =
  {
    0: SOLID_CAP_AO_STRENGTH,
    1: SOLID_CAP_AO_STRENGTH,
    2: SOLID_CAP_AO_STRENGTH,
  }

export const FLUID_CAP_BORDER_INSET = 0.22
export const FLUID_CAP_BORDER_BLEND_WIDTH = 0.04
export const ICE_FLUID_OPACITY = 0.98
export const LAND_HEX_FLUID_MATERIAL_CLASSES = ['opaque', 'ice'] as const
export type LandHexFluidMaterialClass =
  (typeof LAND_HEX_FLUID_MATERIAL_CLASSES)[number]

export const FLUID_CAP_FILL_UV_WINDOW = {
  uMin: 0.11,
  uMax: 0.89,
  vMin: 0.305,
  vMax: 0.695,
} as const

export function getLandHexFluidMaterialClass(
  terrain: string,
): LandHexFluidMaterialClass {
  if (terrain === HexTerrain.ice) return 'ice'
  return 'opaque'
}

export function getLandHexFluidMaterialSettings(
  materialClass: LandHexFluidMaterialClass,
) {
  return materialClass === 'ice'
    ? { opacity: ICE_FLUID_OPACITY, transparent: true }
    : { opacity: 1, transparent: false }
}

export const LAND_HEX_TEXTURE_TERRAIN_NAMES: Partial<
  Record<HexTerrain, string>
> = {
  [HexTerrain.ancientTerrain]: 'Ancient',
  [HexTerrain.asphalt]: 'Asphalt',
  [HexTerrain.concrete]: 'Concrete',
  [HexTerrain.dungeon]: 'Dungeon',
  [HexTerrain.grass]: 'Grass',
  [HexTerrain.ice]: 'Ice',
  [HexTerrain.lava]: 'Lava',
  [HexTerrain.lavaField]: 'LavaField',
  [HexTerrain.rock]: 'Rock',
  [HexTerrain.road]: 'Road',
  [HexTerrain.sand]: 'Sand',
  [HexTerrain.shadow]: 'Shadow',
  [HexTerrain.snow]: 'Snow',
  [HexTerrain.swamp]: 'Swamp',
  [HexTerrain.swampWater]: 'SwampWater',
  [HexTerrain.toxic]: 'ToxicLand',
  [HexTerrain.toxicWater]: 'ToxicWater',
  [HexTerrain.wallWalk]: 'WallWalk',
  [HexTerrain.water]: 'Water',
  [HexTerrain.wellspringWater]: 'WellspringWater',
  [HexTerrain.wood]: 'Wood',
}

export const LAND_HEX_UNTEXTURED_TERRAINS = [
  HexTerrain.generic,
  HexTerrain.genericFluid,
] as const

export function getLandHexManifestTerrainName(terrain: string) {
  return LAND_HEX_TEXTURE_TERRAIN_NAMES[terrain as HexTerrain] ?? null
}

/**
 * Terrains whose cap image has one real-world orientation (Wood planking).
 * Their cap turns with the piece: the planks run along the piece's long axis,
 * which repeats every 3 rotations (0/3, 1/4, 2/5 share an orientation). A
 * positive step turns the image clockwise as seen from above.
 */
const PIECE_ROTATION_CAP_TERRAINS = new Set<string>([HexTerrain.wood])

export function getLandHexPieceRotationCapStep(pieceRotation: number) {
  const rotation = Number.isFinite(pieceRotation)
    ? Math.trunc(pieceRotation)
    : 0
  return ((rotation % 3) + 3) % 3
}

export function getLandHexTextureLayers(
  terrain: string,
  hexID: string,
  manifest: TerrainTextureManifest | undefined,
  tier: GraphicsTier,
  pieceRotation = 0,
) {
  const manifestTerrainName = getLandHexManifestTerrainName(terrain)
  const layers = manifestTerrainName
    ? manifest?.terrains[manifestTerrainName]
    : undefined
  const enabled = tier !== 'low' && Boolean(manifest && layers)
  const capPbrStrengths =
    tier === 'high'
      ? getLandHexCapPbrStrengths(
          terrain,
          layers?.capNormalLayer ?? -1,
          layers?.capOrmLayer ?? -1,
        )
      : { normal: 1, ao: 1 }
  const allowRandomRotation = layers?.allowRandomRotation ?? false
  return {
    capLayer: enabled
      ? tier === 'high'
        ? (layers?.capDiffusePbrLayer ?? -1)
        : (layers?.capDiffuseLayer ?? -1)
      : -1,
    sideLayer: enabled ? (layers?.sideDiffuseLayer ?? -1) : -1,
    capNormalLayer:
      enabled && tier === 'high' ? (layers?.capNormalLayer ?? -1) : -1,
    capOrmLayer: enabled && tier === 'high' ? (layers?.capOrmLayer ?? -1) : -1,
    capNormalStrength: capPbrStrengths.normal,
    capAoStrength: capPbrStrengths.ao,
    sideNormalLayer:
      enabled && tier === 'high' ? (layers?.sideNormalLayer ?? -1) : -1,
    sideOrmLayer:
      enabled && tier === 'high' ? (layers?.sideOrmLayer ?? -1) : -1,
    rotationSteps: !enabled
      ? 0
      : PIECE_ROTATION_CAP_TERRAINS.has(terrain)
        ? getLandHexPieceRotationCapStep(pieceRotation)
        : allowRandomRotation
          ? getStableRotationStep(hexID)
          : 0,
  }
}

export function getLandHexCapPbrStrengths(
  terrain: string,
  capNormalLayer = -1,
  capOrmLayer = -1,
) {
  if (!isSolidTerrainHex(terrain)) return { normal: 1, ao: 1 }
  return {
    normal:
      SOLID_CAP_NORMAL_STRENGTH_BY_LAYER[capNormalLayer] ??
      SOLID_CAP_NORMAL_STRENGTH,
    ao: SOLID_CAP_AO_STRENGTH_BY_LAYER[capOrmLayer] ?? SOLID_CAP_AO_STRENGTH,
  }
}

export function quantizeLandCapPbrStrength(strength: number) {
  return Math.round(
    Math.min(1, Math.max(0, Number.isFinite(strength) ? strength : 0)) *
      LAND_CAP_PBR_STRENGTH_STEPS,
  )
}

export function getLandHexWorldFillUV(x: number, z: number) {
  return {
    u: x / (Math.sqrt(3) * HEXGRID_HEX_RADIUS) + 0.5,
    v: z / (2 * HEXGRID_HEX_RADIUS) + 0.5,
  }
}

function mirrorIntoWindow(value: number, min: number, max: number) {
  const width = max - min
  const period = 2 * width
  const offset = (((value - min) % period) + period) % period
  return min + (offset <= width ? offset : period - offset)
}

export function getLandHexMirroredFillUV(uv: { u: number; v: number }) {
  return {
    u: mirrorIntoWindow(
      uv.u,
      FLUID_CAP_FILL_UV_WINDOW.uMin,
      FLUID_CAP_FILL_UV_WINDOW.uMax,
    ),
    v: mirrorIntoWindow(
      uv.v,
      FLUID_CAP_FILL_UV_WINDOW.vMin,
      FLUID_CAP_FILL_UV_WINDOW.vMax,
    ),
  }
}
export function packLandHexVisibility(
  sideMask: number,
  capVisible: boolean,
  fluidCapJoinMask = 0,
  isFluid = false,
  pieceEdgeMask?: number,
) {
  return (
    (sideMask & 0b111111) +
    (capVisible ? 64 : 0) +
    ((fluidCapJoinMask & 0b111111) << 7) +
    (isFluid ? LAND_HEX_FLUID_VISIBILITY_FLAG : 0) +
    (pieceEdgeMask === undefined
      ? 0
      : LAND_HEX_PIECE_SEAMS_FLAG +
        (pieceEdgeMask & 63) * LAND_HEX_PIECE_EDGE_SHIFT)
  )
}

export function unpackLandHexVisibility(value: number) {
  return {
    sideMask: value % 64,
    capVisible: Math.floor(value / 64) % 2 === 1,
    fluidCapJoinMask: Math.floor(value / 128) % 64,
    isFluid: Math.floor(value / LAND_HEX_FLUID_VISIBILITY_FLAG) % 2 === 1,
  }
}

export function isUnrotatedSolidCapRimEnabled(
  search?: string,
  isDevelopment = import.meta.env.DEV,
) {
  if (!isDevelopment) return false
  const query =
    search ?? (typeof window === 'undefined' ? '' : window.location.search)
  return new URLSearchParams(query).get('capRim') === 'unrotated'
}

export function getStableRotationStep(id: string) {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619)
  }
  return (hash >>> 0) % 6
}

/**
 * UV bounds follow the pointy-top cap vertices in LandHexInstanced.tsx:
 * x spans ±sqrt(3)R/2 and z spans ±R. Keep the shader formula in sync.
 */
export function getLandHexCapUV(
  x: number,
  z: number,
  rotationSteps = 0,
  radius = HEXGRID_HEX_RADIUS,
) {
  const angle = (((rotationSteps % 6) + 6) % 6) * (Math.PI / 3)
  const rotatedX = x * Math.cos(angle) + z * Math.sin(angle)
  const rotatedZ = -x * Math.sin(angle) + z * Math.cos(angle)
  return {
    u: rotatedX / (Math.sqrt(3) * radius) + 0.5,
    v: rotatedZ / (2 * radius) + 0.5,
  }
}

/**
 * Terrain texture layers are uploaded with their rows reversed (see
 * `flipTextureLayerRows`), so v = 1 is the image's top row. v therefore
 * increases upward, and the top of a face (y = height) samples the top row.
 */
export function getLandHexSideUV(u: number, y: number, height: number) {
  return [u, y / height] as const
}

export function buildLandHexInstanceIndex(
  items: LandHexInstanceKey[],
): LandHexInstanceIndex {
  const indicesByUID = new Map<string, number[]>()
  const indexByHexID = new Map<string, number>()

  items.forEach((item, index) => {
    const indices = indicesByUID.get(item.uid)
    if (indices) {
      indices.push(index)
    } else {
      indicesByUID.set(item.uid, [index])
    }
    indexByHexID.set(item.hex.id, index)
  })

  return { indicesByUID, indexByHexID }
}

export function getLandHexHoverTransition(
  previous: LandHexHoverTarget,
  next: LandHexHoverTarget,
  index: LandHexInstanceIndex,
): LandHexHoverTransition {
  const sideUpdates: LandHexHoverTransition['sideUpdates'] = []
  const capUpdates: LandHexHoverTransition['capUpdates'] = []

  if (previous?.uid !== next?.uid) {
    for (const instanceIndex of index.indicesByUID.get(previous?.uid ?? '') ??
      []) {
      sideUpdates.push({ index: instanceIndex, isHighlighted: false })
    }
    for (const instanceIndex of index.indicesByUID.get(next?.uid ?? '') ?? []) {
      sideUpdates.push({ index: instanceIndex, isHighlighted: true })
    }
  }

  const previousCapHexID = previous?.isCap ? previous.hexID : undefined
  const nextCapHexID = next?.isCap ? next.hexID : undefined
  if (previousCapHexID !== nextCapHexID) {
    const previousIndex = previousCapHexID
      ? index.indexByHexID.get(previousCapHexID)
      : undefined
    const nextIndex = nextCapHexID
      ? index.indexByHexID.get(nextCapHexID)
      : undefined
    if (previousIndex !== undefined) {
      capUpdates.push({ index: previousIndex, isHighlighted: false })
    }
    if (nextIndex !== undefined) {
      capUpdates.push({ index: nextIndex, isHighlighted: true })
    }
  }

  return { sideUpdates, capUpdates }
}

export function getLandHexHighlightValue(
  item: LandHexInstanceKey & Pick<LandHexInstanceDatum, 'capVisible'>,
  hovered: LandHexHoverTarget,
  selectedIDs: ReadonlySet<string>,
  surface: 'cap' | 'side' | 'both' = 'both',
) {
  const isSelected = selectedIDs.has(item.uid)
  const capHover =
    hovered?.isCap && hovered.hexID === item.hex.id
      ? LAND_CAP_HOVER_HIGHLIGHT
      : 0
  const capSelection =
    surface !== 'side' && item.capVisible && isSelected
      ? LAND_CAP_SELECTED_HIGHLIGHT
      : 0
  const sideHover = hovered?.uid === item.uid ? LAND_SIDE_HOVER_HIGHLIGHT : 0
  const sideSelection = isSelected ? LAND_SIDE_SELECTED_HIGHLIGHT : 0
  if (surface === 'cap') return capHover + capSelection
  if (surface === 'side') return sideHover + sideSelection
  return capHover + capSelection + sideHover + sideSelection
}

export function getLandHexColors(
  terrain: string,
  genericColors: GenericTerrainColorSettings,
) {
  const isFluid = isFluidTerrainHex(terrain)
  const isDirtSubterrain =
    terrain === HexTerrain.grass ||
    terrain === HexTerrain.sand ||
    terrain === HexTerrain.rock
  const genericCapColor =
    terrain === HexTerrain.generic
      ? genericColors.genericSolidCapColor
      : terrain === HexTerrain.genericFluid
        ? genericColors.genericFluidCapColor
        : undefined
  const genericSideColor =
    terrain === HexTerrain.generic
      ? genericColors.genericSolidSideColor
      : terrain === HexTerrain.genericFluid
        ? genericColors.genericFluidSideColor
        : undefined

  const terrainColors = hexTerrainColor as Record<string, string>
  return {
    cap: genericCapColor ?? terrainCapColors[terrain] ?? terrainColors[terrain],
    side:
      genericSideColor ??
      (isDirtSubterrain
        ? hexTerrainColor[HexTerrain.dirt]
        : terrainColors[terrain]),
    isFluid,
  }
}

export function getLandHexDisplayColors(
  datum: Pick<LandHexInstanceDatum, 'capColor' | 'sideColor'>,
  capHighlighted: boolean,
  sideHighlighted = capHighlighted,
) {
  return {
    cap: capHighlighted ? 'yellow' : datum.capColor,
    side: sideHighlighted ? 'yellow' : datum.sideColor,
  }
}

export function getLandHexSideVisibilityMask(
  hex: BoardHex,
  boardHexes: BoardHexes,
  renderedLandHexIDs: ReadonlySet<string>,
) {
  const isFluid = isFluidTerrainHex(hex.terrain)
  let visibleMask = 0

  for (const direction of LAND_HEX_SIDE_DIRECTIONS) {
    const neighborCoords = hexUtilsAdd(
      { q: hex.q, r: hex.r, s: hex.s },
      HEX_DIRECTIONS[direction],
    )
    const neighbor =
      boardHexes[genBoardHexID({ ...neighborCoords, altitude: hex.altitude })]
    const coveredByLand =
      neighbor &&
      renderedLandHexIDs.has(neighbor.id) &&
      (isSolidTerrainHex(neighbor.terrain) ||
        (isFluid && isFluidTerrainHex(neighbor.terrain)))

    if (!coveredByLand) visibleMask |= 1 << direction
  }

  return visibleMask
}

export function getLandPieceEdgeMask(hex: BoardHex, boardHexes: BoardHexes) {
  let mask = 0
  for (const direction of LAND_HEX_SIDE_DIRECTIONS) {
    const coords = hexUtilsAdd(hex, HEX_DIRECTIONS[direction])
    const neighbor =
      boardHexes[genBoardHexID({ ...coords, altitude: hex.altitude })]
    if (!hex.boardPieceUID || neighbor?.boardPieceUID !== hex.boardPieceUID) {
      mask |= 1 << direction
    }
  }
  return mask
}

export function getLandHexFluidCapJoinMask(
  hex: BoardHex,
  boardHexes: BoardHexes,
) {
  if (!isFluidTerrainHex(hex.terrain) || !hex.boardPieceUID) return 0
  let joinedMask = 0
  for (const direction of LAND_HEX_SIDE_DIRECTIONS) {
    const neighborCoords = hexUtilsAdd(
      { q: hex.q, r: hex.r, s: hex.s },
      HEX_DIRECTIONS[direction],
    )
    const neighbor =
      boardHexes[genBoardHexID({ ...neighborCoords, altitude: hex.altitude })]
    if (
      neighbor?.boardPieceUID === hex.boardPieceUID &&
      isFluidTerrainHex(neighbor.terrain)
    ) {
      joinedMask |= 1 << direction
    }
  }
  return joinedMask
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function getLandHexFluidCapFillBlend(
  point: { x: number; z: number },
  joinMask: number,
) {
  const apothem = (Math.sqrt(3) * HEXGRID_HEX_RADIUS) / 2
  const inset = FLUID_CAP_BORDER_INSET * apothem
  const blendWidth = FLUID_CAP_BORDER_BLEND_WIDTH * apothem
  const miterEpsilon = HEXGRID_HEX_RADIUS * 1e-5
  const edgeDistances = Array.from({ length: 6 }, (_, edge) => {
    const angle = (edge * Math.PI) / 3
    return apothem - point.x * Math.cos(angle) - point.z * Math.sin(angle)
  })
  let fillBlend = 0

  for (let edge = 0; edge < 6; edge += 1) {
    if ((joinMask & (1 << edge)) === 0) continue
    const edgeDistance = edgeDistances[edge]
    const adjacentEdges = [(edge + 5) % 6, (edge + 1) % 6]
    const ownsMiteredRegion = adjacentEdges.every(
      (adjacentEdge) =>
        (joinMask & (1 << adjacentEdge)) !== 0 ||
        edgeDistance <= edgeDistances[adjacentEdge] + miterEpsilon,
    )
    if (!ownsMiteredRegion) continue
    fillBlend = Math.max(
      fillBlend,
      1 - smoothstep(inset - blendWidth, inset, edgeDistance),
    )
  }

  return fillBlend
}

export function getLandHexCapRotationBlend(point: { x: number; z: number }) {
  const apothem = (Math.sqrt(3) * HEXGRID_HEX_RADIUS) / 2
  const inset = FLUID_CAP_BORDER_INSET * apothem
  const blendWidth = FLUID_CAP_BORDER_BLEND_WIDTH * apothem
  const minEdgeDistance = Math.min(
    ...Array.from({ length: 6 }, (_, edge) => {
      const angle = (edge * Math.PI) / 3
      return apothem - point.x * Math.cos(angle) - point.z * Math.sin(angle)
    }),
  )
  return smoothstep(inset - blendWidth, inset, minEdgeDistance)
}

export function getLandHexInstanceIDs(
  boardHexes: BoardHexes,
  boardPieces: BoardPiece[],
  viewingLevel: number,
  hiddenPieceUIDs: ReadonlySet<string> = new Set(),
): string[] {
  const piecesByUID = new Map(boardPieces.map((piece) => [piece.uid, piece]))

  return Object.values(boardHexes).flatMap((hex) => {
    return isLandHexInstanceRenderable(
      hex,
      piecesByUID.get(hex.boardPieceUID ?? ''),
      viewingLevel,
    ) && !hiddenPieceUIDs.has(hex.boardPieceUID ?? '')
      ? [hex.id]
      : []
  })
}

export function buildLandHexInstanceData(
  boardHexes: BoardHexes,
  boardPieces: BoardPiece[],
  viewingLevel: number,
  genericColors: GenericTerrainColorSettings,
  manifest?: TerrainTextureManifest,
  tier: GraphicsTier = 'low',
  hiddenPieceUIDs: ReadonlySet<string> = new Set(),
  showPieceOutlines = true,
): LandHexInstanceDatum[] {
  const piecesByUID = new Map(boardPieces.map((piece) => [piece.uid, piece]))
  const renderableHexes = Object.values(boardHexes).filter(
    (hex) =>
      isLandHexInstanceRenderable(
        hex,
        piecesByUID.get(hex.boardPieceUID ?? ''),
        viewingLevel,
      ) && !hiddenPieceUIDs.has(hex.boardPieceUID ?? ''),
  )
  const renderedLandHexIDs = new Set(renderableHexes.map((hex) => hex.id))

  return renderableHexes
    .flatMap((hex) => {
      const piece = piecesByUID.get(hex.boardPieceUID ?? '')
      if (!piece) return []
      const definition = piecesSoFar[piece.inventoryID]
      if (!definition) return []

      const colors = getLandHexColors(hex.terrain, genericColors)
      const { x, z, yBaseCap } = getBoardHex3DCoords(hex)
      const textureLayers = getLandHexTextureLayers(
        hex.terrain,
        hex.id,
        manifest,
        tier,
        piece.rotation,
      )

      return [
        {
          hex,
          uid: piece.uid,
          terrain: hex.terrain,
          isFluid: colors.isFluid,
          x,
          y: yBaseCap,
          z,
          levels: hex.altitude,
          ...textureLayers,
          sideMask: getLandHexSideVisibilityMask(
            hex,
            boardHexes,
            renderedLandHexIDs,
          ),
          pieceEdgeMask:
            showPieceOutlines && tier !== 'low' && !colors.isFluid
              ? getLandPieceEdgeMask(hex, boardHexes)
              : undefined,
          fluidCapJoinMask: getLandHexFluidCapJoinMask(hex, boardHexes),
          capVisible: !colors.isFluid || isFluidCapVisible(hex, boardHexes),
          capColor: colors.cap,
          sideColor: colors.side,
        },
      ]
    })
    .sort(
      (a, b) =>
        a.hex.altitude - b.hex.altitude ||
        a.hex.q - b.hex.q ||
        a.hex.r - b.hex.r,
    )
}

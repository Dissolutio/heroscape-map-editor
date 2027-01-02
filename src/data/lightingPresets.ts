import type { BoardHexes, BoardPieces } from '../types'
import { piecesSoFar } from './pieces'
import { getContentWorldBounds, type ContentBounds } from './contentBounds'
import {
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { cubeToPixel } from '../utils/hex-utils'

export const LIGHTING_PRESETS = {
  midday: {
    keyDirection: [0.4, 1, 0.3],
    keyColor: '#fff4df',
    keyIntensity: 3,
    skyColor: '#dcecff',
    groundColor: '#4a3b2b',
    fillIntensity: 0.8,
  },
  morningEast: {
    keyDirection: [1, 0.65, 0],
    keyColor: '#ffd2a1',
    keyIntensity: 2.4,
    skyColor: '#dce8ff',
    groundColor: '#514436',
    fillIntensity: 0.9,
  },
  eveningWest: {
    keyDirection: [-1, 0.55, 0],
    keyColor: '#ffb078',
    keyIntensity: 2.4,
    skyColor: '#d7e3f5',
    groundColor: '#493b34',
    fillIntensity: 0.8,
  },
  overcast: {
    keyDirection: [-0.2, 1, 0.2],
    keyColor: '#e6efff',
    keyIntensity: 1.2,
    skyColor: '#eaf1f8',
    groundColor: '#77736c',
    fillIntensity: 1.2,
  },
  studio: {
    keyDirection: [-0.6, 1, 0.4],
    keyColor: '#fff8ed',
    keyIntensity: 2,
    skyColor: '#dce8ff',
    groundColor: '#383b43',
    fillIntensity: 0.7,
  },
} as const

export type LightingPresetId = keyof typeof LIGHTING_PRESETS
export type LightingPresetSelection = LightingPresetId | 'custom'

export const LIGHTING_PRESET_OPTIONS: ReadonlyArray<{
  value: LightingPresetSelection
  label: string
  disabled?: boolean
}> = [
  { value: 'midday', label: 'Midday' },
  { value: 'morningEast', label: 'Morning (east)' },
  { value: 'eveningWest', label: 'Evening (west)' },
  { value: 'overcast', label: 'Overcast' },
  { value: 'studio', label: 'Studio' },
  { value: 'custom', label: 'Custom', disabled: true },
]

export const MIDDAY_LIGHTING = LIGHTING_PRESETS.midday

export const DESKTOP_SHADOW_MAP_SIZE = 2048
export const MOBILE_SHADOW_MAP_SIZE = 1024

export function getShadowMapSize(
  isSmallScreen: boolean,
  deviceMemory?: number,
  hardwareConcurrency?: number,
) {
  return isSmallScreen ||
    (deviceMemory !== undefined && deviceMemory <= 4) ||
    (hardwareConcurrency !== undefined && hardwareConcurrency <= 4)
    ? MOBILE_SHADOW_MAP_SIZE
    : DESKTOP_SHADOW_MAP_SIZE
}

type Vector3Tuple = [number, number, number]

export type ShadowCameraBounds = {
  left: number
  right: number
  top: number
  bottom: number
  near: number
  far: number
  center: Vector3Tuple
  lightPosition: Vector3Tuple
  towardLight: Vector3Tuple
  cameraRight: Vector3Tuple
  cameraUp: Vector3Tuple
}

const dot = (a: Vector3Tuple, b: Vector3Tuple) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const normalize = (vector: Vector3Tuple): Vector3Tuple => {
  const length = Math.hypot(...vector)
  return length === 0
    ? [0, 1, 0]
    : [vector[0] / length, vector[1] / length, vector[2] / length]
}

const cross = (a: Vector3Tuple, b: Vector3Tuple): Vector3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export function getShadowCameraBounds(
  boardHexes: BoardHexes,
  boardPieces: BoardPieces = [],
  direction: readonly [number, number, number] = MIDDAY_LIGHTING.keyDirection,
  margin = 2,
): ShadowCameraBounds {
  const hexes = Object.values(boardHexes)
  const points: Vector3Tuple[] = []
  for (const hex of hexes) {
    const { x, y: z } = cubeToPixel(hex)
    const top = (hex.altitude + (hex.obstacleHeight ?? 0)) * HEXGRID_HEX_HEIGHT
    const minY = Math.min(0, top)
    const maxY = Math.max(0, top)

    for (const y of [minY, maxY]) {
      for (const xOffset of [-HEXGRID_HEX_APOTHEM, HEXGRID_HEX_APOTHEM]) {
        for (const zOffset of [-HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS]) {
          points.push([x + xOffset, y, z + zOffset])
        }
      }
    }
  }

  for (const piece of boardPieces) {
    const { x, y: z } = cubeToPixel(piece.pieceCoords)
    const height = piecesSoFar[piece.inventoryID]?.height ?? 0
    const top = (piece.altitude + 1 + height) * HEXGRID_HEX_HEIGHT
    for (const xOffset of [-HEXGRID_HEX_APOTHEM, HEXGRID_HEX_APOTHEM]) {
      for (const zOffset of [-HEXGRID_HEX_RADIUS, HEXGRID_HEX_RADIUS]) {
        points.push([x + xOffset, top, z + zOffset])
      }
    }
  }

  if (points.length === 0) points.push([0, 0, 0])
  return getShadowCameraBoundsFromPoints(points, direction, margin)
}

export function getShadowCameraBoundsFromContent(
  contentBounds: ContentBounds,
  direction: readonly [number, number, number] = MIDDAY_LIGHTING.keyDirection,
  margin = 2,
): ShadowCameraBounds {
  const { min, max } = getContentWorldBounds(contentBounds)
  const points = [min.x, max.x].flatMap((x) =>
    [min.y, max.y].flatMap((y) =>
      [min.z, max.z].map((z): Vector3Tuple => [x, y, z]),
    ),
  )
  // Shadows of tall pieces land on the table beyond the content, so reach
  // those spots too.
  const [dx, dy, dz] = direction
  const landings =
    dy > 0
      ? points.map(([x, y, z]): Vector3Tuple => {
          const reach = Math.max(0, y) / dy
          return [x - dx * reach, Math.min(0, y), z - dz * reach]
        })
      : []
  return getShadowCameraBoundsFromPoints(
    [...points, ...landings],
    direction,
    margin,
  )
}

function getShadowCameraBoundsFromPoints(
  points: Vector3Tuple[],
  direction: readonly [number, number, number],
  margin: number,
): ShadowCameraBounds {
  const towardLight = normalize([direction[0], direction[1], direction[2]])
  const upAxis: Vector3Tuple = [0, 1, 0]
  const rightCandidate = cross(upAxis, towardLight)
  const cameraRight: Vector3Tuple =
    Math.hypot(...rightCandidate) < 1e-8 ? [1, 0, 0] : normalize(rightCandidate)
  const cameraUp = normalize(cross(towardLight, cameraRight))
  const minWorld = [0, 1, 2].map((axis) =>
    Math.min(...points.map((point) => point[axis])),
  )
  const maxWorld = [0, 1, 2].map((axis) =>
    Math.max(...points.map((point) => point[axis])),
  )
  const center: Vector3Tuple = [
    (minWorld[0] + maxWorld[0]) / 2,
    (minWorld[1] + maxWorld[1]) / 2,
    (minWorld[2] + maxWorld[2]) / 2,
  ]
  const projections = points.map((point) => {
    const relative: Vector3Tuple = [
      point[0] - center[0],
      point[1] - center[1],
      point[2] - center[2],
    ]
    return {
      horizontal: dot(relative, cameraRight),
      vertical: dot(relative, cameraUp),
      depth: dot(relative, towardLight),
    }
  })
  const minHorizontal = Math.min(
    ...projections.map(({ horizontal }) => horizontal),
  )
  const maxHorizontal = Math.max(
    ...projections.map(({ horizontal }) => horizontal),
  )
  const minVertical = Math.min(...projections.map(({ vertical }) => vertical))
  const maxVertical = Math.max(...projections.map(({ vertical }) => vertical))
  const minDepth = Math.min(...projections.map(({ depth }) => depth))
  const maxDepth = Math.max(...projections.map(({ depth }) => depth))
  const lightDistance = maxDepth + margin + 1

  return {
    left: minHorizontal - margin,
    right: maxHorizontal + margin,
    bottom: minVertical - margin,
    top: maxVertical + margin,
    near: lightDistance - maxDepth - margin,
    far: lightDistance - minDepth + margin,
    center,
    lightPosition: [
      center[0] + towardLight[0] * lightDistance,
      center[1] + towardLight[1] * lightDistance,
      center[2] + towardLight[2] * lightDistance,
    ] as Vector3Tuple,
    towardLight,
    cameraRight,
    cameraUp,
  }
}

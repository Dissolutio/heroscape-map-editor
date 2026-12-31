import { mapTableHexes } from './fitMapToPieces'
import type { BoardHexes, BoardPieces, CubeCoordinate, HexMap } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { getSurfaceAltitudeByPieceUID } from '../utils/map-utils'

export const SYMMETRY_LAYOUTS = [
  'halfTurn',
  'leftRight',
  'topBottom',
  'bothMirrors',
  'thirdTurns',
  'sixthTurns',
] as const

export type SymmetryLayout = (typeof SYMMETRY_LAYOUTS)[number]
export type SymmetryCenter = Pick<CubeCoordinate, 'q' | 'r'>
export type SymmetryGuideTransform =
  | { kind: 'translate'; offset: SymmetryCenter }
  | {
      kind: 'rotate'
      pivot: SymmetryCenter
      direction: 1 | -1
    }
export type SymmetryGuideSettings = {
  mapId: string
  isOn: boolean
  layout: SymmetryLayout
  center: SymmetryCenter
}

type SymmetryGuideTransition = {
  forward: SymmetryGuideTransform
  reverse: SymmetryGuideTransform
}

const symmetryGuideTransitions = new WeakMap<
  BoardPieces,
  WeakMap<
    HexMap,
    WeakMap<BoardPieces, WeakMap<HexMap, SymmetryGuideTransition>>
  >
>()

function reverseSymmetryGuideTransform(
  transform: SymmetryGuideTransform,
): SymmetryGuideTransform {
  return transform.kind === 'translate'
    ? {
        kind: 'translate',
        offset: { q: -transform.offset.q, r: -transform.offset.r },
      }
    : {
        ...transform,
        direction: transform.direction === 1 ? -1 : 1,
      }
}

export function rememberSymmetryGuideTransition(
  fromPieces: BoardPieces,
  fromMap: HexMap,
  toPieces: BoardPieces,
  toMap: HexMap,
  transform: SymmetryGuideTransform,
) {
  if (fromPieces === toPieces && fromMap === toMap) return
  const fromMaps =
    symmetryGuideTransitions.get(fromPieces) ??
    new WeakMap<
      HexMap,
      WeakMap<BoardPieces, WeakMap<HexMap, SymmetryGuideTransition>>
    >()
  const toPiecesMap =
    fromMaps.get(fromMap) ??
    new WeakMap<BoardPieces, WeakMap<HexMap, SymmetryGuideTransition>>()
  const toMaps =
    toPiecesMap.get(toPieces) ?? new WeakMap<HexMap, SymmetryGuideTransition>()
  toMaps.set(toMap, {
    forward: transform,
    reverse: reverseSymmetryGuideTransform(transform),
  })
  toPiecesMap.set(toPieces, toMaps)
  fromMaps.set(fromMap, toPiecesMap)
  symmetryGuideTransitions.set(fromPieces, fromMaps)
}

export function getSymmetryGuideTransition(
  fromPieces: BoardPieces,
  fromMap: HexMap,
  toPieces: BoardPieces,
  toMap: HexMap,
): SymmetryGuideTransform | undefined {
  const direct = symmetryGuideTransitions
    .get(fromPieces)
    ?.get(fromMap)
    ?.get(toPieces)
    ?.get(toMap)
  if (direct) return direct.forward
  return symmetryGuideTransitions
    .get(toPieces)
    ?.get(toMap)
    ?.get(fromPieces)
    ?.get(fromMap)?.reverse
}

export function sanitizeSymmetryGuideSettings(
  value: unknown,
): SymmetryGuideSettings | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const record = value as Record<string, unknown>
  const center =
    typeof record.center === 'object' &&
    record.center !== null &&
    !Array.isArray(record.center)
      ? (record.center as Record<string, unknown>)
      : undefined
  if (
    typeof record.mapId !== 'string' ||
    typeof record.isOn !== 'boolean' ||
    !SYMMETRY_LAYOUTS.includes(record.layout as SymmetryLayout) ||
    typeof center?.q !== 'number' ||
    !Number.isFinite(center.q) ||
    typeof center.r !== 'number' ||
    !Number.isFinite(center.r)
  ) {
    return undefined
  }
  const layout = record.layout as SymmetryLayout
  return {
    mapId: record.mapId,
    isOn: record.isOn,
    layout,
    center: nearestAllowedSymmetryCenter({ q: center.q, r: center.r }, layout),
  }
}

type SymmetryOperation =
  | { kind: 'rotation'; steps: number }
  | { kind: 'leftRight' }
  | { kind: 'topBottom' }

const CENTER_EPSILON = 1e-6
const CENTER_OFFSETS = [
  [0, 0],
  [0.5, 0],
  [0, 0.5],
  [-0.5, 0.5],
  [-0.5, 0],
  [0, -0.5],
  [0.5, -0.5],
  [1 / 3, 1 / 3],
  [-1 / 3, 2 / 3],
  [-2 / 3, 1 / 3],
  [-1 / 3, -1 / 3],
  [1 / 3, -2 / 3],
  [2 / 3, -1 / 3],
] as const
const HEX_NEIGHBORS = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const

const operationsFor = (layout: SymmetryLayout): SymmetryOperation[] => {
  switch (layout) {
    case 'halfTurn':
      return [{ kind: 'rotation', steps: 3 }]
    case 'leftRight':
      return [{ kind: 'leftRight' }]
    case 'topBottom':
      return [{ kind: 'topBottom' }]
    case 'bothMirrors':
      return [
        { kind: 'leftRight' },
        { kind: 'topBottom' },
        { kind: 'rotation', steps: 3 },
      ]
    case 'thirdTurns':
      return [
        { kind: 'rotation', steps: 2 },
        { kind: 'rotation', steps: 4 },
      ]
    case 'sixthTurns':
      return [1, 2, 3, 4, 5].map((steps) => ({
        kind: 'rotation',
        steps,
      }))
  }
}

function transformRelative(
  q: number,
  r: number,
  operation: SymmetryOperation,
): [number, number] {
  if (operation.kind === 'leftRight') return [-q - r, r]
  if (operation.kind === 'topBottom') return [q + r, -r]
  let nextQ = q
  let nextR = r
  for (let step = 0; step < operation.steps; step++) {
    const rotated: [number, number] = [-nextR, nextQ + nextR]
    nextQ = rotated[0]
    nextR = rotated[1]
  }
  return [nextQ, nextR]
}

function roundHexCoordinate(value: number): number | undefined {
  const rounded = Math.round(value)
  return Math.abs(value - rounded) <= CENTER_EPSILON ? rounded : undefined
}

export function transformSymmetryHex(
  hex: SymmetryCenter,
  center: SymmetryCenter,
  layout: SymmetryLayout,
  operation?: SymmetryOperation,
): CubeCoordinate | undefined {
  const selectedOperation = operation ?? operationsFor(layout)[0]
  const [q, r] = transformRelative(
    hex.q - center.q,
    hex.r - center.r,
    selectedOperation,
  )
  const transformedQ = roundHexCoordinate(q + center.q)
  const transformedR = roundHexCoordinate(r + center.r)
  if (transformedQ === undefined || transformedR === undefined) {
    return undefined
  }
  return {
    q: transformedQ,
    r: transformedR,
    s: -transformedQ - transformedR,
  }
}

export function isAllowedSymmetryCenter(
  center: SymmetryCenter,
  layout: SymmetryLayout,
): boolean {
  if (![center.q, center.r].every(Number.isFinite)) return false
  const isHexCenterSideOrCorner = CENTER_OFFSETS.some(
    ([offsetQ, offsetR]) =>
      roundHexCoordinate(center.q - offsetQ) !== undefined &&
      roundHexCoordinate(center.r - offsetR) !== undefined,
  )
  if (!isHexCenterSideOrCorner) return false
  const basis = [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 0, r: 1 },
  ]
  return operationsFor(layout).every((operation) =>
    basis.every((hex) => {
      const [q, r] = transformRelative(
        hex.q - center.q,
        hex.r - center.r,
        operation,
      )
      return (
        roundHexCoordinate(q + center.q) !== undefined &&
        roundHexCoordinate(r + center.r) !== undefined
      )
    }),
  )
}

export function getSymmetryImages(
  hex: SymmetryCenter,
  center: SymmetryCenter,
  layout: SymmetryLayout,
): CubeCoordinate[] {
  return operationsFor(layout)
    .map((operation) => transformSymmetryHex(hex, center, layout, operation))
    .filter((target): target is CubeCoordinate => target !== undefined)
}

export function nearestAllowedSymmetryCenter(
  center: SymmetryCenter,
  layout: SymmetryLayout,
): SymmetryCenter {
  if (![center.q, center.r].every(Number.isFinite)) {
    return { q: 0, r: 0 }
  }
  const baseQ = Math.floor(center.q)
  const baseR = Math.floor(center.r)
  let nearest: SymmetryCenter | undefined
  let nearestDistance = Number.POSITIVE_INFINITY
  for (
    let baseCandidateQ = baseQ - 2;
    baseCandidateQ <= baseQ + 2;
    baseCandidateQ++
  ) {
    for (
      let baseCandidateR = baseR - 2;
      baseCandidateR <= baseR + 2;
      baseCandidateR++
    ) {
      for (const [offsetQ, offsetR] of CENTER_OFFSETS) {
        const candidate = {
          q: baseCandidateQ + offsetQ,
          r: baseCandidateR + offsetR,
        }
        if (!isAllowedSymmetryCenter(candidate, layout)) continue
        const dq = candidate.q - center.q
        const dr = candidate.r - center.r
        const distance = dq * dq + dq * dr + dr * dr
        if (distance < nearestDistance) {
          nearest = candidate
          nearestDistance = distance
        }
      }
    }
  }
  return nearest ?? { q: Math.round(center.q), r: Math.round(center.r) }
}

export function transformSymmetryGuideCenter(
  center: SymmetryCenter,
  layout: SymmetryLayout,
  transform: SymmetryGuideTransform,
): SymmetryCenter {
  if (transform.kind === 'translate') {
    return nearestAllowedSymmetryCenter(
      {
        q: center.q + transform.offset.q,
        r: center.r + transform.offset.r,
      },
      layout,
    )
  }
  const q = center.q - transform.pivot.q
  const r = center.r - transform.pivot.r
  const rotated =
    transform.direction === 1 ? { q: -r, r: q + r } : { q: q + r, r: -q }
  return nearestAllowedSymmetryCenter(
    {
      q: transform.pivot.q + rotated.q,
      r: transform.pivot.r + rotated.r,
    },
    layout,
  )
}

export function getAllowedSymmetryCentersNear(
  center: SymmetryCenter,
  layout: SymmetryLayout,
  radius = 3,
): SymmetryCenter[] {
  const baseQ = Math.floor(center.q)
  const baseR = Math.floor(center.r)
  const candidates = new Map<string, SymmetryCenter>()
  for (let q = baseQ - radius - 1; q <= baseQ + radius + 1; q++) {
    for (let r = baseR - radius - 1; r <= baseR + radius + 1; r++) {
      for (const [offsetQ, offsetR] of CENTER_OFFSETS) {
        const candidate = { q: q + offsetQ, r: r + offsetR }
        const dq = candidate.q - center.q
        const dr = candidate.r - center.r
        const distance = Math.sqrt(dq * dq + dq * dr + dr * dr)
        if (distance <= radius && isAllowedSymmetryCenter(candidate, layout)) {
          candidates.set(keyOf(candidate), candidate)
        }
      }
    }
  }
  return [...candidates.values()]
}

export function getSymmetryGuideLineLength(
  center: SymmetryCenter,
  hexes: Iterable<SymmetryCenter>,
): number {
  let maxDistance = 0
  for (const hex of hexes) {
    const dq = hex.q - center.q
    const dr = hex.r - center.r
    maxDistance = Math.max(maxDistance, Math.sqrt(dq * dq + dq * dr + dr * dr))
  }
  return maxDistance + 3
}

export function getDefaultSymmetryCenter(
  layout: SymmetryLayout,
  boardHexes: Iterable<SymmetryCenter>,
  isInfinite: boolean,
): SymmetryCenter {
  if (isInfinite) return { q: 0, r: 0 }
  let totalQ = 0
  let totalR = 0
  let count = 0
  for (const hex of boardHexes) {
    totalQ += hex.q
    totalR += hex.r
    count++
  }
  if (!count) return { q: 0, r: 0 }
  return nearestAllowedSymmetryCenter(
    { q: totalQ / count, r: totalR / count },
    layout,
  )
}

const keyOf = ({ q, r }: SymmetryCenter) => `${q}~${r}`

export function getDefaultSymmetryGuideSettings(
  hexMap: HexMap,
  layout: SymmetryLayout = 'halfTurn',
  isOn = false,
): SymmetryGuideSettings {
  const tableHexes =
    hexMap.shape === 'infinite'
      ? []
      : [...mapTableHexes(hexMap)].map((id) => {
          const [, q, r] = id.split('~').map(Number)
          return { q, r }
        })
  return {
    mapId: hexMap.id,
    isOn,
    layout,
    center: getDefaultSymmetryCenter(
      layout,
      tableHexes,
      hexMap.shape === 'infinite',
    ),
  }
}

export function getSymmetryGuideSettingsForMap(
  saved: SymmetryGuideSettings,
  hexMap: HexMap,
): SymmetryGuideSettings {
  return saved.mapId === hexMap.id
    ? saved
    : getDefaultSymmetryGuideSettings(hexMap)
}

function connectedGroups(hexes: Map<string, CubeCoordinate>) {
  const groups: CubeCoordinate[][] = []
  const visited = new Set<string>()
  for (const [key, hex] of hexes) {
    if (visited.has(key)) continue
    const group: CubeCoordinate[] = []
    const queue = [hex]
    visited.add(key)
    for (let index = 0; index < queue.length; index++) {
      const current = queue[index]
      group.push(current)
      for (const [dq, dr] of HEX_NEIGHBORS) {
        const neighborKey = `${current.q + dq}~${current.r + dr}`
        const neighbor = hexes.get(neighborKey)
        if (!neighbor || visited.has(neighborKey)) continue
        visited.add(neighborKey)
        queue.push(neighbor)
      }
    }
    groups.push(group)
  }
  return groups
}

export function getMissingSymmetryHexes(
  landHexes: Iterable<SymmetryCenter>,
  layout: SymmetryLayout,
  center: SymmetryCenter,
  allowedHexes?: ReadonlySet<string>,
): CubeCoordinate[] {
  if (!isAllowedSymmetryCenter(center, layout)) return []
  const land = new Set<string>()
  const targets = new Map<string, CubeCoordinate>()
  for (const hex of landHexes) {
    land.add(keyOf(hex))
    targets.set(keyOf(hex), { ...hex, s: -hex.q - hex.r })
    for (const target of getSymmetryImages(hex, center, layout)) {
      const key = keyOf(target)
      if (allowedHexes && !allowedHexes.has(key)) continue
      targets.set(key, target)
    }
  }
  return [...targets].filter(([key]) => !land.has(key)).map(([, hex]) => hex)
}

export function getMissingSymmetryGroups(
  landHexes: Iterable<SymmetryCenter>,
  layout: SymmetryLayout,
  center: SymmetryCenter,
  allowedHexes?: ReadonlySet<string>,
): CubeCoordinate[][] {
  const missing = getMissingSymmetryHexes(
    landHexes,
    layout,
    center,
    allowedHexes,
  )
  return connectedGroups(new Map(missing.map((hex) => [keyOf(hex), hex])))
}

export function getMissingSymmetryHexCount(
  surfaces: readonly { hexes: Iterable<SymmetryCenter> }[],
  layout: SymmetryLayout,
  center: SymmetryCenter,
  allowedHexes?: ReadonlySet<string>,
): number {
  return surfaces.reduce(
    (count, { hexes }) =>
      count +
      getMissingSymmetryHexes(hexes, layout, center, allowedHexes).length,
    0,
  )
}

export function getLandHexesAtSurface(
  boardHexes: BoardHexes,
  viewingLevel: number,
): CubeCoordinate[] {
  return getLandHexesBySurface(boardHexes, viewingLevel).flatMap(
    ({ hexes }) => hexes,
  )
}

export function getLandHexesBySurface(
  boardHexes: BoardHexes,
  viewingLevel: number,
  includeLowerLevels = false,
): { level: number; hexes: CubeCoordinate[] }[] {
  const surfaceByUID = getSurfaceAltitudeByPieceUID(boardHexes)
  const landByLevel = new Map<number, Map<string, CubeCoordinate>>()
  for (const hex of Object.values(boardHexes)) {
    if (
      !hex.boardPieceUID ||
      (!isSolidTerrainHex(hex.terrain) && !isFluidTerrainHex(hex.terrain))
    ) {
      continue
    }
    const level = surfaceByUID.get(hex.boardPieceUID)
    if (
      level === undefined ||
      level > viewingLevel ||
      (!includeLowerLevels && level !== viewingLevel)
    ) {
      continue
    }
    const coords = { q: hex.q, r: hex.r, s: -hex.q - hex.r }
    const land = landByLevel.get(level) ?? new Map()
    land.set(keyOf(coords), coords)
    landByLevel.set(level, land)
  }
  return [...landByLevel]
    .sort(([first], [second]) => first - second)
    .map(([level, land]) => ({ level, hexes: [...land.values()] }))
}

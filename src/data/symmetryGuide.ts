import type { BoardHexes, CubeCoordinate } from '../types'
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
export type SymmetryGuideSettings = {
  mapId: string
  isOn: boolean
  layout: SymmetryLayout
  center: SymmetryCenter
}

type SymmetryOperation =
  | { kind: 'rotation'; steps: number }
  | { kind: 'leftRight' }
  | { kind: 'topBottom' }

const CENTER_EPSILON = 1e-6
const CENTER_STEPS = 6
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
    .map((operation) =>
      transformSymmetryHex(hex, center, layout, operation),
    )
    .filter((target): target is CubeCoordinate => target !== undefined)
}

export function nearestAllowedSymmetryCenter(
  center: SymmetryCenter,
  layout: SymmetryLayout,
): SymmetryCenter {
  if (![center.q, center.r].every(Number.isFinite)) {
    return { q: 0, r: 0 }
  }
  const baseQ = Math.round(center.q * CENTER_STEPS)
  const baseR = Math.round(center.r * CENTER_STEPS)
  let nearest: SymmetryCenter | undefined
  let nearestDistance = Number.POSITIVE_INFINITY
  for (let qStep = baseQ - 6; qStep <= baseQ + 6; qStep++) {
    for (let rStep = baseR - 6; rStep <= baseR + 6; rStep++) {
      const candidate = {
        q: qStep / CENTER_STEPS,
        r: rStep / CENTER_STEPS,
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
  return nearest ?? { q: Math.round(center.q), r: Math.round(center.r) }
}

export function getDefaultSymmetryCenter(
  layout: SymmetryLayout,
  boardHexes: Iterable<SymmetryCenter>,
  isInfinite: boolean,
): SymmetryCenter {
  if (isInfinite) return { q: 0, r: 0 }
  let minQ = Number.POSITIVE_INFINITY
  let maxQ = Number.NEGATIVE_INFINITY
  let minR = Number.POSITIVE_INFINITY
  let maxR = Number.NEGATIVE_INFINITY
  for (const hex of boardHexes) {
    minQ = Math.min(minQ, hex.q)
    maxQ = Math.max(maxQ, hex.q)
    minR = Math.min(minR, hex.r)
    maxR = Math.max(maxR, hex.r)
  }
  if (!Number.isFinite(minQ)) return { q: 0, r: 0 }
  return nearestAllowedSymmetryCenter(
    { q: (minQ + maxQ) / 2, r: (minR + maxR) / 2 },
    layout,
  )
}

const keyOf = ({ q, r }: SymmetryCenter) => `${q}~${r}`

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
  return [...targets]
    .filter(([key]) => !land.has(key))
    .map(([, hex]) => hex)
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

export function getLandHexesAtSurface(
  boardHexes: BoardHexes,
  viewingLevel: number,
): CubeCoordinate[] {
  const surfaceByUID = getSurfaceAltitudeByPieceUID(boardHexes)
  const land = new Map<string, CubeCoordinate>()
  for (const hex of Object.values(boardHexes)) {
    if (
      !hex.boardPieceUID ||
      surfaceByUID.get(hex.boardPieceUID) !== viewingLevel ||
      (!isSolidTerrainHex(hex.terrain) && !isFluidTerrainHex(hex.terrain))
    ) {
      continue
    }
    const coords = { q: hex.q, r: hex.r, s: -hex.q - hex.r }
    land.set(keyOf(coords), coords)
  }
  return [...land.values()]
}

import type { CubeCoordinate } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import {
  column,
  markerId,
  oneTurn,
  horizontal as horizontalDistance,
  type Board,
  type Surface,
} from './movement'
import type { Report } from './report'
import { adjacent, doubleTurn, startingBases } from './doubleMovement'

export const profiles = {
  'Ranged threat': {
    name: 'Krav Maga Agents',
    move: 6,
    range: 7,
    description: 'Walking · Single agent',
  },
  Zelrig: {
    name: 'Zelrig',
    move: 6,
    range: 7,
    description: 'Flying · Double-spaced · Area attack',
  },
}
export type Profile = keyof typeof profiles
export type ThreatSettings = {
  attacker?: string
  defender?: string
  start?: string
  move?: number
  range?: number
  firing?: string
  target?: string
  density?: boolean
  terrain?: boolean
  sight?: boolean
  targetHeight?: number
  targetHead?: string
  targetTail?: string
  defenderHeight?: number
}

// Index a horizontal projection. No pathfinding or legal base placement yet.
function nearby(
  origin: CubeCoordinate,
  radius: number,
  spaces: Map<string, CubeCoordinate>,
) {
  const found: string[] = []
  for (let q = -radius; q <= radius; q++) {
    for (
      let r = Math.max(-radius, -q - radius);
      r <= Math.min(radius, -q + radius);
      r++
    ) {
      const id = `${origin.q + q},${origin.r + r}`
      if (spaces.has(id)) found.push(id)
    }
  }
  return found
}

function link(
  index: Map<string, string[]>,
  destination: string,
  source: string,
) {
  const sources = index.get(destination)
  if (sources) sources.push(source)
  else index.set(destination, [source])
}

export function threat(
  report: Report,
  profile: Profile,
  options: ThreatSettings,
  terrain?: Board,
  sightBoard?: Board,
  allowSight?: (firing: string, target: string) => boolean,
) {
  const splash = profile === 'Zelrig'
  const move = options.move ?? profiles[profile].move
  const range = options.range ?? profiles[profile].range
  const attacker =
    report.zones.find((z) => z.id === options.attacker) ?? report.zones[0]
  const others = report.zones.filter((z) => z !== attacker)
  const defender = splash
    ? (others.find((z) => z.id === options.defender) ?? others[0])
    : undefined
  const spaces = new Map<string, CubeCoordinate>()
  for (const tile of report.tiles) {
    if (isSolidTerrainHex(tile.terrain) || isFluidTerrainHex(tile.terrain))
      spaces.set(column(tile), tile)
  }
  for (const zone of report.zones)
    for (const p of zone.starts)
      spaces.set(column(p.pieceCoords), p.pieceCoords)
  const starts = new Map(
    attacker?.starts.map((p) => [column(p.pieceCoords), p.pieceCoords]),
  )
  const defenders = new Map(
    defender?.starts.map((p) => [column(p.pieceCoords), p.pieceCoords]),
  )
  const start =
    options.start && starts.has(options.start) ? options.start : undefined
  const landings = new Map<string, string[]>()
  const firingSurfaces = new Map<string, Map<string, Surface>>()
  function addSurface(space: Surface) {
    const key = column(space)
    let levels = firingSurfaces.get(key)
    if (!levels) {
      levels = new Map()
      firingSurfaces.set(key, levels)
    }
    levels.set(space.id, space)
  }
  if (terrain) {
    // Combat remains a horizontal projection. Keep each starting level
    // distinct during movement, then merge firing positions by column.
    const reached = new Map<string, Set<string>>()
    if (splash) {
      const startsOnBoard = new Set((attacker?.starts ?? []).map(markerId))
      for (const base of startingBases(terrain, startsOnBoard, 11)) {
        const id = column(base.head)
        if (start && start !== id) continue
        const destinations = reached.get(id) ?? new Set<string>()
        for (const path of doubleTurn(terrain, base, {
          move,
          height: 11,
          flying: true,
        }).values()) {
          const { head, tail } = path.base
          const spot = column(head),
            other = column(tail)
          if (defenders.has(spot) || defenders.has(other)) continue
          addSurface(head)
          addSurface(tail)
          spaces.set(spot, head)
          destinations.add(spot)
          spaces.set(other, tail)
          destinations.add(other)
        }
        reached.set(id, destinations)
      }
    } else {
      for (const piece of attacker?.starts ?? []) {
        const origin = terrain.board.get(markerId(piece))
        if (!origin) continue
        const id = column(origin)
        if (start && start !== id) continue
        const destinations = reached.get(id) ?? new Set<string>()
        destinations.add(id)
        addSurface(origin)
        for (const space of oneTurn(terrain, origin, {
          move,
          height: 5,
          flying: false,
        }).keys()) {
          const spot = column(space)
          addSurface(space)
          spaces.set(spot, space)
          destinations.add(spot)
        }
        reached.set(id, destinations)
      }
    }
    for (const [id, spots] of reached)
      for (const spot of spots)
        if (!defenders.has(spot)) link(landings, spot, id)
  } else {
    for (const [id, coords] of starts) {
      if (start && id !== start) continue
      for (const spot of nearby(coords, move, spaces)) {
        if (!defenders.has(spot)) link(landings, spot, id)
      }
    }
  }
  if (!terrain && sightBoard) {
    const height = splash ? 11 : 5
    for (const spot of landings.keys()) {
      for (const surface of sightBoard.stacks.get(spot) ?? [])
        if (surface.ceiling - surface.level >= height) addSurface(surface)
    }
  }
  const firing =
    options.firing && landings.has(options.firing) ? options.firing : undefined
  const coverage = new Map<string, string[]>()
  for (const spot of landings.keys()) {
    if (firing && spot !== firing) continue
    const point = spaces.get(spot)
    if (!point) continue
    for (const hit of nearby(point, range, splash ? defenders : spaces)) {
      if (hit !== spot && (!allowSight || allowSight(spot, hit)))
        link(coverage, hit, spot)
    }
  }
  const rawCoverage = new Map(
    [...coverage].map(([hit, shots]) => [hit, [...shots]]),
  )
  const defenderSurfaces = new Map(
    (defender?.starts ?? []).map((p) => [
      column(p.pieceCoords),
      sightBoard?.board.get(markerId(p)) ?? terrain?.board.get(markerId(p)),
    ]),
  )
  const headId = options.targetHead
  const tailId = options.targetTail
  const head = headId && defenders.get(headId),
    tail = tailId && defenders.get(tailId)
  const hs = headId && defenderSurfaces.get(headId),
    ts = tailId && defenderSurfaces.get(tailId)
  const paired = !!(
    head &&
    tail &&
    headId !== tailId &&
    horizontalDistance(head, tail) === 1 &&
    (!terrain || (hs && ts && hs.level === ts.level))
  )
  if (paired && headId && tailId) {
    const shots = new Set([
      ...(coverage.get(headId) ?? []),
      ...(coverage.get(tailId) ?? []),
    ])
    coverage.delete(tailId)
    if (shots.size) coverage.set(headId, [...shots])
  }
  const blasts = new Map<string, string[]>()
  const blastCounts = new Map<string, number>()
  const exposed = new Set<string>()
  let worst: string | undefined
  let fivePlus = 0
  const isAdjacent = (a: string, b: string) => {
    const x = defenders.get(a),
      y = defenders.get(b)
    if (!x || !y) return false
    const xSurface = defenderSurfaces.get(a),
      ySurface = defenderSurfaces.get(b)
    if (terrain)
      return (
        !!xSurface &&
        !!ySurface &&
        adjacent(
          xSurface,
          options.defenderHeight ?? 5,
          ySurface,
          options.defenderHeight ?? 5,
        )
      )
    return horizontalDistance(x, y) === 1
  }
  if (splash)
    for (const id of coverage.keys()) {
      const targetCells =
        paired && id === headId && tailId ? [id, tailId] : [id]
      const hit = new Set(targetCells)
      for (const victim of defenders.keys()) {
        if (targetCells.some((cell) => isAdjacent(cell, victim)))
          hit.add(victim)
      }
      // The two halves are a single figure even when only one half is adjacent.
      if (paired && headId && tailId && (hit.has(headId) || hit.has(tailId))) {
        hit.add(headId)
        hit.add(tailId)
      }
      const affected = [...hit]
      blasts.set(id, affected)
      for (const victim of affected) exposed.add(victim)
      const figures =
        affected.length -
        (paired && headId && tailId && hit.has(headId) && hit.has(tailId)
          ? 1
          : 0)
      blastCounts.set(id, figures)
      if (figures >= 5) fivePlus++
      if (!worst || figures > (blastCounts.get(worst) ?? 0)) worst = id
    }
  const target =
    options.target && coverage.has(options.target) ? options.target : undefined
  const positions = target
    ? (coverage.get(target) ?? [])
    : firing
      ? [firing]
      : [...landings.keys()]
  const origins = new Set(positions.flatMap((id) => landings.get(id) ?? []))
  return {
    profile,
    splash,
    move,
    range,
    attacker,
    others,
    defender,
    spaces,
    starts,
    defenders,
    start,
    landings,
    firing,
    coverage,
    rawCoverage,
    firingSurfaces,
    blasts,
    blastCounts,
    targetTail: options.targetTail,
    paired,
    exposed,
    worst,
    fivePlus,
    target,
    positions: new Set(positions),
    origins,
  }
}
export type Threat = ReturnType<typeof threat>

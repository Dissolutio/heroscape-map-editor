import type { CubeCoordinate } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { column, markerId, oneTurn, type Board } from './movement'
import type { Report } from './report'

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
  if (terrain) {
    // Combat remains a horizontal projection. Keep each starting level
    // distinct during movement, then merge firing positions by column.
    const reached = new Map<string, Set<string>>()
    for (const piece of attacker?.starts ?? []) {
      const origin = terrain.board.get(markerId(piece))
      if (!origin) continue
      const id = column(origin)
      if (start && start !== id) continue
      const destinations = reached.get(id) ?? new Set<string>()
      destinations.add(id)
      for (const space of oneTurn(terrain, origin, {
        move,
        height: splash ? 11 : 5,
        flying: splash,
      }).keys()) {
        const spot = column(space)
        spaces.set(spot, space)
        destinations.add(spot)
      }
      reached.set(id, destinations)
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
  const firing =
    options.firing && landings.has(options.firing) ? options.firing : undefined
  const coverage = new Map<string, string[]>()
  for (const spot of landings.keys()) {
    if (firing && spot !== firing) continue
    const point = spaces.get(spot)
    if (!point) continue
    for (const hit of nearby(point, range, splash ? defenders : spaces)) {
      if (hit !== spot) link(coverage, hit, spot)
    }
  }
  const blasts = new Map<string, string[]>()
  const exposed = new Set<string>()
  let worst: string | undefined
  let fivePlus = 0
  if (splash)
    for (const id of coverage.keys()) {
      const center = defenders.get(id)
      if (!center) continue
      const affected = nearby(center, 1, defenders)
      blasts.set(id, affected)
      for (const victim of affected) exposed.add(victim)
      if (affected.length >= 5) fivePlus++
      if (!worst || affected.length > (blasts.get(worst)?.length ?? 0))
        worst = id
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
    blasts,
    exposed,
    worst,
    fivePlus,
    target,
    positions: new Set(positions),
    origins,
  }
}
export type Threat = ReturnType<typeof threat>

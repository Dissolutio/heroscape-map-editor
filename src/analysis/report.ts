import { piecesSoFar } from '../data/pieces'
import {
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  HexTerrain,
} from '../types'
import { isSolidTerrainHex, isFluidTerrainHex } from '../utils/board-utils'
import { cubeToPixel } from '../utils/hex-utils'
import { HEX_FLAT_TO_FLAT_INCHES } from '../utils/constants'

export type Zone = { id: string; name: string; starts: BoardPiece[] }
export type Glyph = { piece: BoardPiece; label: string; name: string }
export type Report = ReturnType<typeof analyze>

export function distance(a: BoardPiece, b: BoardPiece) {
  const dq = a.pieceCoords.q - b.pieceCoords.q
  const dr = a.pieceCoords.r - b.pieceCoords.r
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr))
}

// Keep every tied endpoint for the map, even for disconnected deployment areas.
export function closest(
  from: BoardPiece[],
  to: BoardPiece[],
  measure = distance,
) {
  let min = Infinity
  const ids = new Set<string>()
  for (const a of from)
    for (const b of to) {
      const d = measure(a, b)
      if (!Number.isFinite(d)) continue
      if (d < min) {
        min = d
        ids.clear()
      }
      if (d === min) {
        ids.add(a.uid)
        ids.add(b.uid)
      }
    }
  return { distance: min, ids }
}

function letter(index: number): string {
  return (
    (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') +
    String.fromCharCode(65 + (index % 26))
  )
}

export function analyze(pieces: BoardPiece[], hexes: BoardHexes) {
  const groups = new Map<string, Zone>()
  const glyphs: Glyph[] = []
  const top = new Map<string, BoardHex>()
  for (const piece of pieces) {
    const id = piece.inventoryID
    const def = piecesSoFar[id]
    if (def?.terrain === HexTerrain.startZone) {
      const zone: Zone = groups.get(id) ?? {
        id,
        name: def.variantLabel ?? def.title,
        starts: [],
      }
      zone.starts.push(piece)
      groups.set(id, zone)
    } else if (
      def?.terrain === HexTerrain.glyphPower ||
      def?.terrain === HexTerrain.glyphTreasure
    ) {
      glyphs.push({ piece, label: letter(glyphs.length), name: def.title })
    }
  }
  const zones = [...groups.values()].sort((a, b) =>
    a.id.localeCompare(b.id, undefined, { numeric: true }),
  )
  for (const h of Object.values(hexes)) {
    if (
      h.terrain === HexTerrain.empty ||
      h.isVerticalClearanceHex ||
      piecesSoFar[h.inventoryID]?.isOverlayPiece
    )
      continue
    const key = `${h.q},${h.r}`
    if ((top.get(key)?.altitude ?? -Infinity) < h.altitude) top.set(key, h)
  }
  let left = Infinity,
    right = -Infinity,
    up = Infinity,
    bottom = -Infinity
  let low = Infinity,
    high = -Infinity,
    land = 0
  for (const h of top.values()) {
    const { x, y } = cubeToPixel(h)
    left = Math.min(left, x)
    right = Math.max(right, x)
    up = Math.min(up, y)
    bottom = Math.max(bottom, y)
    if (isSolidTerrainHex(h.terrain) || isFluidTerrainHex(h.terrain)) {
      land++
      const level = isFluidTerrainHex(h.terrain) ? h.altitude - 1 : h.altitude
      low = Math.min(low, level)
      high = Math.max(high, level)
    }
  }
  const radius = HEX_FLAT_TO_FLAT_INCHES / Math.sqrt(3)
  const footprint = top.size
    ? {
        width: (right - left + Math.sqrt(3)) * radius,
        height: (bottom - up + 2) * radius,
      }
    : null
  const pairs = zones
    .flatMap((a, i) =>
      zones.slice(i + 1).map((b) => ({ a, b, ...closest(a.starts, b.starts) })),
    )
    .sort((a, b) => a.distance - b.distance)
  return {
    zones,
    glyphs,
    tiles: [...top.values()],
    land,
    low,
    high,
    footprint,
    pairs,
  }
}

export function glyphRows(glyphs: Glyph[], zones: Zone[], measure = distance) {
  return glyphs.map((glyph) => {
    const cells = zones.map((zone) => ({
      zone,
      ...closest(zone.starts, [glyph.piece], measure),
    }))
    const distances = cells.map((cell) => cell.distance)
    const min = Math.min(...distances)
    const spread = Math.max(...distances) - min
    const advantage =
      cells.length < 2 || !Number.isFinite(spread)
        ? null
        : cells.length > 2
          ? String(spread)
          : spread === 0
            ? 'Equal'
            : `${cells.find((c) => c.distance === min)?.zone.name} by ${spread}`
    return { glyph, cells, min, advantage }
  })
}

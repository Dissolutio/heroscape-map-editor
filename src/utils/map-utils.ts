import { nanoid } from 'nanoid'
import { Vector3 } from 'three'
import { piecesSoFar } from '../data/pieces'
import { terrainSetsByShortID } from '../data/terrainSets'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import type {
  BoardHex,
  BoardHexes,
  BoardPiece,
  BoardPiecesEncodedArr,
  CubeCoordinate,
  DecodedPieceID,
} from '../types'
import { HexTerrain } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from './board-utils'
import {
  HEXGRID_GLYPH_HEIGHT,
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
  HEXGRID_OBSTACLE_BASE_HEIGHT,
  HEXGRID_SPACING,
  SVG_HEX_APOTHEM,
  SVG_HEX_RADIUS,
} from './constants'
import {
  cubeToPixel,
  hexUtilsAdd,
  hexUtilsGetNeighborForRotation,
  hexUtilsGetRadialFarNeighborForRotation,
} from './hex-utils'

export const getBoardHexesRectangularMapDimensions = (
  boardHexes: BoardHexes,
): {
  width: number // vertex-to-vertex, in our World
  length: number // vertex-to-vertex, in our World
  apex: number // this is worthless so far
  hexLength: number
  hexWidth: number
} => {
  // An empty infinite map has no hexes. The sums below would give NaN, and a
  // camera that is moved by NaN never comes back.
  if (Object.keys(boardHexes).length === 0) {
    return { width: 0, length: 0, apex: 0, hexLength: 0, hexWidth: 0 }
  }
  // Gets the top-most, bottom-most, left-most, and right-most hexes, then calculates the difference for the map width and height
  const qPlusSMax = Math.max(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].q + boardHexes[hexID].s,
    ),
  )
  const qPlusSMin = Math.min(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].q + boardHexes[hexID].s,
    ),
  )
  const sMinusQMax = Math.max(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].s - boardHexes[hexID].q,
    ),
  )
  const sMinusQMin = Math.min(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].s - boardHexes[hexID].q,
    ),
  )
  const hexLength = qPlusSMax - qPlusSMin + 1
  const length =
    (2 * HEXGRID_HEX_RADIUS + // 2 for the first row
      // 1.5 for each row after that (the short leg from a vertex to the perpendicular shortdiagonal is 1/2 radius)
      Math.floor(hexLength - 1) * 1.5 * HEXGRID_HEX_RADIUS) /
    HEXGRID_SPACING
  const hexWidth = Math.floor((sMinusQMax - sMinusQMin) / 2 + 1)
  const width =
    // the short diagonal of the first hex, if height is 1
    ((hexLength === 1
      ? 2 * HEXGRID_HEX_APOTHEM
      : // otherwise, also the next half from 2nd row
        3 * HEXGRID_HEX_APOTHEM) +
      (hexWidth - 1) * 2 * HEXGRID_HEX_APOTHEM) /
    HEXGRID_SPACING
  const apex =
    Math.max(...Object.values(boardHexes).map((hex) => hex.altitude)) *
    HEXGRID_HEX_HEIGHT
  return { length, width, apex, hexLength, hexWidth }
}
export const getBoardHexesSvgMapDimensions = (
  boardHexes: BoardHexes,
): {
  width: number
  length: number
  hexLength: number
  hexWidth: number
} => {
  // Gets the top-most, bottom-most, left-most, and right-most hexes, then calculates the difference for the map width and height
  const qPlusSMax = Math.max(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].q + boardHexes[hexID].s,
    ),
  )
  const qPlusSMin = Math.min(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].q + boardHexes[hexID].s,
    ),
  )
  const sMinusQMax = Math.max(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].s - boardHexes[hexID].q,
    ),
  )
  const sMinusQMin = Math.min(
    ...Object.keys(boardHexes).map(
      (hexID) => boardHexes[hexID].s - boardHexes[hexID].q,
    ),
  )
  const hexLength = qPlusSMax - qPlusSMin + 1
  const length =
    (2 * SVG_HEX_RADIUS + // 2 for the first row
      // 1.5 for each row after that (the short leg from a vertex to the perpendicular shortdiagonal is 1/2 radius)
      Math.floor(hexLength - 1) * 1.5 * SVG_HEX_RADIUS) /
    HEXGRID_SPACING
  const hexWidth = Math.floor((sMinusQMax - sMinusQMin) / 2 + 1)
  const width =
    // the short diagonal of the first hex, if height is 1
    ((hexLength === 1
      ? 2 * SVG_HEX_APOTHEM
      : // otherwise, also the next half from 2nd row
        3 * SVG_HEX_APOTHEM) +
      (hexWidth - 1) * 2 * SVG_HEX_APOTHEM) /
    HEXGRID_SPACING
  return { length, width, hexLength, hexWidth }
}
export const getBoardHex3DCoords = (
  hex: CubeCoordinate & { altitude: number },
) => {
  const altitude = hex?.altitude ?? 0
  const x = cubeToPixel(hex).x * HEXGRID_SPACING
  const y = altitude * HEXGRID_HEX_HEIGHT
  const z = cubeToPixel(hex).y * HEXGRID_SPACING
  const yDropForBeingOnFluidTile =
    HEXGRID_HEX_HEIGHT - HEXGRID_HEX_HEIGHT * HEXGRID_HEXCAP_FLUID_SCALE

  const yBaseCap = y - HEXGRID_HEX_HEIGHT
  const yGlyph =
    y - HEXGRID_HEX_HEIGHT + HEXGRID_GLYPH_HEIGHT / 2 + HEXGRID_HEXCAP_HEIGHT
  const yGlyphFluidUnder =
    y - HEXGRID_HEX_HEIGHT - yDropForBeingOnFluidTile + HEXGRID_GLYPH_HEIGHT / 2
  const yWithBase = yBaseCap + HEXGRID_OBSTACLE_BASE_HEIGHT
  const yBase = yBaseCap + HEXGRID_OBSTACLE_BASE_HEIGHT / 2
  const yJungle = y
  return {
    x,
    y,
    z,
    yBaseCap,
    yGlyph,
    yGlyphFluidUnder,
    yWithBase,
    yBase,
    yJungle,
  }
}
export const hexUtilsHexToPixel = (
  hex: CubeCoordinate,
): { x: number; y: number } => {
  const x = SVG_HEX_RADIUS * (Math.sqrt(3) * hex.q + (Math.sqrt(3) / 2) * hex.r)
  const y = SVG_HEX_RADIUS * ((3 / 2) * hex.r)
  return { x, y }
}
export const getHexNeighborByRotAlt = (
  hex: BoardHex,
  boardHexes: BoardHexes,
  rotation: number,
  altitudeDelta?: number,
) => {
  let neighborCoord: CubeCoordinate
  if (Number.isInteger(rotation)) {
    neighborCoord = hexUtilsAdd(
      { q: hex.q, r: hex.r, s: hex.s },
      hexUtilsGetNeighborForRotation(rotation),
    )
  } else {
    neighborCoord = hexUtilsAdd(
      { q: hex.q, r: hex.r, s: hex.s },
      hexUtilsGetRadialFarNeighborForRotation(rotation),
    )
  }
  // main thing is the lower altitude of 1, otherwise this would work for regular land hexes too
  return boardHexes[
    genBoardHexID({
      ...neighborCoord,
      altitude: hex.altitude + (altitudeDelta ?? 0),
    })
  ]
}
export const getHexNearNeighborByRotation = (
  hex: BoardHex,
  boardHexes: BoardHexes,
  rotation: number,
) => {
  return boardHexes[
    genBoardHexID({
      ...hexUtilsAdd(
        { q: hex.q, r: hex.r, s: hex.s },
        hexUtilsGetNeighborForRotation(rotation),
      ),
      altitude: hex.altitude,
    })
  ]
}
export const getBattlementClickedHexCoords = (
  hex: BoardHex,
  rotation: number,
): CubeCoordinate => {
  return hexUtilsAdd(
    { q: hex.q, r: hex.r, s: hex.s },
    hexUtilsGetNeighborForRotation(rotation),
  )
}
const halfASideLength = HEXGRID_HEX_RADIUS / 2
export const hexPoints3DFromCenter = {
  center: new Vector3(0, 0, 0), // top
  bottom: new Vector3(0, 0, HEXGRID_HEX_RADIUS), // top
  bottomRight: new Vector3(HEXGRID_HEX_APOTHEM, 0, halfASideLength), // top-right
  topRight: new Vector3(HEXGRID_HEX_APOTHEM, 0, -halfASideLength), // bottom-right
  top: new Vector3(0, 0, -HEXGRID_HEX_RADIUS), // bottom
  topLeft: new Vector3(-HEXGRID_HEX_APOTHEM, 0, -halfASideLength), // bottom-left
  bottomLeft: new Vector3(-HEXGRID_HEX_APOTHEM, 0, halfASideLength), // top-left
}
export const pillarSideRotations = [0, 1.5, 3, 4.5]
export const pillarSideRotationsFlip: { [rotation: number]: number } = {
  [0]: 3,
  [1.5]: 4.5,
  [3]: 0,
  [4.5]: 1.5,
}
export function encodeFilename(str: string) {
  // Letters and digits of any language stay. \p{M} is their accents and vowel
  // signs, which can be characters of their own.
  return str.replace(/[^\p{L}\p{M}\p{N}_]/gu, '_')
}
export function genPieceID(
  boardHexID: string,
  pieceID: string,
  rotation: number,
) {
  return `${boardHexID}~${rotation}~${pieceID}`
}
export function decodePieceID(aqrrID: string): DecodedPieceID {
  const parsed = aqrrID.split('~')
  // parseFloat (not parseInt): half-level fluid-on-fluid altitudes end in ".5"
  const altitude = Number.parseFloat(parsed[0])
  const q = Number.parseInt(parsed[1])
  const r = Number.parseInt(parsed[2])
  const s = -q - r
  const rotation = Number.parseFloat(parsed[3])
  const inventoryID = parsed[4]
  const terrain = piecesSoFar[inventoryID]?.terrain ?? 'empty'
  const pieceCoords = { q, r, s }
  return {
    inventoryID,
    altitude,
    rotation,
    boardHexID: genBoardHexID({ ...pieceCoords, altitude }),
    pieceCoords,
    boardPieceID: aqrrID,
    terrain,
  }
}
export function genBoardHexID(hex: CubeCoordinate & { altitude: number }) {
  /* Hex world global coords (q,r,altitude) => (x,y,z)
    1. In cube coords, "s" in (qrs) is redundant for cartesian (xy) calculation
    2. Only one hex can exist per global coordinate
    */
  return `${hex.altitude}~${hex.q}~${hex.r}`
}
// Maps each BoardPiece uid to the real (possibly half-level) surface altitude of the
// BoardHex(es) it wrote, by scanning boardHexes once. Land pieces need this since their
// true surface altitude depends on whether they stacked on fluid (not just their own
// support altitude + a fixed increment).
export const getSurfaceAltitudeByPieceUID = (
  boardHexes: BoardHexes,
): Map<string, number> => {
  const surfaceByUID = new Map<string, number>()
  for (const hex of Object.values(boardHexes)) {
    if (!hex.boardPieceUID) continue
    const existing = surfaceByUID.get(hex.boardPieceUID)
    if (existing === undefined || hex.altitude > existing) {
      surfaceByUID.set(hex.boardPieceUID, hex.altitude)
    }
  }
  return surfaceByUID
}
/** The levels that have a piece on them. A tall piece counts for its lowest. */
export const getPieceLevels = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
): Set<number> => {
  const levels = new Set<number>()
  if (!boardPieces.length) return levels
  const surfaceByUID = getSurfaceAltitudeByPieceUID(boardHexes)
  for (const bp of boardPieces) {
    const piece = piecesSoFar[bp.inventoryID]
    const isLand =
      Boolean(piece) &&
      (isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain))
    // Land pieces: use their real (possibly half-level) surface altitude from boardHexes.
    // Everything else (obstacles etc.) keeps the original support+1 behavior.
    levels.add(
      isLand ? (surfaceByUID.get(bp.uid) ?? bp.altitude + 1) : bp.altitude + 1,
    )
  }
  return levels
}
export const getBoardPiecesMaxLevel = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
) => Math.max(0, ...getPieceLevels(boardPieces, boardHexes))
const OVERLAY_TERRAINS: ReadonlySet<string> = new Set([
  HexTerrain.startZone,
  HexTerrain.glyphPower,
  HexTerrain.glyphTreasure,
])
/**
 * The levels that have something on them on screen: as getPieceLevels, which
 * the exports use, and objective markers, one level above what they lie on.
 * Overlays are always on whole levels (see data/overlayLevels.ts).
 */
export const getViewLevels = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  markers: readonly Pick<ObjectiveMarker, 'anchor'>[] = [],
) => {
  const isOverlay = ({ inventoryID }: BoardPiece) =>
    OVERLAY_TERRAINS.has(piecesSoFar[inventoryID]?.terrain)
  const levels = getPieceLevels(
    boardPieces.filter((piece) => !isOverlay(piece)),
    boardHexes,
  )
  for (const piece of boardPieces)
    if (isOverlay(piece)) levels.add(Math.floor(piece.altitude) + 1)
  for (const { anchor } of markers) levels.add(Math.floor(anchor.altitude) + 1)
  return levels
}
export const getTopViewLevel = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  markers?: readonly Pick<ObjectiveMarker, 'anchor'>[],
) => Math.max(0, ...getViewLevels(boardPieces, boardHexes, markers))
// The overlay layer (glyphs/start zones) must always land on a whole level, even when
// the tallest surface on the map is a half-level fluid stack.
export const getOverlayLevel = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
) => Math.floor(getBoardPiecesMaxLevel(boardPieces, boardHexes)) + 1
// Whole levels 0..floor(maxLevel), plus any half-level that actually has a land BoardHex
// there (fluid-on-fluid stacks only), plus the overlay level. Used anywhere the viewing
// level cycles/steps (hotkeys, the level number input, bulk SVG export).
export const getCycleableLevels = (
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  includeLegend = false,
  overlayPageCount = 1,
): number[] => {
  const maxLevel = getBoardPiecesMaxLevel(boardPieces, boardHexes)
  const wholeLevels = Array.from(
    { length: Math.floor(maxLevel) + 1 },
    (_, i) => i,
  )
  const halfLevels = new Set<number>()
  for (const hex of Object.values(boardHexes)) {
    if (!Number.isInteger(hex.altitude) && hex.altitude <= maxLevel) {
      halfLevels.add(hex.altitude)
    }
  }
  const overlayLevel = getOverlayLevel(boardPieces, boardHexes)
  const overlayLevels = Array.from(
    { length: Math.max(1, overlayPageCount) },
    (_, index) => overlayLevel + index,
  )
  return [
    ...wholeLevels,
    ...halfLevels,
    ...overlayLevels,
    ...(includeLegend ? [overlayLevel + overlayLevels.length] : []),
  ].sort((a, b) => a - b)
}
export function countTerrainSets(setsUsed: string[]): Record<string, number> {
  return setsUsed.reduce(
    (acc, setID) => {
      acc[setID] = (acc[setID] || 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )
}
export const getSetsUsedText = (setsUsed: string[]) => {
  const terrainSetCounts = countTerrainSets(setsUsed)
  return Object.entries(terrainSetCounts)
    .map(([key, count]) => {
      const set = terrainSetsByShortID[key as keyof typeof terrainSetsByShortID]
      return `${set?.name ?? key} x${count}`
    })
    .join(', ')
}

export const getRequiredTerrainText = (setsUsed: string[]) => {
  const terrainSetCounts = countTerrainSets(setsUsed)
  const entries = Object.entries(terrainSetCounts)

  if (!entries.length) {
    return ''
  }

  const formattedEntries = entries.map(([key, count]) => {
    const set = terrainSetsByShortID[key as keyof typeof terrainSetsByShortID]
    const setLabel = set?.name ? set.name : key
    const setType = set?.setType ? ` ${set.setType}` : ''
    return `${setLabel}${setType} (x${count})`
  })

  return `${formattedEntries.join(', ')}`
}

export const inflateBoardPiecesFromIds = (ids: string[]): BoardPiece[] => {
  return ids.map((id) => {
    const { inventoryID, altitude, rotation, pieceCoords } = decodePieceID(id)
    return {
      uid: nanoid(10),
      inventoryID,
      altitude,
      rotation,
      pieceCoords,
    }
  })
}

export const encodeBoardPiecesToIds = (
  boardPieces: BoardPiece[],
): BoardPiecesEncodedArr => {
  return boardPieces.map((piece) => {
    const boardHexID = genBoardHexID({
      ...piece.pieceCoords,
      altitude: piece.altitude,
    })

    return genPieceID(boardHexID, piece.inventoryID, piece.rotation)
  })
}

/**
 * Convert a BoardPiece to the DecodedPieceID shape expected by rendering components.
 * The uid becomes the boardPieceID for use as a React key.
 */
export const boardPieceToDecodedPieceID = (bp: BoardPiece): DecodedPieceID => {
  const boardHexID = genBoardHexID({ ...bp.pieceCoords, altitude: bp.altitude })
  return {
    boardPieceID: bp.uid,
    inventoryID: bp.inventoryID,
    altitude: bp.altitude,
    rotation: bp.rotation,
    boardHexID,
    pieceCoords: bp.pieceCoords,
    terrain: piecesSoFar[bp.inventoryID]?.terrain ?? 'empty',
  }
}

export function countStringInArrayLoop(arr: string[], targetString: string) {
  let count = 0
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === targetString) {
      count++
    }
  }
  return count
}

type NormalizableBoardPiece = Omit<BoardPiece, 'uid'> & { uid?: unknown }

export type DroppedBoardPiece = {
  uid?: string
  inventoryID?: string
  reason: 'unknown' | 'malformed' | 'too-far' | 'coordinate-limit' | 'duplicate'
}

export type NormalizedBoardPieces = {
  boardPieces: BoardPiece[]
  droppedPieces: DroppedBoardPiece[]
}

const isSaneBoardPiece = (value: unknown): value is NormalizableBoardPiece => {
  if (typeof value !== 'object' || value === null) return false

  const piece = value as Partial<NormalizableBoardPiece>
  const coords = piece.pieceCoords
  return (
    typeof piece.inventoryID === 'string' &&
    Number.isFinite(piece.altitude) &&
    Number.isFinite(piece.rotation) &&
    typeof coords === 'object' &&
    coords !== null &&
    Number.isFinite(coords.q) &&
    Number.isFinite(coords.r) &&
    Number.isFinite(coords.s) &&
    coords.q + coords.r + coords.s === 0
  )
}

const coerceNumericString = (value: unknown): unknown => {
  if (typeof value !== 'string' || value.trim() !== value || value === '') {
    return value
  }
  const number = Number(value)
  return Number.isFinite(number) ? number : value
}

const normalizeNumericStrings = (value: unknown): unknown => {
  if (typeof value !== 'object' || value === null) return value

  let normalized = value as Record<string, unknown>
  let pieceChanged = false

  for (const field of ['altitude', 'rotation']) {
    const number = coerceNumericString(normalized[field])
    if (number !== normalized[field]) {
      if (!pieceChanged) normalized = { ...normalized }
      normalized[field] = number
      pieceChanged = true
    }
  }

  const coords = normalized.pieceCoords
  if (typeof coords === 'object' && coords !== null) {
    let normalizedCoords = coords as Record<string, unknown>
    let coordsChanged = false
    for (const field of ['q', 'r', 's']) {
      const number = coerceNumericString(normalizedCoords[field])
      if (number !== normalizedCoords[field]) {
        if (!coordsChanged) normalizedCoords = { ...normalizedCoords }
        normalizedCoords[field] = number
        coordsChanged = true
      }
    }
    if (coordsChanged) {
      if (!pieceChanged) normalized = { ...normalized }
      normalized.pieceCoords = normalizedCoords
      pieceChanged = true
    }
  }

  return pieceChanged ? normalized : value
}

const getMalformedPiece = (value: unknown): DroppedBoardPiece => {
  const malformed: DroppedBoardPiece = { reason: 'malformed' }
  if (typeof value !== 'object' || value === null) return malformed

  const piece = value as Record<string, unknown>
  if (typeof piece.uid === 'string') malformed.uid = piece.uid
  if (typeof piece.inventoryID === 'string')
    malformed.inventoryID = piece.inventoryID
  return malformed
}

const normalizePieceArray = (pieces: unknown[]): NormalizedBoardPieces => {
  const normalized: BoardPiece[] = []
  const usedUIDs = new Set<string>()
  const droppedPieces: DroppedBoardPiece[] = []

  for (const value of pieces) {
    const normalizedValue = normalizeNumericStrings(value)
    if (!isSaneBoardPiece(normalizedValue)) {
      droppedPieces.push(getMalformedPiece(value))
      continue
    }

    const existingUID = normalizedValue.uid
    let uid: string
    if (
      typeof existingUID === 'string' &&
      existingUID.trim() !== '' &&
      !usedUIDs.has(existingUID)
    ) {
      uid = existingUID
      normalized.push(normalizedValue as BoardPiece)
    } else {
      do {
        uid = nanoid(10)
      } while (usedUIDs.has(uid))
      normalized.push({ ...normalizedValue, uid })
    }
    usedUIDs.add(uid)
  }

  const boardPieces =
    normalized.length === pieces.length &&
    normalized.every((piece, index) => piece === pieces[index])
      ? (pieces as BoardPiece[])
      : normalized
  return { boardPieces, droppedPieces }
}

/**
 * Normalize BoardPieces to an array of BoardPiece objects.
 * Supports legacy object format (version 0), legacy string[] format, and new BoardPiece[] format.
 */
export function normalizeBoardPiecesWithDropped(
  boardPieces: unknown,
): NormalizedBoardPieces {
  if (Array.isArray(boardPieces)) {
    if (boardPieces.every((piece) => typeof piece === 'string')) {
      return normalizePieceArray(inflateBoardPiecesFromIds(boardPieces))
    }
    return normalizePieceArray(boardPieces)
  }

  // Legacy object format: { [pieceID: string]: string }
  if (typeof boardPieces === 'object' && boardPieces !== null) {
    return normalizePieceArray(
      inflateBoardPiecesFromIds(Object.keys(boardPieces)),
    )
  }
  return { boardPieces: [], droppedPieces: [] }
}

export function normalizeBoardPieces(boardPieces: unknown): BoardPiece[] {
  return normalizeBoardPiecesWithDropped(boardPieces).boardPieces
}

/**
 * Split loaded pieces into the ones this app version knows and the ones it
 * does not (e.g. a map made in a newer version). Unknown pieces never enter
 * the app; the caller reports `droppedPieces` to the user instead.
 */
export function dropUnknownBoardPieces<
  T extends Pick<BoardPiece, 'inventoryID'> & Partial<Pick<BoardPiece, 'uid'>>,
>(
  boardPieces: T[],
): {
  boardPieces: T[]
  droppedPieces: DroppedBoardPiece[]
} {
  const known: T[] = []
  const droppedPieces: DroppedBoardPiece[] = []
  for (const bp of boardPieces) {
    if (bp?.inventoryID && piecesSoFar[bp.inventoryID]) {
      known.push(bp)
    } else {
      const droppedPiece: DroppedBoardPiece = {
        inventoryID: bp?.inventoryID,
        reason: 'unknown',
      }
      if (bp?.uid !== undefined) droppedPiece.uid = bp.uid
      droppedPieces.push(droppedPiece)
    }
  }
  return { boardPieces: known, droppedPieces }
}

/** One user-facing warning for a load that dropped pieces, or null if none were. */
export function getDroppedPiecesWarning(
  droppedPieces: DroppedBoardPiece[],
): string | null {
  if (!droppedPieces.length) return null
  const unknownPieces = droppedPieces.filter(
    (piece) => piece.reason === 'unknown',
  )
  const malformedCount = droppedPieces.filter(
    (piece) => piece.reason === 'malformed',
  ).length
  const tooFarCount = droppedPieces.filter(
    (piece) => piece.reason === 'too-far',
  ).length
  const coordinateLimitCount = droppedPieces.filter(
    (piece) => piece.reason === 'coordinate-limit',
  ).length
  const duplicateCount = droppedPieces.filter(
    (piece) => piece.reason === 'duplicate',
  ).length
  const details: string[] = []

  if (unknownPieces.length) {
    const ids = [
      ...new Set(unknownPieces.map((piece) => String(piece.inventoryID))),
    ]
    const count = unknownPieces.length
    details.push(
      `${count} unknown piece${count === 1 ? '' : 's'} (${ids.join(', ')})`,
    )
  }
  if (malformedCount) {
    details.push(
      `${malformedCount} malformed piece${malformedCount === 1 ? '' : 's'}`,
    )
  }

  const updateMessage = unknownPieces.length
    ? ' Updating the app may let you load unknown pieces.'
    : ''
  const tooFarVerb = tooFarCount === 1 ? 'was' : 'were'
  const tooFarMessage = tooFarCount
    ? ` ${tooFarCount} piece${tooFarCount === 1 ? '' : 's'} ${tooFarVerb} too far from the map and ${tooFarVerb} left out.`
    : ''
  const droppedMessage = details.length
    ? `Skipped ${details.join(' and ')}.${updateMessage}`
    : ''
  const duplicateMessage = duplicateCount
    ? `Removed ${duplicateCount} duplicate piece${duplicateCount === 1 ? '' : 's'} stacked on top of others.`
    : ''
  const coordinateLimitMessage = coordinateLimitCount
    ? `Skipped ${coordinateLimitCount} piece${coordinateLimitCount === 1 ? '' : 's'} beyond the safe coordinate limit for infinite maps.`
    : ''
  return [
    droppedMessage,
    duplicateMessage,
    tooFarMessage,
    coordinateLimitMessage,
  ]
    .filter(Boolean)
    .join(' ')
    .trim()
}

import { isConnectedShipPair } from '../shipConnections'
/**
 * Unified cells: the coordinate-only conflict rule.
 *
 * Pieces occupy cells over ranges of levels:
 * - a hex cell, the hex interior (`hex:q,r,s`);
 * - an edge cell, a HexEdgeId;
 * - a node cell, a HexNodeId.
 *
 * Two pieces conflict when they occupy the same cell at an overlapping level.
 * A cell may instead only block land placement; it does not occupy a hex's
 * center cell. Which cells a piece occupies comes from pieceCellDeclarations
 * (pieceFeatures.ts):
 * undeclared pieces fill the hex cell, 6 edges and 6 nodes of every hex they
 * write, so between two of them this rule is the old "one owner per hex"
 * rule, which addPiece still applies through boardHexes. This module handles
 * conflicts involving edge/node pieces, cell footprints, Laur add-ons, and
 * ships. In a ship comparison, a whole-hex piece presents only its hex cell;
 * cell pieces present their declared cells.
 *
 * Levels are half-open intervals [bottom, top) in level units, where 0 is the
 * table surface. A boardHex at altitude `a` fills [a - 1, a): a land tile
 * placed on the table is the hex at altitude 1 and fills [0, 1). A piece
 * placed at altitude A stands on level A + 1 (a ship on the full level,
 * getShipPlacementAltitude), so a footprint entry `n` (levels 1..n) fills
 * [A, A + n).
 *
 * Attached pieces (ladders, rope ladders, battlements, road walls) declare
 * `blocked-hexes`: hex cells only, each over its own levels, and against land
 * only. The bottom can be half a level up where a fluid tile fits: against
 * these pieces a fluid tile fills only the lower half of its level,
 * [a - 1, a - 0.5) for a hex at altitude `a`. Every other pair still compares
 * whole levels.
 *
 * Weight, balance and counterweight are out of scope: this is coordinates
 * only.
 */
import { isDraft } from 'immer'
import {
  type ReportConflict,
  intersectConflictContact,
} from '../conflictContact'
import type {
  BoardHex,
  BoardHexes,
  BoardPiece,
  BoardPieces,
  CubeCoordinate,
} from '../../types'
import { HexTerrain, Pieces } from '../../types'
import {
  getShipPlacementAltitude,
  isFluidTerrainHex,
  isLaurWallAddonPieceID,
  isSettledOnFluid,
  isShipPieceID,
  isSolidTerrainHex,
} from '../../utils/board-utils'
import {
  hexUtilsAdd,
  hexUtilsRotateAroundOrigin_000,
} from '../../utils/hex-utils'
import {
  getPillarPorts,
  getPortPillar,
  getPortAddonEnds,
  isSamePortFamily,
} from '../portPieces'
import { getLaurAddonFootprint } from '../laurAddonFootprints'
import { piecesSoFar } from '../pieces'
import getPieceTemplateCoords from '../rotationTransforms'
import { getShipDeckHexIDs } from '../shipDeck'
import {
  getObstructedLevelOffsets,
  type ObstructionEntry,
  openBaseHexTemplates,
  verticalObstructionTemplates,
} from '../vertical-obstruction-templates'
import { SHIP_NOTCH_OFFSETS } from '../tileTemplates'
import {
  type HexEdgeId,
  type HexNodeId,
  edgesForHex,
  hexesForEdge,
  hexesForNode,
  nodesForHex,
} from './edgesAndNodes'
import {
  type BlockedLevels,
  type HexCellId,
  pieceCellDeclarations,
} from './pieceFeatures'

export type PieceCellId = HexCellId | HexEdgeId | HexNodeId

export type FilledCell = {
  cell: PieceCellId
  /** First level filled (inclusive), in level units above the table. */
  bottom: number
  /** Level the cell is filled up to (exclusive). */
  top: number
  /** The hex of a hex cell, or the 2 (edge) or 3 (node) hexes it borders. */
  hexes: readonly CubeCoordinate[]
  /** This cell blocks land placement without filling the hex center. */
  isBlocking?: boolean
  /**
   * A ship's hull reaches over this hex without covering it. A figure can
   * stand on the land here, so start zones and glyphs fit; nothing else does.
   */
  isOverhang?: boolean
}

type CellPiece = {
  inventoryID: string
  pieceCoords: CubeCoordinate
  rotation: number
  altitude: number
}

export function getPieceCellDeclaration(inventoryID: string) {
  return pieceCellDeclarations[inventoryID]
}

/** Pieces that stand between hexes (on edges and nodes), not in them. */
export function isEdgeNodePieceID(inventoryID: string | undefined) {
  const fills =
    inventoryID === undefined
      ? undefined
      : pieceCellDeclarations[inventoryID]?.fills
  return fills === 'edges-and-nodes' || fills === 'laur-addon'
}

/**
 * Pieces that own their hexes like any other but present derived cells
 * (hex cells, and only the edges and nodes they reach) to the walls.
 */
export function isFootprintPieceID(inventoryID: string | undefined) {
  return (
    inventoryID !== undefined &&
    pieceCellDeclarations[inventoryID]?.fills === 'footprint'
  )
}

/** Pieces with a derived cell footprint: walls, Laur add-ons and ships. */
export function hasCellFootprint(inventoryID: string | undefined) {
  return isEdgeNodePieceID(inventoryID) || isFootprintPieceID(inventoryID)
}

/** Pieces whose base fills only the hex center. */
export function isHexCenterPieceID(inventoryID: string | undefined) {
  return (
    inventoryID !== undefined &&
    pieceCellDeclarations[inventoryID]?.fills === 'hex-center'
  )
}

/**
 * Pieces that hang on land beside them and block land over their own levels:
 * ladders, rope ladders, battlements and road walls.
 */
export function isBlockedHexesPieceID(inventoryID: string | undefined) {
  return (
    inventoryID !== undefined &&
    pieceCellDeclarations[inventoryID]?.fills === 'blocked-hexes'
  )
}

/**
 * Blocked-hexes pieces that also own their hex like an obstacle (the Laur
 * palms and underbrush). Unlike an attached piece they keep every default
 * conflict: with glyphs, walls and other obstacles.
 */
function ownsItsHex(inventoryID: string | undefined) {
  const declaration =
    inventoryID === undefined ? undefined : pieceCellDeclarations[inventoryID]
  return declaration?.fills === 'blocked-hexes' && declaration.ownsHex === true
}

/** Shown for a piece that getIsBelowTable reports. */
export const HANGS_INTO_TABLE_MESSAGE = 'Hangs into the table'

/**
 * Whether the piece reaches below the table. It may still be placed (it can
 * hang off the table's edge), but it counts as a conflict with the table. Only
 * for pieces that declare `stopsAtTable`.
 */
export function getIsBelowTable(piece: CellPiece): boolean {
  const declaration = pieceCellDeclarations[piece.inventoryID]
  if (declaration?.fills !== 'blocked-hexes' || !declaration.stopsAtTable) {
    return false
  }
  // Whole levels: the half level kept free for a fluid does not count.
  return getPieceFootprintCells(piece).some(
    ({ bottom }) => Math.floor(bottom) < 0,
  )
}

type CellKind = 'hex' | 'edge' | 'node'
const SCALE: Record<CellKind, number> = { hex: 1, edge: 2, node: 3 }

type RelativeCell = {
  kind: CellKind
  coords: CubeCoordinate
  entry: ObstructionEntry | BlockedLevels
}

const parsedFootprints = new Map<string, RelativeCell[][]>()

function parseFootprintCell(id: string, entry: RelativeCell['entry']) {
  const match = /^(hex|edge|node):(-?\d+),(-?\d+),(-?\d+)$/.exec(id)
  if (!match) throw new RangeError(`Invalid footprint cell ${id}`)
  return {
    kind: match[1] as CellKind,
    coords: { q: Number(match[2]), r: Number(match[3]), s: Number(match[4]) },
    entry,
  }
}

const normalizeZero = (value: number) => (Object.is(value, -0) ? 0 : value)

/** The footprint at each of the 6 rotations, relative to the origin. */
function getRotatedFootprints(inventoryID: string) {
  const cached = parsedFootprints.get(inventoryID)
  if (cached) return cached
  const declaration = pieceCellDeclarations[inventoryID]
  if (
    declaration?.fills !== 'edges-and-nodes' &&
    declaration?.fills !== 'footprint' &&
    declaration?.fills !== 'blocked-hexes'
  ) {
    return undefined
  }
  const base = Object.entries<RelativeCell['entry'] | undefined>(
    declaration.footprint,
  ).flatMap(([id, entry]) => (entry ? [parseFootprintCell(id, entry)] : []))
  // Hex, edge and node ids are cube coordinates scaled by 1, 2 and 3, so
  // they rotate around the origin exactly like the tile templates do.
  const rotated = Array.from({ length: 6 }, (_, rotation) =>
    base.map((cell) => ({
      ...cell,
      coords: hexUtilsRotateAroundOrigin_000(cell.coords, rotation),
    })),
  )
  parsedFootprints.set(inventoryID, rotated)
  return rotated
}

// Board pieces are reused across replays and previews; the signature guards
// against a piece object edited in place.
const cellsByPiece = new WeakMap<
  object,
  { signature: string; cells: FilledCell[] }
>()
const pieceSignature = (piece: CellPiece) =>
  `${piece.inventoryID}|${piece.pieceCoords.q},${piece.pieceCoords.r},${piece.pieceCoords.s}|${piece.rotation}|${piece.altitude}`

/**
 * The cells a piece with a cell footprint (wall, ship or attached piece) fills, absolute,
 * with their level ranges. Empty for any other piece, or a rotation that is
 * not a whole step.
 */
export function getPieceFootprintCells(
  piece: CellPiece,
  boardHexes?: BoardHexes,
  boardPieces: BoardPieces = [],
): FilledCell[] {
  const seatedOnFluid =
    boardHexes !== undefined &&
    isPieceSeatedOnFluid(piece, boardHexes, boardPieces)
  const signature = `${pieceSignature(piece)}|fluidSeat:${seatedOnFluid}`
  const cached = cellsByPiece.get(piece)
  if (cached?.signature === signature) return cached.cells
  if (isHexCenterPieceID(piece.inventoryID)) {
    const cells: FilledCell[] = [
      {
        cell: hexCellOf(piece.pieceCoords) as PieceCellId,
        bottom: piece.altitude,
        top: piece.altitude + 1,
        // A copy: these cells outlive the piece they are cached for, and an
        // Immer draft's own coordinates can't be read after its update.
        hexes: [{ ...piece.pieceCoords }],
      },
    ]
    cellsByPiece.set(piece, { signature, cells })
    return cells
  }
  if (pieceCellDeclarations[piece.inventoryID]?.fills === 'laur-addon') {
    const footprint = getLaurAddonFootprint({
      inventoryID: piece.inventoryID,
      anchor: piece.pieceCoords,
      altitude: piece.altitude,
      rotation: piece.rotation,
    })
    const cells = footprint
      ? [
          footprint.featureId,
          ...footprint.blockedHexes.map(
            ({ q, r, s }) => `hex:${q},${r},${s}` as PieceCellId,
          ),
        ].map((cell) => ({
          cell,
          bottom: footprint.altitude,
          top: footprint.altitude + footprint.heightInLevels,
          hexes: hexesTouchingCell(cell),
          ...(cell.startsWith('hex:') ? { isBlocking: true } : {}),
        }))
      : []
    cellsByPiece.set(piece, { signature, cells })
    return cells
  }
  const footprints = getRotatedFootprints(piece.inventoryID)
  // A half-step piece declares its footprint at rotation 0.5.
  const declaration = pieceCellDeclarations[piece.inventoryID]
  const rotationOffset =
    declaration?.fills === 'edges-and-nodes'
      ? (declaration.rotationOffset ?? 0)
      : 0
  const rotation = (((piece.rotation - rotationOffset) % 6) + 6) % 6
  if (!footprints || !Number.isInteger(rotation)) return []
  const { q, r, s } = piece.pieceCoords
  // Ships sit on the full level even over a half-level fluid cap.
  const base = isShipPieceID(piece.inventoryID)
    ? getShipPlacementAltitude(piece.altitude)
    : piece.altitude
  const cells: FilledCell[] = footprints[rotation].map(
    ({ kind, coords, entry }) => {
      const scale = SCALE[kind]
      const offsets = getObstructedLevelOffsets(entry)
      const cell =
        `${kind}:${normalizeZero(scale * q + coords.q)},${normalizeZero(
          scale * r + coords.r,
        )},${normalizeZero(scale * s + coords.s)}` as PieceCellId
      // Seated on fluid, the piece sits half a level lower. The land it holds is
      // a whole level lower, so the space above that land starts there. A seat
      // on double-stacked fluid (a half-level altitude) is not covered by this.
      const isOverHeldLand =
        typeof entry !== 'number' &&
        'overHeldLand' in entry &&
        Number.isInteger(piece.altitude)
      const topOffset = seatedOnFluid ? -0.5 : 0
      const bottomOffset = seatedOnFluid && isOverHeldLand ? -1 : topOffset
      return {
        cell,
        bottom:
          base +
          bottomOffset +
          Math.min(...offsets) +
          (typeof entry !== 'number' && 'fluidFits' in entry ? 0.5 : 0),
        top: base + topOffset + Math.max(...offsets) + 1,
        hexes: hexesTouchingCell(cell),
      }
    },
  )
  if (isShipPieceID(piece.inventoryID)) {
    const notchEntries = verticalObstructionTemplates[piece.inventoryID]?.slice(
      -SHIP_NOTCH_OFFSETS.length,
    )
    if (notchEntries?.length === SHIP_NOTCH_OFFSETS.length) {
      for (const [index, offset] of SHIP_NOTCH_OFFSETS.entries()) {
        const coords = hexUtilsAdd(
          piece.pieceCoords,
          hexUtilsRotateAroundOrigin_000(offset, rotation),
        )
        const offsets = getObstructedLevelOffsets(notchEntries[index])
        const cell = `hex:${normalizeZero(coords.q)},${normalizeZero(
          coords.r,
        )},${normalizeZero(coords.s)}` as PieceCellId
        cells.push({
          cell,
          bottom: base + Math.min(...offsets),
          top: base + Math.max(...offsets) + 1,
          hexes: [coords],
          isOverhang: true,
        })
      }
    }
  }
  cellsByPiece.set(piece, { signature, cells })
  return cells
}

/** The hex of a hex cell, or the hexes whose edge or corner a cell is. */
export function hexesTouchingCell(cell: PieceCellId): CubeCoordinate[] {
  if (cell.startsWith('hex:')) {
    const [q, r, s] = cell.slice(4).split(',').map(Number)
    return [{ q, r, s }]
  }
  return cell.startsWith('edge:')
    ? hexesForEdge(cell as HexEdgeId)
    : hexesForNode(cell as HexNodeId)
}

function getLaurAddonCells(piece: CellPiece): FilledCell[] {
  const footprint = getLaurAddonFootprint({
    inventoryID: piece.inventoryID,
    anchor: piece.pieceCoords,
    altitude: piece.altitude,
    rotation: piece.rotation,
  })
  if (!footprint) return []
  const { altitude, heightInLevels } = footprint
  const range = { bottom: altitude, top: altitude + heightInLevels }
  return [
    {
      ...range,
      cell: footprint.featureId,
      hexes: hexesTouchingCell(footprint.featureId),
    },
    ...footprint.blockedHexes.map((hex) => ({
      ...range,
      cell: `hex:${hex.q},${hex.r},${hex.s}` as PieceCellId,
      hexes: [hex],
      isBlocking: true,
    })),
  ]
}

/** Every hex an edges-and-nodes piece touches: the columns it can conflict in. */
export function getEdgeNodePieceColumns(piece: CellPiece): CubeCoordinate[] {
  if (!isEdgeNodePieceID(piece.inventoryID)) return []
  const columns = new Map<string, CubeCoordinate>()
  for (const { hexes } of getPieceFootprintCells(piece)) {
    for (const hex of hexes) {
      columns.set(`${hex.q},${hex.r},${hex.s}`, hex)
    }
  }
  return [...columns.values()]
}

function getBoardHexCells(
  hex: BoardHex,
  piece: CellPiece,
  boardPieces: BoardPieces,
): PieceCellId[] {
  if (!hex.boardPieceUID || hasCellFootprint(hex.inventoryID)) return []
  if (
    pieceCellDeclarations[piece.inventoryID]?.fills === 'laur-addon' &&
    getPortPillar(hex.inventoryID)?.family === 'laur'
  ) {
    return []
  }
  const coords = { q: hex.q, r: hex.r, s: hex.s }
  const occupantID =
    boardPieces.find(({ uid }) => uid === hex.boardPieceUID)?.inventoryID ??
    hex.inventoryID
  if (
    pieceCellDeclarations[piece.inventoryID]?.fills === 'laur-addon' &&
    isSupportedLaurAddonEndGround(piece, coords, occupantID, boardPieces)
  ) {
    return []
  }
  const hexCell = `hex:${hex.q},${hex.r},${hex.s}` as PieceCellId
  if (isHexCenterPieceID(hex.inventoryID)) return [hexCell]
  return [hexCell, ...edgesForHex(coords), ...nodesForHex(coords)]
}

function isGlyphPieceID(inventoryID: string) {
  const terrain = piecesSoFar[inventoryID]?.terrain
  return (
    terrain === HexTerrain.glyphPower || terrain === HexTerrain.glyphTreasure
  )
}

/**
 * Find pieces that overlap center-only cells. Overlay cells sit above their
 * supporting surface, so the support hex itself does not overlap them.
 */
export function findCenterCellConflicts({
  cells,
  uid,
  boardHexes,
  boardPieces,
  fitsUnderOverhang = true,
  reportConflict,
}: {
  cells: FilledCell[]
  uid: string
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  /** False for a real piece in the hex center, such as a cannon. */
  fitsUnderOverhang?: boolean
  reportConflict?: ReportConflict
}) {
  const conflicts = new Set<string>()
  const indexed = getEdgeNodeIndex(boardPieces).byCell
  const pieceByUID = new Map(boardPieces.map((piece) => [piece.uid, piece]))

  for (const cell of cells) {
    if (!cell.cell.startsWith('hex:')) continue
    const [q, r, s] = cell.cell.slice(4).split(',').map(Number)
    const coords = { q, r, s }
    const floorHex = boardHexes[hexKey(coords, cell.bottom)]
    const floorPiece = floorHex?.isVerticalClearanceHex
      ? boardPieces.find(({ uid }) => uid === floorHex.boardPieceUID)
      : undefined
    const floorDefinition = floorHex
      ? piecesSoFar[floorHex.inventoryID]
      : undefined
    const openBaseHexes = floorHex
      ? openBaseHexTemplates[floorHex.inventoryID]
      : undefined
    const floorFootprint =
      floorPiece && floorDefinition && openBaseHexes
        ? getPieceTemplateCoords({
            clickedHex: floorPiece.pieceCoords,
            rotation: floorPiece.rotation,
            template: floorDefinition.template,
            isVsTile: false,
          })
        : []
    const openFloorUID =
      floorHex?.isVerticalClearanceHex &&
      floorPiece &&
      floorHex.altitude === cell.bottom &&
      floorHex.altitude === floorPiece.altitude + 1 &&
      openBaseHexes?.some(
        (index) =>
          floorFootprint[index]?.q === coords.q &&
          floorFootprint[index]?.r === coords.r &&
          floorFootprint[index]?.s === coords.s,
      )
        ? floorPiece.uid
        : undefined
    for (const other of indexed.get(cell.cell) ?? []) {
      if (
        other.uid !== uid &&
        !other.isBlocking &&
        !(other.isOverhang && fitsUnderOverhang) &&
        overlaps(cell.bottom, cell.top, other)
      ) {
        conflicts.add(other.uid)
        reportConflict?.(uid, other.uid, intersectConflictContact(cell, other))
      }
    }

    for (
      let altitude = cell.bottom + 0.5;
      altitude < cell.top + 1;
      altitude += 0.5
    ) {
      const hex = boardHexes[hexKey(coords, altitude)]
      if (
        !hex?.boardPieceUID ||
        hex.boardPieceUID === uid ||
        hex.boardPieceUID === openFloorUID
      ) {
        continue
      }
      const inventoryID =
        pieceByUID.get(hex.boardPieceUID)?.inventoryID ?? hex.inventoryID
      if (
        hasCellFootprint(inventoryID) ||
        (isBlockedHexesPieceID(inventoryID) && !ownsItsHex(inventoryID)) ||
        isHexCenterPieceID(inventoryID)
      ) {
        continue
      }
      if (overlaps(altitude - 1, altitude, cell)) {
        conflicts.add(hex.boardPieceUID)
        reportConflict?.(
          uid,
          hex.boardPieceUID,
          intersectConflictContact(cell, {
            bottom: altitude - 1,
            top: altitude,
          }),
        )
      }
    }
  }
  return [...conflicts]
}

function isSupportedLaurAddonEndGround(
  addon: CellPiece,
  coords: CubeCoordinate,
  inventoryID: string,
  boardPieces: BoardPieces,
) {
  if (pieceCellDeclarations[addon.inventoryID]?.fills !== 'laur-addon') {
    return false
  }
  const footprint = getLaurAddonFootprint({
    inventoryID: addon.inventoryID,
    anchor: addon.pieceCoords,
    altitude: addon.altitude,
    rotation: addon.rotation,
  })
  if (
    !footprint?.endHexes.some(
      (end) => end.q === coords.q && end.r === coords.r && end.s === coords.s,
    )
  ) {
    return false
  }
  return (
    Boolean(piecesSoFar[inventoryID]?.isHexTerrainPiece) &&
    boardPieces.some(
      (pillar) =>
        getPortPillar(pillar.inventoryID)?.family === 'laur' &&
        pillar.pieceCoords.q === coords.q &&
        pillar.pieceCoords.r === coords.r &&
        pillar.pieceCoords.s === coords.s &&
        pillar.altitude >= footprint.altitude &&
        pillar.altitude < footprint.altitude + footprint.heightInLevels,
    )
  )
}

const overlaps = (bottom: number, top: number, other: FilledCell) =>
  bottom < other.top && other.bottom < top

type IndexedCell = FilledCell & {
  uid: string
  /** An edges-and-nodes piece, not a footprint piece. */
  isWall: boolean
  piece: CellPiece
}

/**
 * A port add-on (the Deflector Shield) shares its end vertex with the pillar
 * (a pylon) it clips into: that is support, not a conflict. Exempt exactly
 * that: same family and altitude, the cell is one of the pillar's ports, and
 * an end of the add-on clips into that port of that pillar.
 */
function isPluggedPort(first: CellPiece, second: CellPiece, cell: string) {
  const [addon, pillar] = isSamePortFamily(
    first.inventoryID,
    second.inventoryID,
  )
    ? [first, second]
    : [second, first]
  if (
    !isSamePortFamily(addon.inventoryID, pillar.inventoryID) ||
    addon.altitude !== pillar.altitude
  ) {
    return false
  }
  const { q, r, s } = pillar.pieceCoords
  const pillarPorts = getPillarPorts(pillar.inventoryID, pillar.rotation)
  return (
    getPortAddonEnds(addon)?.some(
      (end) =>
        end.featureId === cell &&
        end.coords.q === q &&
        end.coords.r === r &&
        end.coords.s === s &&
        pillarPorts.includes(end.rotation),
    ) ?? false
  )
}

function preservesLaurAddonRules(first: CellPiece, second: CellPiece) {
  const firstIsLaurAddon =
    pieceCellDeclarations[first.inventoryID]?.fills === 'laur-addon'
  const secondIsLaurAddon =
    pieceCellDeclarations[second.inventoryID]?.fills === 'laur-addon'
  if (!firstIsLaurAddon && !secondIsLaurAddon) return false
  if (firstIsLaurAddon && secondIsLaurAddon) return true
  const pillar = getPortPillar((firstIsLaurAddon ? second : first).inventoryID)
  return pillar?.family === 'laur'
}

const columnKey = ({ q, r }: CubeCoordinate) => `${q},${r}`

// genBoardHexID, with the (often half-level) altitude formatted once.
const altitudeStrings = new Map<number, string>()
function hexKey({ q, r }: CubeCoordinate, altitude: number) {
  let text = altitudeStrings.get(altitude)
  if (text === undefined) {
    text = String(altitude)
    altitudeStrings.set(altitude, text)
  }
  return `${text}~${q}~${r}`
}

export function isPieceSeatedOnFluid(
  piece: CellPiece,
  boardHexes: BoardHexes,
  boardPieces: BoardPieces = [],
): boolean {
  const declaration = pieceCellDeclarations[piece.inventoryID]
  if (
    declaration?.fills !== 'blocked-hexes' ||
    !declaration.seatsHalfLevelOnFluid ||
    !Number.isInteger(piece.rotation)
  ) {
    return false
  }
  const footprint = declaration.seatsHalfLevelOnFluid.map((id) =>
    hexUtilsAdd(
      piece.pieceCoords,
      hexUtilsRotateAroundOrigin_000(
        parseFootprintCell(id, { from: 1, to: 1 }).coords,
        piece.rotation,
      ),
    ),
  )
  const deckHexes = getShipDeckHexIDs(boardPieces)
  if (
    footprint.some((coords) => deckHexes.has(hexKey(coords, piece.altitude)))
  ) {
    return false
  }
  const landPieces = boardPieces.flatMap((boardPiece) => {
    const definition = piecesSoFar[boardPiece.inventoryID]
    if (
      !definition ||
      (!isSolidTerrainHex(definition.terrain) &&
        !isFluidTerrainHex(definition.terrain)) ||
      boardPiece.altitude +
        (Number.isInteger(boardPiece.altitude) ? 1 : 0.5) !==
        piece.altitude
    ) {
      return []
    }
    return getPieceTemplateCoords({
      clickedHex: boardPiece.pieceCoords,
      rotation: boardPiece.rotation,
      template: definition.template,
      isVsTile: false,
    }).map((coords) => ({
      coords,
      uid: boardPiece.uid,
      terrain: definition.terrain,
    }))
  })
  const underHexes = footprint.flatMap((coords) => {
    const id = hexKey(coords, piece.altitude)
    const supportingLand = landPieces.filter(
      (land) => hexKey(land.coords, piece.altitude) === id,
    )
    const owner = boardHexes[id]
    if (!supportingLand.length) return [owner]
    const landUIDs = new Set(supportingLand.map(({ uid }) => uid))
    return [
      ...supportingLand.map(({ terrain }) => ({ terrain }) as BoardHex),
      ...(owner?.boardPieceUID && !landUIDs.has(owner.boardPieceUID)
        ? [owner]
        : []),
    ]
  })
  return isSettledOnFluid(underHexes)
}

// A piece's cells tagged with its uid, and the columns they touch.
const indexedCellsByPiece = new WeakMap<
  BoardPiece,
  {
    cells: FilledCell[]
    uid: string
    indexed: IndexedCell[]
    columns: string[]
  }
>()
const snapshotCellPiece = (piece: CellPiece): CellPiece => ({
  inventoryID: piece.inventoryID,
  pieceCoords: { ...piece.pieceCoords },
  rotation: piece.rotation,
  altitude: piece.altitude,
})

function getIndexedCells(
  piece: BoardPiece,
  boardHexes?: BoardHexes,
  boardPieces: BoardPieces = [],
) {
  const cells = getPieceFootprintCells(piece, boardHexes, boardPieces)
  const cached = indexedCellsByPiece.get(piece)
  if (cached?.cells === cells && cached.uid === piece.uid) {
    return { cells: cached.indexed, columns: cached.columns }
  }
  const isWall = isEdgeNodePieceID(piece.inventoryID)
  const indexedPiece = snapshotCellPiece(piece)
  const indexed = cells.map((cell) => ({
    ...cell,
    uid: piece.uid,
    isWall,
    piece: indexedPiece,
  }))
  const columns = [
    ...new Set(cells.flatMap((cell) => cell.hexes.map(columnKey))),
  ]
  indexedCellsByPiece.set(piece, { cells, uid: piece.uid, indexed, columns })
  return { cells: indexed, columns }
}

type EdgeNodeIndex = {
  /** The cells of walls, ships, Laur add-ons and center pieces, by cell id. */
  byCell: ReadonlyMap<string, readonly IndexedCell[]>
  /** Every column a wall touches. */
  columns: ReadonlySet<string>
  /** Positions of blocking pieces, in board order, without keeping drafts. */
  blockerPositions: readonly number[]
}

function indexMembership(inventoryID: string) {
  if (isBlockedHexesPieceID(inventoryID)) return 'blocked'
  if (
    hasCellFootprint(inventoryID) ||
    isLaurWallAddonPieceID(inventoryID) ||
    isHexCenterPieceID(inventoryID)
  ) {
    return 'cell'
  }
}

// The index of a board piece list, built once per list. An index is never
// changed after it is built; the length guards against a list pushed to
// after it was indexed. Drafts may change without a new identity or length.
const indexByPieces = new WeakMap<
  BoardPieces,
  { length: number; index: EdgeNodeIndex }
>()

function getEdgeNodeIndex(boardPieces: BoardPieces): EdgeNodeIndex {
  const cacheable = !isDraft(boardPieces)
  const cached = cacheable ? indexByPieces.get(boardPieces) : undefined
  if (cached?.length === boardPieces.length) return cached.index

  const byCell = new Map<string, IndexedCell[]>()
  const columns = new Set<string>()
  const blockerPositions: number[] = []
  for (const [position, piece] of boardPieces.entries()) {
    const membership = indexMembership(piece.inventoryID)
    if (membership === 'blocked') {
      blockerPositions.push(position)
      continue
    }
    if (membership !== 'cell') continue

    const isLaurAddon = isLaurWallAddonPieceID(piece.inventoryID)
    const indexedPiece = snapshotCellPiece(piece)
    const cells = isLaurAddon
      ? getLaurAddonCells(indexedPiece).map((cell) => ({
          ...cell,
          uid: piece.uid,
          isWall: isEdgeNodePieceID(piece.inventoryID),
          piece: indexedPiece,
        }))
      : getIndexedCells(piece).cells
    for (const entry of cells) {
      const entries = byCell.get(entry.cell)
      if (entries) entries.push(entry)
      else byCell.set(entry.cell, [entry])
    }
    if (isEdgeNodePieceID(piece.inventoryID)) {
      for (const column of getIndexedCells(piece).columns) {
        columns.add(column)
      }
    }
  }
  const index = { byCell, columns, blockerPositions }
  if (cacheable) {
    indexByPieces.set(boardPieces, { length: boardPieces.length, index })
  }
  return index
}

/**
 * Let `next` reuse the static index when the caller copied an unchanged
 * `previous` and appended one unindexed piece.
 */
export function shareEdgeNodeIndex(
  previous: BoardPieces,
  next: BoardPieces,
  addedInventoryID: string,
) {
  if (
    next.length !== previous.length + 1 ||
    indexMembership(addedInventoryID) ||
    isDraft(next)
  ) {
    return
  }
  const cached = indexByPieces.get(previous)
  if (cached?.length === previous.length) {
    indexByPieces.set(next, { length: next.length, index: cached.index })
  }
}

/** Two attached pieces conflict only where a declared `stackRise` says so. */
function isAttachedPairConflict(first: CellPiece, second: CellPiece) {
  const declaration = pieceCellDeclarations[first.inventoryID]
  if (
    first.inventoryID !== second.inventoryID ||
    declaration?.fills !== 'blocked-hexes' ||
    declaration.stackRise === undefined
  ) {
    return false
  }
  // Their cells overlap, so a stack can only be in the same hex.
  return !(
    first.rotation === second.rotation &&
    Math.abs(first.altitude - second.altitude) === declaration.stackRise
  )
}

const hexCellOf = ({ q, r, s }: CubeCoordinate) => `hex:${q},${r},${s}`

/** Land: solid and fluid terrain, wall walk included. */
const isLandHex = ({ terrain }: BoardHex) =>
  isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)

/** The levels a land hex fills against an attached piece. */
function getHexLevels({ altitude, terrain }: BoardHex) {
  return {
    bottom: altitude - 1,
    top: isFluidTerrainHex(terrain) ? altitude - 0.5 : altitude,
  }
}

/**
 * The board hexes that can overlap the piece's blocked cells: what
 * findBlockedHexConflicts reads, so a probe of part of a board must hold them.
 */
export function getBlockedHexIDs(
  piece: CellPiece,
  boardHexes?: BoardHexes,
  boardPieces: BoardPieces = [],
): string[] {
  if (!isBlockedHexesPieceID(piece.inventoryID)) return []
  return getPieceFootprintCells(piece, boardHexes, boardPieces).flatMap(
    ({ hexes, bottom, top }) => {
      const ids: string[] = []
      // A hex at altitude a fills at most [a - 1, a).
      for (let altitude = bottom + 0.5; altitude < top + 1; altitude += 0.5) {
        ids.push(hexKey(hexes[0], altitude))
      }
      return ids
    },
  )
}

type BlockedIndex = ReadonlyMap<string, readonly IndexedCell[]>

// Repeated placement probes can reuse blocked cells on immutable snapshots.
// A null entry marks shallow-frozen inputs whose contents can still change.
const blockedBySnapshot = new WeakMap<
  BoardPieces,
  WeakMap<BoardHexes, BlockedIndex | null>
>()

function getBlockedIndex(
  boardPieces: BoardPieces,
  boardHexes: BoardHexes,
  blockerPositions: readonly number[],
): BlockedIndex {
  const byGrid = blockedBySnapshot.get(boardPieces)
  const cached = byGrid?.get(boardHexes)
  if (cached) return cached

  // Even an unindexed append can change a blocker's support. Resolve each
  // blocker against the current grid and complete prefix, in board order.
  const blocked = new Map<string, IndexedCell[]>()
  for (const position of blockerPositions) {
    for (const entry of getIndexedCells(
      boardPieces[position],
      boardHexes,
      boardPieces,
    ).cells) {
      const entries = blocked.get(entry.cell)
      if (entries) entries.push(entry)
      else blocked.set(entry.cell, [entry])
    }
  }
  if (
    cached === undefined &&
    blockerPositions.length > 0 &&
    Object.isFrozen(boardPieces) &&
    Object.isFrozen(boardHexes)
  ) {
    const cache = byGrid ?? new WeakMap()
    const immutable =
      boardPieces.every(
        (piece) => Object.isFrozen(piece) && Object.isFrozen(piece.pieceCoords),
      ) && Object.values(boardHexes).every(Object.isFrozen)
    cache.set(boardHexes, immutable ? blocked : null)
    blockedBySnapshot.set(boardPieces, cache)
  }
  return blocked
}

/**
 * Conflicts between an attached piece (`blocked-hexes`) and the land in the
 * hexes it blocks, and between two ladders that do not plug together.
 * Everything else (obstacles, glyphs, castle pieces, ships) is out of scope
 * here: it conflicts with these pieces only by the rules in addPiece and
 * findCellConflicts. `boardHexes` must hold getBlockedHexIDs.
 */
export function findBlockedHexConflicts({
  piece,
  uid,
  writtenHexes,
  boardHexes,
  boardPieces,
  reportConflict,
}: {
  piece: CellPiece
  uid: string
  writtenHexes: BoardHex[]
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  reportConflict?: ReportConflict
}): string[] {
  const { blockerPositions } = getEdgeNodeIndex(boardPieces)
  const isBlocker = isBlockedHexesPieceID(piece.inventoryID)
  if (!isBlocker && blockerPositions.length === 0) return []

  const blocked = getBlockedIndex(boardPieces, boardHexes, blockerPositions)
  const conflicts = new Set<string>()
  if (isBlocker) {
    const cells = getPieceFootprintCells(piece, boardHexes, boardPieces)
    for (const cell of cells) {
      for (const other of blocked.get(cell.cell) ?? []) {
        if (
          other.uid !== uid &&
          overlaps(cell.bottom, cell.top, other) &&
          isAttachedPairConflict(piece, other.piece)
        ) {
          conflicts.add(other.uid)
          reportConflict?.(
            uid,
            other.uid,
            intersectConflictContact(cell, other),
          )
        }
      }
    }
    for (const id of getBlockedHexIDs(piece, boardHexes, boardPieces)) {
      const hex = boardHexes[id]
      if (!hex?.boardPieceUID || hex.boardPieceUID === uid || !isLandHex(hex)) {
        continue
      }
      const { bottom, top } = getHexLevels(hex)
      const isBlocked = cells.some(
        (cell) => cell.cell === hexCellOf(hex) && overlaps(bottom, top, cell),
      )
      if (isBlocked) {
        conflicts.add(hex.boardPieceUID)
        if (reportConflict) {
          for (const cell of cells) {
            if (cell.cell === hexCellOf(hex) && overlaps(bottom, top, cell)) {
              reportConflict(
                uid,
                hex.boardPieceUID,
                intersectConflictContact(cell, { bottom, top }),
              )
            }
          }
        }
      }
    }
    return [...conflicts]
  }

  if (blocked.size === 0) return []
  for (const hex of writtenHexes) {
    if (!isLandHex(hex)) continue
    const { bottom, top } = getHexLevels(hex)
    for (const attached of blocked.get(hexCellOf(hex)) ?? []) {
      if (attached.uid !== uid && overlaps(bottom, top, attached)) {
        conflicts.add(attached.uid)
        reportConflict?.(
          uid,
          attached.uid,
          intersectConflictContact(attached, { bottom, top }),
        )
      }
    }
  }
  return [...conflicts]
}

/**
 * The pieces that share a cell, at an overlapping level, with a piece that
 * has just been written into `boardHexes` or `boardPieces`. Ordinary
 * whole-hex ownership conflicts remain the responsibility of addPiece.
 *
 * - For an edges-and-nodes piece: the other walls and footprint pieces in
 *   `boardPieces` that share a cell, and the boardHexes (of default pieces)
 *   that touch its cells. `boardHexes` must include the columns of
 *   getEdgeNodePieceColumns.
 * - For ships: all indexed cell pieces, and the hex cells of whole-hex
 *   occupants at their occupied levels.
 * - For any other piece: walls whose cells are edges or nodes of the hexes it
 *   wrote, plus ships sharing a hex cell.
 */
export function findCellConflicts(
  {
    piece,
    uid,
    writtenHexes,
    boardHexes,
    boardPieces,
    reportConflict,
  }: {
    piece: CellPiece
    uid: string
    writtenHexes: BoardHex[]
    boardHexes: BoardHexes
    boardPieces: BoardPieces
    reportConflict?: ReportConflict
  },
  glyphsFollowLand = true,
): string[] {
  const conflicts = new Set<string>()
  if (isHexCenterPieceID(piece.inventoryID)) {
    if (isGlyphPieceID(piece.inventoryID) && !glyphsFollowLand) return []
    const centerConflicts = findCenterCellConflicts({
      cells: getPieceFootprintCells(piece, boardHexes, boardPieces),
      uid,
      boardHexes,
      boardPieces,
      fitsUnderOverhang: isGlyphPieceID(piece.inventoryID),
      reportConflict: glyphsFollowLand
        ? reportConflict
        : reportConflict &&
          ((first, second, contact) => {
            const other = boardPieces.find((piece) => piece.uid === second)
            if (!other || !isGlyphPieceID(other.inventoryID))
              reportConflict(first, second, contact)
          }),
    })
    if (glyphsFollowLand) return centerConflicts
    return centerConflicts.filter((conflictUID) => {
      const conflictedPiece = boardPieces.find(
        ({ uid: boardPieceUID }) => boardPieceUID === conflictUID,
      )
      return !conflictedPiece || !isGlyphPieceID(conflictedPiece.inventoryID)
    })
  }
  if (isFootprintPieceID(piece.inventoryID)) {
    const walls = getEdgeNodeIndex(boardPieces).byCell
    const compareAllCells = isShipPieceID(piece.inventoryID)
    const cells = getPieceFootprintCells(piece, boardHexes, boardPieces)
    for (const cell of cells) {
      for (const wall of walls.get(cell.cell) ?? []) {
        if (
          (wall.isWall ||
            compareAllCells ||
            isShipPieceID(wall.piece.inventoryID) ||
            isLaurWallAddonPieceID(wall.piece.inventoryID)) &&
          wall.uid !== uid &&
          !isConnectedShipPair(piece, wall.piece) &&
          !preservesLaurAddonRules(piece, wall.piece) &&
          !(
            (cell.isBlocking && isHexCenterPieceID(wall.piece.inventoryID)) ||
            (wall.isBlocking && isHexCenterPieceID(piece.inventoryID))
          ) &&
          !(cell.isOverhang && isGlyphPieceID(wall.piece.inventoryID)) &&
          overlaps(cell.bottom, cell.top, wall) &&
          !isPluggedPort(piece, wall.piece, cell.cell)
        ) {
          conflicts.add(wall.uid)
          reportConflict?.(uid, wall.uid, intersectConflictContact(cell, wall))
        }
      }
    }
    if (compareAllCells) {
      const cellsByID = new Map(cells.map((cell) => [cell.cell, cell]))
      for (const cell of cellsByID.values()) {
        if (!cell.cell.startsWith('hex:')) continue
        const [q, r, s] = cell.cell.slice(4).split(',').map(Number)
        const coords = { q, r, s }
        for (
          let altitude = cell.bottom + 0.5;
          altitude < cell.top + 1;
          altitude += 0.5
        ) {
          const hex = boardHexes[hexKey(coords, altitude)]
          if (
            !hex?.boardPieceUID ||
            hex.boardPieceUID === uid ||
            hasCellFootprint(hex.inventoryID)
          ) {
            continue
          }
          if (overlaps(altitude - 1, altitude, cell)) {
            conflicts.add(hex.boardPieceUID)
            reportConflict?.(
              uid,
              hex.boardPieceUID,
              intersectConflictContact(cell, {
                bottom: altitude - 1,
                top: altitude,
              }),
            )
          }
        }
      }
    }
    return [...conflicts]
  }
  if (isEdgeNodePieceID(piece.inventoryID)) {
    const cells = getPieceFootprintCells(piece, boardHexes, boardPieces)
    const others = getEdgeNodeIndex(boardPieces).byCell
    // Each column this piece touches, with the level span of its cells there.
    const columns = new Map<
      string,
      { coords: CubeCoordinate; bottom: number; top: number }
    >()
    for (const cell of cells) {
      for (const other of others.get(cell.cell) ?? []) {
        if (
          other.uid !== uid &&
          !preservesLaurAddonRules(piece, other.piece) &&
          !(
            (cell.isBlocking && isHexCenterPieceID(other.piece.inventoryID)) ||
            (other.isBlocking && isHexCenterPieceID(piece.inventoryID))
          ) &&
          overlaps(cell.bottom, cell.top, other) &&
          !isPluggedPort(piece, other.piece, cell.cell)
        ) {
          conflicts.add(other.uid)
          reportConflict?.(
            uid,
            other.uid,
            intersectConflictContact(cell, other),
          )
        }
      }
      for (const coords of cell.hexes) {
        const key = columnKey(coords)
        const column = columns.get(key)
        if (column) {
          column.bottom = Math.min(column.bottom, cell.bottom)
          column.top = Math.max(column.top, cell.top)
        } else {
          columns.set(key, { coords, bottom: cell.bottom, top: cell.top })
        }
      }
    }
    const cellsByID = new Map(cells.map((cell) => [cell.cell as string, cell]))
    for (const { coords, bottom, top } of columns.values()) {
      // A hex at altitude a fills [a - 1, a), so the hexes that can overlap
      // [bottom, top) sit at altitudes in (bottom, top + 1).
      for (let altitude = bottom + 0.5; altitude < top + 1; altitude += 0.5) {
        const hex = boardHexes[hexKey(coords, altitude)]
        if (!hex?.boardPieceUID || hex.boardPieceUID === uid) continue
        for (const hexCell of getBoardHexCells(hex, piece, boardPieces)) {
          const cell = cellsByID.get(hexCell)
          // A terrain hex touching only a Fortified Wall vertex fits beside
          // the wall. Its edge cells still block both adjoining hexes.
          const terrain = piecesSoFar[hex.inventoryID]?.terrain ?? ''
          const touchesWallVertexOnly =
            piece.inventoryID === Pieces.fortifiedWall &&
            hexCell.startsWith('node:') &&
            (isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain))
          if (
            cell &&
            !touchesWallVertexOnly &&
            overlaps(altitude - 1, altitude, cell)
          ) {
            conflicts.add(hex.boardPieceUID)
            reportConflict?.(
              uid,
              hex.boardPieceUID,
              intersectConflictContact(cell, {
                bottom: altitude - 1,
                top: altitude,
              }),
            )
            if (!reportConflict) break
          }
        }
      }
    }
    return [...conflicts]
  }

  if (writtenHexes.length === 0) return []
  const walls = getEdgeNodeIndex(boardPieces)
  if (walls.byCell.size === 0) return []
  for (const hex of writtenHexes) {
    const hexCell = `hex:${hex.q},${hex.r},${hex.s}`
    for (const ship of walls.byCell.get(hexCell) ?? []) {
      if (
        (isShipPieceID(ship.piece.inventoryID) ||
          isHexCenterPieceID(ship.piece.inventoryID)) &&
        ship.uid !== uid &&
        !(
          isBlockedHexesPieceID(piece.inventoryID) &&
          !ownsItsHex(piece.inventoryID) &&
          isHexCenterPieceID(ship.piece.inventoryID)
        ) &&
        (glyphsFollowLand || !isGlyphPieceID(ship.piece.inventoryID)) &&
        !(
          isGlyphPieceID(ship.piece.inventoryID) &&
          (isSolidTerrainHex(piecesSoFar[piece.inventoryID]?.terrain ?? '') ||
            isFluidTerrainHex(piecesSoFar[piece.inventoryID]?.terrain ?? ''))
        ) &&
        overlaps(hex.altitude - 1, hex.altitude, ship)
      ) {
        conflicts.add(ship.uid)
        reportConflict?.(
          uid,
          ship.uid,
          intersectConflictContact(ship, {
            bottom: hex.altitude - 1,
            top: hex.altitude,
          }),
        )
      }
    }
    if (!isHexCenterPieceID(piece.inventoryID)) {
      if (!walls.columns.has(columnKey(hex))) continue
      for (const cell of getBoardHexCells(hex, piece, boardPieces)) {
        for (const wall of walls.byCell.get(cell) ?? []) {
          if (
            wall.isWall &&
            !(
              wall.piece.inventoryID === Pieces.fortifiedWall &&
              cell.startsWith('node:') &&
              (isSolidTerrainHex(
                piecesSoFar[piece.inventoryID]?.terrain ?? '',
              ) ||
                isFluidTerrainHex(
                  piecesSoFar[piece.inventoryID]?.terrain ?? '',
                ))
            ) &&
            wall.uid !== uid &&
            !preservesLaurAddonRules(piece, wall.piece) &&
            !isSupportedLaurAddonEndGround(
              wall.piece,
              hex,
              piece.inventoryID,
              boardPieces,
            ) &&
            overlaps(hex.altitude - 1, hex.altitude, wall)
          ) {
            conflicts.add(wall.uid)
            reportConflict?.(
              uid,
              wall.uid,
              intersectConflictContact(wall, {
                bottom: hex.altitude - 1,
                top: hex.altitude,
              }),
            )
          }
        }
      }
    }
  }
  return [...conflicts]
}

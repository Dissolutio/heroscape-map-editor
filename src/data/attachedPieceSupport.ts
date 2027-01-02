import type {
  BoardHex,
  BoardPiece,
  BoardPieces,
  CubeCoordinate,
} from '../types'
import { Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { CUBE_SE, CUBE_SW } from '../utils/constants'
import {
  HEX_DIRECTIONS,
  hexUtilsAdd,
  hexUtilsRotateAroundOrigin_000,
} from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'
import { getFortressBannerBattlement } from './fortressBanner'
import { isPieceSeatedOnFluid } from './hexGrid/pieceCells'
import { getPieceEdgeAnchor } from './hexGrid/pieceFeatures'
import {
  getPieceSupport,
  type PieceSupport,
  type PieceSupportBoard,
  type PieceSupportCandidate,
  type PieceSupportOptions,
  type SupportLevelHex,
  type SupportReason,
} from './pieceSupport'

/*
 What holds up ladders, rope ladders, battlements and road walls (physical
 rules). Each one hangs on land beside it, never on what is
 underneath.

 - Land is all solid and fluid terrain, wall walk included. Castle walls and
   castle bases are not land.
 - A land tile saved at altitude `a` fills hex level `a + 1`, so a piece saved
   at `a` looks for land at its own first level, `a + 1`.
 - A road wall seated on fluid is saved at the fluid's own level, and holds
   onto land level with that fluid: level `a`, not `a + 1`.

 These rules feed only the derived amber set. Strict placement still accepts
 these pieces anywhere (see getPieceSupport), so keep them out of addPiece.
*/

/** How many levels one ladder fills, and the altitude step of a stack. */
const LADDER_LEVELS = 2

/**
 * The 5 hexes a road wall interlocks with at rotation 0, in row order. Its
 * footprint is O to O + 3E; the interlocks are the row just south:
 *
 *      O    +E   +2E  +3E
 *   SW   SE   *    *    *
 */
export const ROAD_WALL_INTERLOCK_OFFSETS: readonly CubeCoordinate[] = [
  CUBE_SW,
  CUBE_SE,
  { q: 1, r: 1, s: -2 },
  { q: 2, r: 1, s: -3 },
  { q: 3, r: 1, s: -4 },
]

const ATTACHED_PIECE_IDS: ReadonlySet<string> = new Set([
  Pieces.ladder,
  Pieces.ropeLadder,
  Pieces.battlement,
  Pieces.fortressBanner,
  Pieces.roadWall,
])

/** Ladders, rope ladders, battlements and road walls: held by land beside. */
export const isAttachedPieceID = (inventoryID: string): boolean =>
  ATTACHED_PIECE_IDS.has(inventoryID)

/** Ladders by hex and facing, then by saved altitude. */
export type LadderIndex = Map<string, Map<number, BoardPiece[]>>

const ladderKey = ({ pieceCoords, rotation }: PieceSupportCandidate) =>
  `${pieceCoords.q}~${pieceCoords.r}~${rotation % 6}`

export function buildLadderIndex(boardPieces: BoardPieces): LadderIndex {
  const index: LadderIndex = new Map()
  for (const piece of boardPieces) {
    if (piece.inventoryID !== Pieces.ladder) continue
    const key = ladderKey(piece)
    const column = index.get(key) ?? new Map<number, BoardPiece[]>()
    index.set(key, column)
    const level = column.get(piece.altitude)
    if (level) level.push(piece)
    else column.set(piece.altitude, [piece])
  }
  return index
}

export type AttachedPieceSupportOptions = Pick<
  PieceSupportOptions,
  'isSupportedProvider' | 'onSupportProvider'
> & {
  /** Prebuilt once per board; built here when omitted. */
  ladderIndex?: LadderIndex
}

const ALLOWED_ROTATIONS = [0, 1, 2, 3, 4, 5] as const

const at = (coords: CubeCoordinate, altitude: number): SupportLevelHex => ({
  // + 0 normalizes -0 so coordinates compare and print cleanly
  q: coords.q + 0,
  r: coords.r + 0,
  s: coords.s + 0,
  altitude,
})

/** The two hexes beside a ladder that can hold it, one per level. */
function getLadderInterlocks(ladder: PieceSupportCandidate): SupportLevelHex[] {
  const direction = HEX_DIRECTIONS[ladder.rotation % 6]
  if (!direction) return []
  const beside = hexUtilsAdd(ladder.pieceCoords, direction)
  return Array.from({ length: LADDER_LEVELS }, (_, index) =>
    at(beside, ladder.altitude + 1 + index),
  )
}

/**
 * The ladder and every ladder stacked below or above it, lowest first. Ladders
 * stack only when they face the same way: same hex, same
 * rotation, on touching levels. One that faces another way ends the stack.
 */
function getLadderStack(
  ladder: PieceSupportCandidate,
  index: LadderIndex,
): PieceSupportCandidate[] {
  const column = index.get(ladderKey(ladder))
  const stack: PieceSupportCandidate[] = [ladder]
  for (const step of [-LADDER_LEVELS, LADDER_LEVELS]) {
    let altitude = ladder.altitude + step
    for (let next = column?.get(altitude); next; next = column?.get(altitude)) {
      stack.push(...next)
      altitude += step
    }
  }
  return stack.sort((a, b) => a.altitude - b.altitude)
}

/**
 * Whether land holds a ladder, rope ladder, battlement or road wall, at its
 * saved coordinates, rotation and altitude. Null for every other piece.
 */
export function getAttachedPieceSupport(
  board: PieceSupportBoard,
  candidate: PieceSupportCandidate,
  options: AttachedPieceSupportOptions = {},
): PieceSupport | null {
  const { inventoryID, pieceCoords, altitude } = candidate
  if (!isAttachedPieceID(inventoryID)) return null
  if (!Number.isInteger(candidate.rotation) || candidate.rotation < 0) {
    return {
      supported: false,
      reason: {
        code: 'invalidRotation',
        inventoryID,
        rotation: candidate.rotation,
        allowedRotations: ALLOWED_ROTATIONS,
      },
    }
  }

  const { isSupportedProvider } = options
  const isLand = (hex: BoardHex | undefined) => {
    const uid = hex?.boardPieceUID ?? ''
    const isLand =
      hex !== undefined &&
      !hex.isVerticalClearanceHex &&
      (isSolidTerrainHex(hex.terrain) || isFluidTerrainHex(hex.terrain)) &&
      (!isSupportedProvider || isSupportedProvider(uid))
    if (isLand && uid) options.onSupportProvider?.(uid)
    return isLand
  }
  const isHeldAt = (hex: SupportLevelHex) =>
    isLand(board.boardHexes[genBoardHexID(hex)])
  const unsupported = (reason: SupportReason): PieceSupport => ({
    supported: false,
    reason,
  })

  if (inventoryID === Pieces.ladder) {
    const index = options.ladderIndex ?? buildLadderIndex(board.boardPieces)
    const hexes = getLadderStack(candidate, index).flatMap(getLadderInterlocks)
    return hexes.map(isHeldAt).some(Boolean)
      ? { supported: true }
      : unsupported({ code: 'ladderStackNotAnchored', inventoryID, hexes })
  }

  if (inventoryID === Pieces.roadWall) {
    const isSeatedOnFluid = isPieceSeatedOnFluid(
      candidate,
      board.boardHexes,
      board.boardPieces,
    )
    const interlockLevel = isSeatedOnFluid ? altitude : altitude + 1
    const hexes = ROAD_WALL_INTERLOCK_OFFSETS.map((offset) =>
      at(
        hexUtilsAdd(
          pieceCoords,
          hexUtilsRotateAroundOrigin_000(offset, candidate.rotation % 6),
        ),
        interlockLevel,
      ),
    ).filter((hex) => !isHeldAt(hex))
    return hexes.length === 0
      ? { supported: true }
      : unsupported({ code: 'missingRoadWallInterlocks', inventoryID, hexes })
  }

  if (inventoryID === Pieces.fortressBanner) {
    return getFortressBannerBattlement(candidate, board.boardPieces)
      ? { supported: true }
      : unsupported({
          code: 'missingFortressBannerBattlement',
          inventoryID,
          hexes: [],
        })
  }

  // Battlement: the hex its edge belongs to. Rope ladder: its own hex.
  const anchor = getPieceEdgeAnchor(candidate) ?? pieceCoords
  const hex = at(anchor, altitude + 1)
  return isHeldAt(hex)
    ? { supported: true }
    : unsupported({ code: 'missingLandInterlock', inventoryID, hexes: [hex] })
}

/**
 * The support rule behind the amber flag: the attached-piece rules above, and
 * getPieceSupport for everything else. Not for placement.
 */
export function getDerivedPieceSupport(
  board: PieceSupportBoard,
  candidate: PieceSupportCandidate,
  options: PieceSupportOptions & AttachedPieceSupportOptions = {},
): PieceSupport {
  return (
    getAttachedPieceSupport(board, candidate, options) ??
    getPieceSupport(board, candidate, options)
  )
}

import type { CubeCoordinate } from '../../types'
import { HexTerrain, Pieces } from '../../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../../utils/hex-utils'
import { getLaurAddonFootprint } from '../laurAddonFootprints'
import { getPillarPortFeatures } from '../laurPillarPorts'
import { getPillarPorts, getPortAddonEnds, portFeatureId } from '../portPieces'
import { piecesSoFar } from '../pieces'
import {
  type HexFeatureId,
  type HexEdgeId,
  edgeIdFromHex,
  nodeIdFromHexRotation,
} from './edgesAndNodes'
import { type CellFootprint, pieceFootprints } from './pieceFootprints'

export type PieceFeatureKind = 'edge' | 'node'
export type PieceFeatureId = HexFeatureId
export type HexCellId = `hex:${number},${number},${number}`

type RotationGranularity = 'whole-step' | 'half-step' | 'whole-and-half-step'

type PortProviderDeclaration = {
  portKinds: readonly PieceFeatureKind[]
  anchor: 'pillar-center'
  rotation: RotationGranularity
  source: 'port-provider'
}

type PieceAttachmentDeclaration = {
  featureKinds: readonly PieceFeatureKind[]
  anchor: 'piece-origin' | 'battlement-offset' | 'road-wall-offset'
  rotation: RotationGranularity
  source: 'attachment'
}

type PieceTopologyDeclaration =
  PortProviderDeclaration | PieceAttachmentDeclaration

export const pieceTopologyDeclarations = {
  [Pieces.laurWallSquarePillar]: {
    portKinds: ['edge', 'node'],
    anchor: 'pillar-center',
    rotation: 'whole-step',
    source: 'port-provider',
  },
  [Pieces.laurWallPillarStackable]: {
    portKinds: ['edge', 'node'],
    anchor: 'pillar-center',
    rotation: 'whole-step',
    source: 'port-provider',
  },
  [Pieces.laurWallTrianglePillar]: {
    portKinds: ['edge', 'node'],
    anchor: 'pillar-center',
    rotation: 'whole-and-half-step',
    source: 'port-provider',
  },
  [Pieces.laurWallShort]: {
    featureKinds: ['edge'],
    anchor: 'piece-origin',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.laurWallShortStackable]: {
    featureKinds: ['edge'],
    anchor: 'piece-origin',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.laurWallLong]: {
    featureKinds: ['node'],
    anchor: 'piece-origin',
    rotation: 'half-step',
    source: 'attachment',
  },
  [Pieces.laurWallLongStackable]: {
    featureKinds: ['node'],
    anchor: 'piece-origin',
    rotation: 'half-step',
    source: 'attachment',
  },
  [Pieces.laurWallArch]: {
    featureKinds: ['node'],
    anchor: 'piece-origin',
    rotation: 'half-step',
    source: 'attachment',
  },
  [Pieces.laurWallRuin1]: {
    featureKinds: ['edge', 'node'],
    anchor: 'piece-origin',
    rotation: 'whole-and-half-step',
    source: 'attachment',
  },
  [Pieces.laurWallRuin2]: {
    featureKinds: ['edge', 'node'],
    anchor: 'piece-origin',
    rotation: 'whole-and-half-step',
    source: 'attachment',
  },
  [Pieces.laurWallRuin3]: {
    featureKinds: ['edge', 'node'],
    anchor: 'piece-origin',
    rotation: 'whole-and-half-step',
    source: 'attachment',
  },
  [Pieces.battlement]: {
    featureKinds: ['edge'],
    anchor: 'battlement-offset',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.fortressBanner]: {
    featureKinds: ['edge'],
    anchor: 'battlement-offset',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.roadWall]: {
    featureKinds: ['edge'],
    anchor: 'road-wall-offset',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.ropeLadder]: {
    featureKinds: ['edge'],
    anchor: 'piece-origin',
    rotation: 'whole-step',
    source: 'attachment',
  },
  [Pieces.twoWayPylon]: {
    portKinds: ['node'],
    anchor: 'pillar-center',
    rotation: 'whole-step',
    source: 'port-provider',
  },
  [Pieces.threeWayPylon]: {
    portKinds: ['node'],
    anchor: 'pillar-center',
    rotation: 'whole-step',
    source: 'port-provider',
  },
  [Pieces.deflectorShield]: {
    featureKinds: ['node'],
    anchor: 'piece-origin',
    rotation: 'half-step',
    source: 'attachment',
  },
} as const satisfies Record<string, PieceTopologyDeclaration>

/**
 * Which cells a piece fills, for the cell conflict rule in pieceCells.ts:
 * two pieces conflict when they fill the same cell (a hex interior, an edge or
 * a node) at an overlapping level.
 *
 * A piece that is not listed here uses the default: every hex it writes into
 * boardHexes fills its hex cell plus that hex's 6 edges and 6 nodes, so two
 * undeclared pieces conflict exactly when they claim the same hex.
 *
 * - `hex-center`: the base stays clear of the hex edges (a round disc in the
 *   middle of the hex). The piece fills only its hex cells.
 * - `edges-and-nodes`: the piece stands between hexes. It fills only the
 *   edges and nodes in its footprint, each over its own levels, and no hex
 *   cell. Its boardHexes are kept only for rendering and support, and never
 *   displace another piece (see addPiece).
 * - `laur-addon`: its attachment feature and blocked hexes are derived from
 *   laurAddonFootprints.ts at the placed rotation.
 * - `footprint`: the piece owns its hexes like an undeclared piece, but
 *   against an edges-and-nodes piece it fills only its footprint: hex cells,
 *   and the edges and nodes its model reaches (the ships' hulls).
 *
 * - `blocked-hexes`: the piece hangs on land beside it and blocks land in
 *   whole hexes, each over its own levels (see BlockedLevels). It is land
 *   only: anything else follows the other rules, as if the piece were not
 *   declared. Two `blocked-hexes` pieces conflict only where `stackRise` says
 *   so. Against one of these, a fluid tile fills only the lower half of its
 *   level, as it does physically. This is in addition to any hexes the piece
 *   writes into boardHexes (the ladder), which keep the default rules.
 *
 * For a static footprint, derive its table (scripts/derive-cell-footprints.mjs
 * writes pieceFootprints.ts) and add one entry here. Port pieces derive their
 * cells from portPieces.ts or laurAddonFootprints.ts instead.
 *
 * `rotationOffset: 0.5` declares the footprint at rotation 0.5, for a piece
 * that only takes half-step rotations (the Deflector Shield).
 */
export type PieceCellDeclaration =
  | { fills: 'hex-center' }
  | {
      fills: 'edges-and-nodes'
      footprint: CellFootprint
      rotationOffset?: 0 | 0.5
    }
  | { fills: 'footprint'; footprint: CellFootprint }
  | { fills: 'laur-addon' }
  | {
      fills: 'blocked-hexes'
      footprint: BlockedHexFootprint
      /**
       * Hexes that seat the piece half a level lower when they are fluid. It
       * then interlocks with land level with that fluid (see overHeldLand).
       */
      seatsHalfLevelOnFluid?: readonly HexCellId[]
      /**
       * Two of this piece conflict when they block the same cell, except when
       * they plug together: same hex and rotation, one saved exactly this many
       * levels above the other. Without it, two of them never conflict here.
       */
      stackRise?: number
      /** Reaching below the table is a conflict for this piece. */
      stopsAtTable?: true
      /**
       * The piece also owns its hex like an undeclared obstacle (a palm or
       * brush): the blocked cells only add to the land it blocks. Its other
       * conflicts (obstacles, glyphs, start zones, walls) follow the default
       * rules, which an attached piece skips.
       */
      ownsHex?: true
    }

/**
 * The levels a `blocked-hexes` piece blocks in one hex, `from`..`to`
 * inclusive. Level 1 is the piece's own first level, as in ObstructionEntry;
 * 0 and below are the levels under it. `fluidFits`: the piece's bottom is half
 * a level up, so a fluid tile fits at level `from` but a solid one does not.
 */
export type BlockedLevels = {
  from: number
  to: number
  fluidFits?: true
  /**
   * The hex holds the land the piece interlocks with, just below `from`. When
   * the piece is seated on fluid (`seatsHalfLevelOnFluid`) that land is level
   * with the fluid, so the range starts a whole level lower, not half.
   */
  overHeldLand?: true
}

/** Blocked hexes at rotation 0, relative to the piece's saved coordinates. */
export type BlockedHexFootprint = Readonly<
  Partial<Record<HexCellId, BlockedLevels>>
>

const ORIGIN = { q: 0, r: 0, s: 0 }

/**
 * A port pillar's cells at rotation 0: its hex center and the feature each
 * port faces, over its whole height.
 *
 *   Two-Way Pylon          Three-Way Pylon
 *         N                      N
 *       /   \                  /   \
 *     +       +              +       +
 *     |   O   |              |   O   |
 *     +       +             SW       SE
 *       \   /                  \   /
 *         S                      +
 */
function portPillarFootprint(pieceID: string): CellFootprint {
  const height = piecesSoFar[pieceID]?.height ?? 0
  return Object.fromEntries([
    ['hex:0,0,0', height],
    ...getPillarPorts(pieceID, 0).map((port) => [
      portFeatureId(ORIGIN, port),
      height,
    ]),
  ])
}

/**
 * A long add-on's cells at rotation 0.5, over its whole height: the port
 * vertex of its anchor pillar (A), the edge between the two hexes it passes
 * between, and the facing port vertex of the far pillar (B).
 *
 *       A
 *        *         * vertex (node) cell
 *    1,0  =  0,1   = edge cell, between hexes 1,0,-1 and 0,1,-1
 *          *
 *           B (1,1,-2)
 */
function longAddonFootprint(pieceID: string): CellFootprint {
  const height = piecesSoFar[pieceID]?.height ?? 0
  const ends =
    getPortAddonEnds({
      inventoryID: pieceID,
      pieceCoords: ORIGIN,
      rotation: 0.5,
    }) ?? []
  // The hexes east (direction 0) and south-east (direction 1) of the anchor
  // share the edge the add-on runs along.
  const middleEdge = edgeIdFromHex(HEX_DIRECTIONS[0], 2)
  return Object.fromEntries([
    ...ends.map((end) => [end.featureId, height]),
    [middleEdge, height],
  ])
}

/**
 * The attached pieces' blocked hexes (owner's template maps, 2026-12-16; see
 * src/__tests__/fixtures/physical-templates). O is the saved hex, at
 * rotation 0, where the piece faces east.
 */
const ladderBlocks: BlockedHexFootprint = {
  // Level 3 is the top connectors, where the next ladder plugs in.
  'hex:0,0,0': { from: 1, to: 3 },
}
const ropeLadderBlocks: BlockedHexFootprint = {
  // The hook, on top of the land it holds (level 1).
  'hex:0,0,0': { from: 2, to: 2 },
  // The ladder, hanging 5 levels below that land's level.
  'hex:1,0,-1': { from: -4, to: 2, fluidFits: true },
}
const battlementBlocks: BlockedHexFootprint = {
  // No fluid fits under it.
  'hex:0,0,0': { from: 1, to: 6 },
  // Over the land it holds (level 1).
  'hex:1,0,-1': { from: 2, to: 6 },
}
const fortressBannerBlocks: BlockedHexFootprint = {
  // The banner's 7-level obstruction starts at the battlement's level.
  'hex:0,0,0': { from: 1, to: 7 },
  // It also reaches over the land held by the battlement.
  'hex:1,0,-1': { from: 2, to: 7, overHeldLand: true },
}
/**
 * Road wall: 4 footprint hexes (f, from the origin O), and the 5 land hexes it
 * interlocks with (i), which it blocks from one level up. The hexes past its
 * two ends are free. Seated on fluid at its saved altitude `a`, it blocks f at
 * levels a to a + 4, except fluid at a, and i at levels a + 1 to a + 4, above
 * land at level a.
 *
 *        O   f   f   f
 *      i   i   i   i   i
 */
const roadWallBlocks: BlockedHexFootprint = {
  ...Object.fromEntries(
    [0, 1, 2, 3].map((q) => [
      hexCellId({ q, r: 0, s: -q }),
      { from: 1, to: 4 } as const,
    ]),
  ),
  ...Object.fromEntries(
    [-1, 0, 1, 2, 3].map((q) => [
      hexCellId({ q, r: 1, s: -q - 1 }),
      { from: 2, to: 4, overHeldLand: true } as const,
    ]),
  ),
}

/**
 * The Laur jungle's physical size (owner's templates, 2026-12-17): `levels`
 * is how many levels tall the piece is, `fronds` the levels (counted from the
 * piece's own first level, 1) at which the fronds reach over all six
 * neighboring hexes. These are separate from the piece's name, which is its
 * in-game height; the hexes it writes into boardHexes are unchanged.
 */
function jungleBlocks(levels: number, fronds?: number): BlockedHexFootprint {
  return {
    'hex:0,0,0': { from: 1, to: levels },
    ...(fronds === undefined
      ? {}
      : Object.fromEntries(
          Object.values(HEX_DIRECTIONS).map((direction) => [
            hexCellId(direction),
            { from: fronds, to: levels },
          ]),
        )),
  }
}
const laurPalm13Blocks = jungleBlocks(15, 12)
const laurPalm14Blocks = jungleBlocks(16, 13)
const laurBrushBlocks = jungleBlocks(7)

export const pieceCellDeclarations: Readonly<
  Record<string, PieceCellDeclaration>
> = {
  ...Object.fromEntries(
    Object.values(piecesSoFar)
      .filter(
        (piece) =>
          piece.terrain === HexTerrain.glyphPower ||
          piece.terrain === HexTerrain.glyphTreasure,
      )
      .map(({ id }) => [id, { fills: 'hex-center' as const }]),
  ),
  [Pieces.cannon]: { fills: 'hex-center' },
  [Pieces.fortifiedWall]: {
    fills: 'edges-and-nodes',
    footprint: pieceFootprints[Pieces.fortifiedWall],
  },
  [Pieces.ruins2]: {
    fills: 'edges-and-nodes',
    footprint: pieceFootprints[Pieces.ruins2],
  },
  [Pieces.ruins3]: {
    fills: 'edges-and-nodes',
    footprint: pieceFootprints[Pieces.ruins3],
  },
  [Pieces.laurWallShort]: { fills: 'laur-addon' },
  [Pieces.laurWallShortStackable]: { fills: 'laur-addon' },
  [Pieces.laurWallLong]: { fills: 'laur-addon' },
  [Pieces.laurWallLongStackable]: { fills: 'laur-addon' },
  [Pieces.laurWallArch]: { fills: 'laur-addon' },
  [Pieces.laurWallRuin1]: { fills: 'laur-addon' },
  [Pieces.laurWallRuin2]: { fills: 'laur-addon' },
  [Pieces.laurWallRuin3]: { fills: 'laur-addon' },
  [Pieces.shipWall]: {
    fills: 'footprint',
    footprint: pieceFootprints[Pieces.shipWall],
  },
  [Pieces.shipBow]: {
    fills: 'footprint',
    footprint: pieceFootprints[Pieces.shipBow],
  },
  // Pylons own their hex like any obstacle; against an edges-and-nodes piece
  // they fill their hex center and the vertices their ports face.
  [Pieces.twoWayPylon]: {
    fills: 'footprint',
    footprint: portPillarFootprint(Pieces.twoWayPylon),
  },
  [Pieces.threeWayPylon]: {
    fills: 'footprint',
    footprint: portPillarFootprint(Pieces.threeWayPylon),
  },
  // The shield stands between hexes, from one pylon port to another.
  [Pieces.deflectorShield]: {
    fills: 'edges-and-nodes',
    footprint: longAddonFootprint(Pieces.deflectorShield),
    rotationOffset: 0.5,
  },
  [Pieces.ladder]: {
    fills: 'blocked-hexes',
    footprint: ladderBlocks,
    stackRise: 2,
  },
  [Pieces.ropeLadder]: {
    fills: 'blocked-hexes',
    footprint: ropeLadderBlocks,
    stopsAtTable: true,
  },
  [Pieces.battlement]: { fills: 'blocked-hexes', footprint: battlementBlocks },
  [Pieces.fortressBanner]: {
    fills: 'blocked-hexes',
    footprint: fortressBannerBlocks,
  },
  [Pieces.laurPalm13]: {
    fills: 'blocked-hexes',
    footprint: laurPalm13Blocks,
    ownsHex: true,
  },
  [Pieces.laurPalm14]: {
    fills: 'blocked-hexes',
    footprint: laurPalm14Blocks,
    ownsHex: true,
  },
  [Pieces.laurPalm15]: {
    fills: 'blocked-hexes',
    footprint: laurPalm14Blocks,
    ownsHex: true,
  },
  [Pieces.laurBrush10]: {
    fills: 'blocked-hexes',
    footprint: laurBrushBlocks,
    ownsHex: true,
  },
  [Pieces.swampBrush10]: {
    fills: 'blocked-hexes',
    footprint: laurBrushBlocks,
    ownsHex: true,
  },
  [Pieces.roadWall]: {
    fills: 'blocked-hexes',
    footprint: roadWallBlocks,
    seatsHalfLevelOnFluid: [0, 1, 2, 3].map((q) =>
      hexCellId({ q, r: 0, s: -q }),
    ),
  },
}

type PieceFeatureInput = {
  pieceID: string
  pieceCoords: CubeCoordinate
  rotation: number
  altitude?: number
}

type BoardPieceFeatureInput = {
  inventoryID: string
  pieceCoords: CubeCoordinate
  rotation: number
  altitude?: number
}

export type PieceFeatureResult = {
  featureIds: PieceFeatureId[]
  footprint: {
    endHexIds: HexCellId[]
    blockedHexIds: HexCellId[]
    altitude: number
    heightInLevels: number
  } | null
}

export type PieceEdgeInput = PieceFeatureInput | BoardPieceFeatureInput

const mod6 = (rotation: number) => ((rotation % 6) + 6) % 6

function isAllowedRotation(rotation: number, granularity: RotationGranularity) {
  if (!Number.isFinite(rotation) || !Number.isInteger(rotation * 2)) {
    return false
  }
  if (granularity === 'whole-step') return Number.isInteger(rotation)
  if (granularity === 'half-step') return !Number.isInteger(rotation)
  return true
}

function hexCellId(coords: CubeCoordinate): HexCellId {
  if (
    !Number.isSafeInteger(coords.q) ||
    !Number.isSafeInteger(coords.r) ||
    !Number.isSafeInteger(coords.s) ||
    coords.q + coords.r + coords.s !== 0
  ) {
    throw new RangeError('Expected an integer cube coordinate')
  }
  const normalizeZero = (value: number) => (Object.is(value, -0) ? 0 : value)
  return `hex:${normalizeZero(coords.q)},${normalizeZero(coords.r)},${normalizeZero(coords.s)}`
}

function negativeDirection(rotation: number) {
  const direction = HEX_DIRECTIONS[mod6(rotation)]
  return { q: -direction.q, r: -direction.r, s: -direction.s }
}

function getAttachmentAnchor(
  input: PieceFeatureInput | BoardPieceFeatureInput,
  declaration: PieceAttachmentDeclaration,
) {
  if (declaration.anchor === 'battlement-offset') {
    return hexUtilsAdd(input.pieceCoords, negativeDirection(input.rotation + 3))
  }
  if (declaration.anchor === 'road-wall-offset') {
    return hexUtilsAdd(input.pieceCoords, negativeDirection(input.rotation + 4))
  }
  return input.pieceCoords
}

function getAttachmentDeclaration(
  input: PieceEdgeInput,
): PieceAttachmentDeclaration | undefined {
  const pieceID = 'pieceID' in input ? input.pieceID : input.inventoryID
  const declaration =
    pieceTopologyDeclarations[pieceID as keyof typeof pieceTopologyDeclarations]
  return declaration?.source === 'attachment' ? declaration : undefined
}

export function getPieceEdgeAnchor(
  input: PieceEdgeInput,
): CubeCoordinate | null {
  const declaration = getAttachmentDeclaration(input)
  if (
    !declaration ||
    !declaration.featureKinds.includes('edge') ||
    !Number.isInteger(input.rotation) ||
    !isAllowedRotation(input.rotation, declaration.rotation)
  ) {
    return null
  }
  return getAttachmentAnchor(input, declaration)
}

export function getPieceEdgeId(input: PieceEdgeInput): HexEdgeId | null {
  const declaration = getAttachmentDeclaration(input)
  const anchor = getPieceEdgeAnchor(input)
  if (!declaration || !anchor) return null
  return edgeIdFromHex(
    anchor,
    declaration.anchor === 'battlement-offset'
      ? input.rotation + 3
      : input.rotation,
  )
}

export function getPieceFeatureIds(
  input: PieceFeatureInput | BoardPieceFeatureInput,
): PieceFeatureResult | null {
  const pieceID = 'pieceID' in input ? input.pieceID : input.inventoryID
  const declaration: PieceTopologyDeclaration | undefined =
    pieceTopologyDeclarations[pieceID as keyof typeof pieceTopologyDeclarations]
  if (
    !declaration ||
    !isAllowedRotation(input.rotation, declaration.rotation)
  ) {
    return null
  }

  const featureIds: PieceFeatureId[] = []
  if (declaration.source === 'port-provider') {
    featureIds.push(
      ...getPillarPortFeatures(pieceID, input.pieceCoords, input.rotation).map(
        ({ featureId }) => featureId,
      ),
    )
  } else {
    if (
      declaration.featureKinds.includes('edge') &&
      Number.isInteger(input.rotation)
    ) {
      const edgeId = getPieceEdgeId(input)
      if (edgeId) featureIds.push(edgeId)
    } else if (declaration.featureKinds.includes('node')) {
      featureIds.push(
        nodeIdFromHexRotation(
          getAttachmentAnchor(input, declaration),
          input.rotation,
        ),
      )
    }
  }

  let footprint: PieceFeatureResult['footprint'] = null
  if (piecesSoFar[pieceID]?.terrain === HexTerrain.laurWallAddon) {
    const result = getLaurAddonFootprint({
      inventoryID: pieceID,
      anchor: input.pieceCoords,
      altitude: input.altitude ?? 0,
      rotation: input.rotation,
    })
    if (!result) return null
    footprint = {
      endHexIds: result.endHexes.map(hexCellId),
      blockedHexIds: result.blockedHexes.map(hexCellId),
      altitude: result.altitude,
      heightInLevels: result.heightInLevels,
    }
  }

  return { featureIds, footprint }
}

import { isDraft } from 'immer'
import type {
  BoardHex,
  BoardHexes,
  BoardPieces,
  BoardPiece,
  CubeCoordinate,
  HexMap,
} from '../types'
import { HexTerrain, PiecePrefixes, Pieces } from '../types'
import {
  isBridgingObstaclePieceID,
  isFluidTerrainHex,
  isShipPieceID,
  isSolidTerrainHex,
  isWholeLevelAltitude,
} from '../utils/board-utils'
import { genBoardHexID } from '../utils/map-utils'
import { getTableHex } from './tableHex'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'
import { getPieceFootprintCells } from './hexGrid/pieceCells'
import {
  type PillarPortIndex,
  buildPillarPortIndex,
  getMissingLaurAddonPorts,
  getLaurAddonPillarUIDs,
} from './laurAddonSupport'
import {
  getPortPieceRotations,
  isPortAddonPieceID,
  isPortPillarID,
} from './portPieces'
import { type ShipDeckIndex, buildShipDeckIndex } from './shipDeck'
import { evaluateShipWallSupport } from './shipWallSupport'
import { verticalSupportTemplates } from './vertical-obstruction-templates'
import { getSupportingLaurPillar, isLaurPillarID } from './laurPillarStacking'

export type PieceSupportCandidate = Pick<
  BoardPiece,
  'inventoryID' | 'pieceCoords' | 'rotation' | 'altitude'
> &
  Partial<Pick<BoardPiece, 'uid'>>

/** A hex at a level: `altitude` is the hex's own altitude in boardHexes. */
export type SupportLevelHex = CubeCoordinate & { altitude: number }

export type SupportReason =
  | { code: 'unknownPiece'; inventoryID: string }
  | {
      code: 'invalidRotation'
      inventoryID: string
      rotation: number
      allowedRotations: readonly number[]
    }
  | {
      code: 'noSupportUnderFootprint'
      inventoryID: string
      requirement: SupportRequirement
      hexes: CubeCoordinate[]
    }
  | {
      code: 'missingPortPillar'
      inventoryID: string
      missingPorts: NonNullable<ReturnType<typeof getMissingLaurAddonPorts>>
    }
  | {
      code: 'missingShipWallInterface'
      inventoryID: string
      connectedAtBottom: number
      connectedAtDeck: number
      missingInterfaceHexes: CubeCoordinate[]
    }
  /*
   The codes below come only from getAttachedPieceSupport (the amber pass),
   never from getPieceSupport.
  */
  | {
      /** Rope ladder, battlement: no land at the hex it holds onto. */
      code: 'missingLandInterlock'
      inventoryID: string
      hexes: SupportLevelHex[]
    }
  | {
      /** No ladder in the stack has land at any of these hexes. */
      code: 'ladderStackNotAnchored'
      inventoryID: string
      hexes: SupportLevelHex[]
    }
  | {
      /** The interlocks, out of 5, that have no land. */
      code: 'missingRoadWallInterlocks'
      inventoryID: string
      hexes: SupportLevelHex[]
    }
  | {
      /** The banner's matching battlement is absent. */
      code: 'missingFortressBannerBattlement'
      inventoryID: string
      hexes: SupportLevelHex[]
    }

export type SupportRequirement =
  | 'tableOrOneSolidOrDeckOrValidFluidContact'
  | 'criticalSolidHexes'
  | 'tableOrOneSolidHex'
  | 'tableOrBothSolidOuterHexes'
  | 'allSolidOrTableOrCastle'
  | 'allTableOrLandOrLadderClearance'
  | 'allSolidOrSpecialLandOrBridgeOrTableOrPillarStack'

export type PieceSupport =
  { supported: true } | { supported: false; reason: SupportReason }

export type PieceSupportBoard = {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  hexMap?: Pick<HexMap, 'shape'>
}

/**
 * Optional inputs for the derived (amber) pass. Placement never passes them,
 * and without them every result is exactly what strict placement sees.
 */
export type PieceSupportOptions = {
  /**
   * Cascade: whether the piece with this UID can hold others up. Solid and
   * fluid land use it for solid, castle-base, fluid, ship-deck, and Fortified
   * Wall support (the table always counts), Ship Walls for the land they
   * interlock with, and obstacles and vertical obstructions for their support.
   * Omit it for no cascade.
   */
  isSupportedProvider?: (uid: string) => boolean
  onSupportProvider?: (uid: string) => void
  /** Prebuilt once per board; built here when omitted. */
  shipDeckIndex?: ShipDeckIndex
  /** Exclude one ship while checking whether its deck land stands elsewhere. */
  excludedShipDeckUID?: string
  /** Prebuilt once per board for Ship Wall deck-land support checks. */
  boardPieceByUID?: ReadonlyMap<string, BoardPiece>
  /** Amber pass override for independently supported Ship Wall deck land. */
  isShipWallDeckLandSupported?: (
    wallUID: string | undefined,
    landUID: string,
  ) => boolean
  /** Prebuilt once per board; built here when omitted. */
  pillarPortIndex?: PillarPortIndex
}

const ALL_ROTATIONS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5] as const

const isAllowedRotation = (
  inventoryID: string,
  rotation: number,
): rotation is number => {
  const allowedRotations = isPortAddonPieceID(inventoryID)
    ? (getPortPieceRotations(inventoryID) ?? ALL_ROTATIONS)
    : ALL_ROTATIONS
  return allowedRotations.includes(rotation)
}

const missingHexes = (
  coords: CubeCoordinate[],
  underHexes: (BoardHex | undefined)[],
  predicate: (hex: BoardHex | undefined, index: number) => boolean,
) => coords.filter((_, index) => !predicate(underHexes[index], index))

const unsupportedAt = (
  candidate: PieceSupportCandidate,
  requirement: SupportRequirement,
  hexes: CubeCoordinate[],
): PieceSupport => ({
  supported: false,
  reason: {
    code: 'noSupportUnderFootprint',
    inventoryID: candidate.inventoryID,
    requirement,
    hexes,
  },
})

const isCastlePiece = (pieceID: string | undefined, prefix: PiecePrefixes) =>
  pieceID?.includes(prefix) ?? false

const isCastlePieceTerrain = (hex: BoardHex | undefined) =>
  isCastlePiece(hex?.pieceID, PiecePrefixes.castleBase) ||
  isCastlePiece(hex?.pieceID, PiecePrefixes.castleWall) ||
  isCastlePiece(hex?.pieceID, PiecePrefixes.castleArch)

// Land asks for these once per tile, so find them once per board. Keeps their
// places in the list, not the pieces: while the store saves a change they are
// drafts, which stop working when it is done.
const fortifiedWallsByBoard = new WeakMap<
  BoardPieces,
  { length: number; positions: number[] }
>()
function getFortifiedWalls(boardPieces: BoardPieces) {
  const cacheable = !isDraft(boardPieces)
  let walls = cacheable ? fortifiedWallsByBoard.get(boardPieces) : undefined
  if (walls?.length !== boardPieces.length) {
    const positions: number[] = []
    for (const [position, piece] of boardPieces.entries()) {
      if (piece.inventoryID === Pieces.fortifiedWall) positions.push(position)
    }
    walls = { length: boardPieces.length, positions }
    if (cacheable) fortifiedWallsByBoard.set(boardPieces, walls)
  }
  return walls.positions.map((position) => boardPieces[position])
}

export function getFortifiedWallTopSupporters(
  boardPieces: BoardPieces,
  landFootprintCoords: CubeCoordinate[],
  altitude: number,
  isSupportedProvider?: (uid: string) => boolean,
): BoardPiece[] {
  const walls = getFortifiedWalls(boardPieces)
  if (!walls.length) return walls
  const landHexes = new Set(
    landFootprintCoords.map(({ q, r, s }) => `${q},${r},${s}`),
  )
  return walls.filter(
    (wall) =>
      (!isSupportedProvider || isSupportedProvider(wall.uid)) &&
      getPieceFootprintCells(wall).some(
        ({ cell, hexes, top }) =>
          cell.startsWith('edge:') &&
          top === altitude &&
          hexes.some(({ q, r, s }) => landHexes.has(`${q},${r},${s}`)),
      ),
  )
}

export function getPieceSupport(
  board: PieceSupportBoard,
  candidate: PieceSupportCandidate,
  options: PieceSupportOptions = {},
): PieceSupport {
  const { isSupportedProvider, onSupportProvider } = options
  const noteSupportProvider = (uid: string | undefined) => {
    if (uid && (!isSupportedProvider || isSupportedProvider(uid))) {
      onSupportProvider?.(uid)
    }
  }
  const piece = piecesSoFar[candidate.inventoryID]
  if (!piece || piece.id !== candidate.inventoryID) {
    return {
      supported: false,
      reason: {
        code: 'unknownPiece',
        inventoryID: candidate.inventoryID,
      },
    }
  }

  const allowedRotations = isPortAddonPieceID(candidate.inventoryID)
    ? (getPortPieceRotations(candidate.inventoryID) ?? ALL_ROTATIONS)
    : ALL_ROTATIONS
  if (!isAllowedRotation(candidate.inventoryID, candidate.rotation)) {
    return {
      supported: false,
      reason: {
        code: 'invalidRotation',
        inventoryID: candidate.inventoryID,
        rotation: candidate.rotation,
        allowedRotations,
      },
    }
  }

  const footprintCoords = getPieceTemplateCoords({
    clickedHex: candidate.pieceCoords,
    rotation: candidate.rotation,
    template: piece.template,
    isVsTile: false,
  })
  const underHexes = footprintCoords.map((coords) => {
    const hex =
      board.boardHexes[
        genBoardHexID({ ...coords, altitude: candidate.altitude })
      ]
    return (
      hex ??
      (candidate.altitude === 0 && board.hexMap
        ? getTableHex(board.hexMap, board.boardHexes, coords)
        : undefined)
    )
  })
  // Computed on demand: most branches need only one or two of these.
  const isPlacingOnTable = () =>
    underHexes.every((hex) => hex?.terrain === HexTerrain.empty)
  const isSolidUnderAtLeastOne = () => {
    let supported = false
    for (const hex of underHexes) {
      const uid = hex?.boardPieceUID
      const providerIsSupported =
        uid === undefined || !isSupportedProvider || isSupportedProvider(uid)
      if (
        providerIsSupported &&
        (isSolidTerrainHex(hex?.terrain ?? '') ||
          isCastlePiece(hex?.pieceID, PiecePrefixes.castleBase))
      ) {
        noteSupportProvider(uid)
        supported = true
      }
    }
    return supported
  }
  const isSolidUnderAll = () => {
    let supported = true
    for (const hex of underHexes) {
      const isSolid = isSolidTerrainHex(hex?.terrain ?? '')
      if (isSolid) noteSupportProvider(hex?.boardPieceUID)
      const uid = hex?.boardPieceUID
      if (
        !isSolid ||
        (uid !== undefined && isSupportedProvider && !isSupportedProvider(uid))
      ) {
        supported = false
      }
    }
    return supported
  }
  const isLandUnderAll = () => {
    let supported = true
    for (const hex of underHexes) {
      const isLand =
        isSolidTerrainHex(hex?.terrain ?? '') ||
        isFluidTerrainHex(hex?.terrain ?? '')
      if (isLand) noteSupportProvider(hex?.boardPieceUID)
      const uid = hex?.boardPieceUID
      if (
        !isLand ||
        (uid !== undefined && isSupportedProvider && !isSupportedProvider(uid))
      ) {
        supported = false
      }
    }
    return supported
  }
  const isEmptyUnderAll = () =>
    underHexes.every((hex) => hex?.terrain === HexTerrain.empty)

  if (isPortAddonPieceID(candidate.inventoryID)) {
    const addonPiece = { ...candidate, uid: '' }
    const pillarPortIndex =
      options.pillarPortIndex ?? buildPillarPortIndex(board.boardPieces)
    const missingPorts = getMissingLaurAddonPorts(
      board,
      addonPiece,
      pillarPortIndex,
    )
    if (missingPorts?.length === 0) {
      for (const uid of getLaurAddonPillarUIDs(addonPiece, pillarPortIndex)) {
        noteSupportProvider(uid)
      }
      return { supported: true }
    }
    return {
      supported: false,
      reason: {
        code: 'missingPortPillar',
        inventoryID: candidate.inventoryID,
        missingPorts: missingPorts ?? [],
      },
    }
  }

  if (candidate.inventoryID === Pieces.shipWall) {
    const isDeckLandSupported = (uid: string) => {
      if (options.isShipWallDeckLandSupported) {
        return options.isShipWallDeckLandSupported(candidate.uid, uid)
      }
      const land =
        options.boardPieceByUID?.get(uid) ??
        board.boardPieces.find((piece) => piece.uid === uid)
      return (
        land !== undefined &&
        getPieceSupport(board, land, {
          ...options,
          excludedShipDeckUID: candidate.uid,
        }).supported
      )
    }
    const shipWall = evaluateShipWallSupport(
      candidate,
      board.boardHexes,
      board.boardPieces,
      (uid) => {
        const isSupported = !isSupportedProvider || isSupportedProvider(uid)
        if (isSupported) noteSupportProvider(uid)
        return isSupported
      },
      isDeckLandSupported,
    )
    if (shipWall.supported) return { supported: true }
    return {
      supported: false,
      reason: {
        code: 'missingShipWallInterface',
        inventoryID: candidate.inventoryID,
        connectedAtBottom: shipWall.connectedAtBottom,
        connectedAtDeck: shipWall.connectedAtDeck,
        missingInterfaceHexes: shipWall.missingInterfaceHexes,
      },
    }
  }

  if (candidate.inventoryID === Pieces.shipBow) return { supported: true }

  if (
    piece.terrain === HexTerrain.startZone ||
    piece.terrain === HexTerrain.glyphPower ||
    piece.terrain === HexTerrain.glyphTreasure
  ) {
    for (const hex of underHexes) noteSupportProvider(hex?.boardPieceUID)
    return { supported: true }
  }

  if (
    piece.terrain === HexTerrain.battlement ||
    piece.terrain === HexTerrain.roadWall ||
    piece.terrain === HexTerrain.ropeLadder ||
    piece.terrain === HexTerrain.voidMat
  ) {
    return { supported: true }
  }

  if (piece.terrain === HexTerrain.fortifiedWall) {
    const origin = underHexes[0]
    const uid = origin?.boardPieceUID
    const providerIsSupported =
      uid === undefined || !isSupportedProvider || isSupportedProvider(uid)
    const hasSolidAtOrigin =
      isSolidTerrainHex(origin?.terrain ?? '') && providerIsSupported
    if (hasSolidAtOrigin) noteSupportProvider(uid)
    return isPlacingOnTable() || hasSolidAtOrigin
      ? { supported: true }
      : unsupportedAt(candidate, 'tableOrOneSolidHex', [footprintCoords[0]])
  }

  if (piece.terrain === HexTerrain.ruin) {
    const required = verticalSupportTemplates[candidate.inventoryID] ?? []
    const failed = missingHexes(footprintCoords, underHexes, (_, index) => {
      const isSolid = isSolidTerrainHex(underHexes[index]?.terrain ?? '')
      const uid = underHexes[index]?.boardPieceUID
      const providerIsSupported =
        uid === undefined || !isSupportedProvider || isSupportedProvider(uid)
      if (required[index] && isSolid && providerIsSupported) {
        noteSupportProvider(uid)
      }
      return !required[index] || (isSolid && providerIsSupported)
    })
    return failed.length === 0
      ? { supported: true }
      : unsupportedAt(candidate, 'criticalSolidHexes', failed)
  }

  if (isCastlePiece(candidate.inventoryID, PiecePrefixes.castleBase)) {
    return isPlacingOnTable() || isSolidUnderAtLeastOne()
      ? { supported: true }
      : unsupportedAt(
          candidate,
          'tableOrOneSolidHex',
          missingHexes(
            footprintCoords,
            underHexes,
            (hex) =>
              hex?.terrain === HexTerrain.empty ||
              isSolidTerrainHex(hex?.terrain ?? '') ||
              isCastlePiece(hex?.pieceID, PiecePrefixes.castleBase),
          ),
        )
  }

  if (
    candidate.inventoryID === Pieces.castleArch ||
    candidate.inventoryID === Pieces.castleArchNoDoor
  ) {
    const hasSolidOuterSupport = underHexes.every((hex, index) => {
      const isSolid = isSolidTerrainHex(hex?.terrain ?? '')
      if (index !== 1 && isSolid) noteSupportProvider(hex?.boardPieceUID)
      return index === 1 || isSolid
    })
    return hasSolidOuterSupport || isEmptyUnderAll()
      ? { supported: true }
      : unsupportedAt(
          candidate,
          'tableOrBothSolidOuterHexes',
          missingHexes(
            footprintCoords,
            underHexes,
            (hex, index) =>
              isEmptyUnderAll() ||
              (index !== 1 && isSolidTerrainHex(hex?.terrain ?? '')),
          ),
        )
  }

  if (isCastlePiece(candidate.inventoryID, PiecePrefixes.castleWall)) {
    const isCastleUnderAll = underHexes.every((hex) => {
      const isCastle = isCastlePieceTerrain(hex)
      if (isCastle) noteSupportProvider(hex?.boardPieceUID)
      return isCastle
    })
    return isSolidUnderAll() || isEmptyUnderAll() || isCastleUnderAll
      ? { supported: true }
      : unsupportedAt(
          candidate,
          'allSolidOrTableOrCastle',
          missingHexes(
            footprintCoords,
            underHexes,
            (hex) =>
              isCastlePieceTerrain(hex) ||
              isSolidTerrainHex(hex?.terrain ?? '') ||
              hex?.terrain === HexTerrain.empty,
          ),
        )
  }

  const isCastleWallUnder = underHexes.some(
    (hex) => hex?.terrain === HexTerrain.castleWall,
  )
  const isWallWalkOnWall =
    piece.terrain === HexTerrain.wallWalk && isCastleWallUnder
  if (isWallWalkOnWall) {
    for (const hex of underHexes) {
      if (hex?.terrain === HexTerrain.castleWall) {
        noteSupportProvider(hex.boardPieceUID)
      }
    }
    return { supported: true }
  }

  if (piece.terrain === HexTerrain.ladder) {
    const isLadderAuxiliaryUnderAll = underHexes.every(
      (hex) =>
        hex?.terrain === HexTerrain.ladder &&
        hex.isVerticalClearanceHex === true,
    )
    return isPlacingOnTable() || isLandUnderAll() || isLadderAuxiliaryUnderAll
      ? { supported: true }
      : unsupportedAt(
          candidate,
          'allTableOrLandOrLadderClearance',
          missingHexes(
            footprintCoords,
            underHexes,
            (hex) =>
              hex?.terrain === HexTerrain.empty ||
              isSolidTerrainHex(hex?.terrain ?? '') ||
              isFluidTerrainHex(hex?.terrain ?? '') ||
              (hex?.terrain === HexTerrain.ladder &&
                hex.isVerticalClearanceHex === true),
          ),
        )
  }

  if (isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)) {
    const shipDeckIndex =
      options.shipDeckIndex ?? buildShipDeckIndex(board.boardPieces)
    // Without a provider check (placement), every piece's hex counts.
    const holds = (hex: BoardHex | undefined) => {
      const uid = hex?.boardPieceUID ?? ''
      const isSupported = !isSupportedProvider || isSupportedProvider(uid)
      if (isSupported) noteSupportProvider(uid)
      return isSupported
    }
    const isDeckAt = (index: number) => {
      if (shipDeckIndex.size === 0) return false
      const ships = shipDeckIndex.get(
        genBoardHexID({
          ...footprintCoords[index],
          altitude: candidate.altitude,
        }),
      )
      if (!ships) return false
      let supported = false
      for (const uid of ships) {
        if (uid === options.excludedShipDeckUID) continue
        if (!isSupportedProvider || isSupportedProvider(uid)) {
          noteSupportProvider(uid)
          supported = true
        }
      }
      return supported
    }
    const isSolidContact = (hex: BoardHex | undefined) =>
      (isSolidTerrainHex(hex?.terrain ?? '') ||
        isCastlePiece(hex?.pieceID, PiecePrefixes.castleBase)) &&
      holds(hex)
    const isFluidContact = (hex: BoardHex | undefined) =>
      isFluidTerrainHex(hex?.terrain ?? '') && holds(hex)
    const solidContacts = underHexes.map(isSolidContact)
    const fluidContacts = underHexes.map(isFluidContact)
    const deckSupports = footprintCoords.map((_, index) => isDeckAt(index))
    const fortifiedWallSupporters = getFortifiedWallTopSupporters(
      board.boardPieces,
      footprintCoords,
      candidate.altitude,
      isSupportedProvider,
    )
    for (const wall of fortifiedWallSupporters) noteSupportProvider(wall.uid)
    const isFluidUnderAtLeastOne = fluidContacts.some(Boolean)
    const isSupported =
      isPlacingOnTable() ||
      solidContacts.some(Boolean) ||
      deckSupports.some(Boolean) ||
      fortifiedWallSupporters.length > 0 ||
      (isFluidTerrainHex(piece.terrain) && isFluidUnderAtLeastOne) ||
      (isSolidTerrainHex(piece.terrain) &&
        isFluidUnderAtLeastOne &&
        !isWholeLevelAltitude(candidate.altitude))
    if (isSupported) return { supported: true }
    return unsupportedAt(
      candidate,
      'tableOrOneSolidOrDeckOrValidFluidContact',
      missingHexes(
        footprintCoords,
        underHexes,
        (hex, index) =>
          hex?.terrain === HexTerrain.empty ||
          (isSolidTerrainHex(hex?.terrain ?? '') && holds(hex)) ||
          isDeckAt(index) ||
          (isFluidTerrainHex(piece.terrain) && isFluidContact(hex)) ||
          (isSolidTerrainHex(piece.terrain) &&
            isFluidContact(hex) &&
            !isWholeLevelAltitude(candidate.altitude)),
      ),
    )
  }

  if (piece.isObstaclePiece) {
    const isObstacleSupported =
      isSolidUnderAll() ||
      isShipPieceID(candidate.inventoryID) ||
      ((isPortPillarID(candidate.inventoryID) ||
        candidate.inventoryID === Pieces.cannon) &&
        isLandUnderAll()) ||
      (isBridgingObstaclePieceID(candidate.inventoryID) &&
        isSolidUnderAtLeastOne()) ||
      isPlacingOnTable()
    const supportingLaurPillar = isLaurPillarID(candidate.inventoryID)
      ? getSupportingLaurPillar(board.boardPieces, {
          uid: '',
          inventoryID: candidate.inventoryID,
          pieceCoords: candidate.pieceCoords,
          rotation: candidate.rotation,
          altitude: candidate.altitude,
        })
      : undefined
    if (supportingLaurPillar) {
      noteSupportProvider(supportingLaurPillar.uid)
    }
    const isLaurPillarStack = Boolean(supportingLaurPillar)
    return isObstacleSupported || isLaurPillarStack
      ? { supported: true }
      : unsupportedAt(
          candidate,
          'allSolidOrSpecialLandOrBridgeOrTableOrPillarStack',
          missingHexes(
            footprintCoords,
            underHexes,
            (hex) =>
              isSolidTerrainHex(hex?.terrain ?? '') ||
              ((isPortPillarID(candidate.inventoryID) ||
                candidate.inventoryID === Pieces.cannon) &&
                (isSolidTerrainHex(hex?.terrain ?? '') ||
                  isFluidTerrainHex(hex?.terrain ?? ''))) ||
              (isBridgingObstaclePieceID(candidate.inventoryID) &&
                (isSolidTerrainHex(hex?.terrain ?? '') ||
                  isCastlePiece(hex?.pieceID, PiecePrefixes.castleBase))) ||
              isPlacingOnTable(),
          ),
        )
  }

  return { supported: true }
}

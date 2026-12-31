import { isConnectedShipPair } from './shipConnections'
import { clone } from 'lodash'
import { nanoid } from 'nanoid'
import {
  type AddRemovePieceError,
  type AddPieceReturn,
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  type BoardPieces,
  type CubeCoordinate,
  type HexMap,
  HexTerrain,
  type Piece,
  PiecePrefixes,
  Pieces,
} from '../types'
import {
  getLandAltitudeIncrement,
  isFluidTerrainHex,
  isSettledOnFluid,
  getShipPlacementAltitude,
  isShipPieceID,
  isSolidTerrainHex,
} from '../utils/board-utils'
import { genBoardHexID, genPieceID } from '../utils/map-utils'
import interlockRotationTemplates from './interlock-rotations'
import interlockTemplates from './interlock-templates'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'
import {
  openBaseHexTemplates,
  getHexObstructionOffsets,
  isHexBaseLevelOpen,
  verticalSupportTemplates,
  verticalObstructionTemplates,
} from './vertical-obstruction-templates'
import { getSupportingLaurPillar, isLaurPillarID } from './laurPillarStacking'
import { isPortAddonPieceID } from './portPieces'
import { getPieceSupport } from './pieceSupport'
import { getShipDeckHexIDs } from './shipDeck'
import {
  findBlockedHexConflicts,
  findCellConflicts,
  isBlockedHexesPieceID,
  isEdgeNodePieceID,
  shareEdgeNodeIndex,
} from './hexGrid/pieceCells'
import { GLYPH_SURFACE_MESSAGE, isOverlaySurface } from './overlayCellConflicts'
import { findIdenticalPiece, IDENTICAL_PIECE_MESSAGE } from './duplicatePieces'
import { getFortressBannerBattlement } from './fortressBanner'

import { type ReportConflict, hexConflictContact } from './conflictContact'

export function addPiece({
  // state to mutate and return
  boardHexes,
  boardPieces,
  hexMap,
  // input
  piece,
  pieceCoords,
  placementAltitude,
  rotation,
  isVsTile,
  uid: incomingUid,
  permissive = false,
  conflictBoardHexes,
  conflictBoardPieces,
  glyphsFollowLand = true,
  allowUnsupportedGlyph = permissive,
  allowDuplicate = permissive,
  reportConflict,
  reuseBoardHexes,
}: {
  piece: Piece
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  hexMap?: Pick<HexMap, 'shape'>
  pieceCoords: CubeCoordinate
  placementAltitude: number
  rotation: number
  isVsTile: boolean
  uid?: string
  permissive?: boolean
  /** Full board context when boardHexes is a placement probe subset. */
  conflictBoardHexes?: BoardHexes
  /** Full piece context when boardPieces is filtered for a placement probe. */
  conflictBoardPieces?: BoardPieces
  glyphsFollowLand?: boolean
  allowUnsupportedGlyph?: boolean
  /** Replays keep existing duplicates so conflict detection can report them. */
  allowDuplicate?: boolean
  reportConflict?: ReportConflict
  /**
   * Only for a permissive replay that owns the grid. Land and fluid can
   * write directly before the first blocker. Other placements keep copying
   * until a blocker is present, then buffer writes until conflict checks.
   */
  reuseBoardHexes?: 'before-blockers' | 'after-blockers'
}): AddPieceReturn {
  let addPieceError: AddRemovePieceError
  const uid = incomingUid ?? nanoid(10)
  const writeDirectly =
    reuseBoardHexes === 'before-blockers' &&
    (isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain))
  // Keep ordinary placements on the copy path before any blocker.
  // Avoid putting the mutable replay grid in a prototype chain.
  // Buffer only the replay writes that need pre-placement blocker reads.
  const pendingBoardHexes: BoardHexes | undefined =
    reuseBoardHexes === 'after-blockers' ? {} : undefined
  const newBoardHexes = writeDirectly
    ? boardHexes
    : pendingBoardHexes
      ? new Proxy(pendingBoardHexes, {
          get(target, key: string) {
            return Object.prototype.hasOwnProperty.call(target, key)
              ? target[key]
              : boardHexes[key]
          },
        })
      : clone(boardHexes)
  const newBoardPieces: BoardPieces = clone(boardPieces)
  const supportingLaurPillar = isLaurPillarID(piece.id)
    ? getSupportingLaurPillar(boardPieces, {
        uid,
        inventoryID: piece.id,
        pieceCoords,
        rotation,
        altitude: placementAltitude,
      })
    : undefined
  const displacedUIDs = new Set<string>()
  let isDuplicateStartZone = false
  // Hexes this piece writes, for the cell conflict check at the end.
  const claimedHexIDs: string[] = []
  // An edges-and-nodes piece (Fortified Wall, Ruins 2/3) stands between
  // hexes. Its hexes are kept for rendering and support only: they never
  // take a hex from another piece and are never taken over as a conflict.
  // Conflicts with it come from the cell rule (hexGrid/pieceCells.ts).
  const isEdgeNodeHex = (hexID: string) =>
    isEdgeNodePieceID(newBoardHexes[hexID]?.inventoryID)
  const isConnectedShipHex = (hexID: string) => {
    if (!isShipPieceID(piece.id)) return false
    const owner = newBoardHexes[hexID]?.boardPieceUID
    const other =
      owner && boardPieces.find((existing) => existing.uid === owner)
    return (
      !!other &&
      isConnectedShipPair(
        {
          inventoryID: piece.id,
          pieceCoords: originOfTile,
          rotation,
          altitude: placementAltitude,
        },
        other,
      )
    )
  }
  const isHexFree = (hexID: string) =>
    !newBoardHexes[hexID] || isEdgeNodeHex(hexID) || isConnectedShipHex(hexID)
  const trackDisplaced = (hexID: string) => {
    claimedHexIDs.push(hexID)
    const existing = newBoardHexes[hexID]
    // A ship/whole-hex pair is resolved by cell overlap below.
    if (
      existing?.boardPieceUID &&
      existing.boardPieceUID !== uid &&
      !isConnectedShipHex(hexID) &&
      !isEdgeNodePieceID(existing.inventoryID) &&
      isShipPieceID(piece.id) === isShipPieceID(existing.inventoryID) &&
      !(
        existing.boardPieceUID === supportingLaurPillar?.uid &&
        existing.isVerticalClearanceHex
      )
    ) {
      displacedUIDs.add(existing.boardPieceUID)
      reportConflict?.(
        uid,
        existing.boardPieceUID,
        hexConflictContact(existing, existing.altitude - 1),
      )
    }
  }
  const clearCap = (hexID: string) => {
    const hex = newBoardHexes[hexID]
    if (hex && !isEdgeNodeHex(hexID)) {
      newBoardHexes[hexID] = { ...hex, isCap: false }
    }
  }
  const piecePlaneCoords = getPieceTemplateCoords({
    clickedHex: { q: pieceCoords.q, r: pieceCoords.r, s: pieceCoords.s },
    rotation,
    template: piece.template,
    isVsTile,
  })
  const originOfTile = isVsTile ? piecePlaneCoords[0] : pieceCoords // vs moves it around per rotation, our app will probably not
  const pieceSupport = getPieceSupport(
    { boardHexes, boardPieces, hexMap },
    {
      inventoryID: piece.id,
      pieceCoords: originOfTile,
      rotation,
      altitude: placementAltitude,
    },
  )
  // Legacy strict placement accepts physically unsupported port add-ons and
  // Ship Walls. The query still reports their support accurately for derived
  // diagnostics; changing this policy is a separate step.
  const isLegacyStrictSupportException =
    isPortAddonPieceID(piece.id) ||
    piece.id === Pieces.shipWall ||
    piece.id === Pieces.fortressBanner
  const isSupportAcceptedByStrictPlacement =
    pieceSupport.supported || isLegacyStrictSupportException
  // For VS tiles, store the Hexoscape-native origin in the BoardPiece so that
  // renderers using boardPiece.pieceCoords get the correct anchor position.
  const addBoardPiece = (pieceRotation = rotation) => {
    newBoardPieces.push({
      uid,
      inventoryID: piece.id,
      altitude: placementAltitude,
      rotation: pieceRotation,
      pieceCoords: originOfTile,
    })
  }
  const pieceHexID = genBoardHexID({
    ...originOfTile,
    altitude: placementAltitude,
  })
  const pieceID = genPieceID(pieceHexID, piece.id, rotation)
  const ladderBattlementPieceRotation = isVsTile
    ? (rotation + 5) % 6
    : rotation % 6 // VS starts ladders at rotation 5 (top-right, NE), instead of 0 (right, E)
  const ladderBattlementPieceID = genPieceID(
    pieceHexID,
    piece.id,
    ladderBattlementPieceRotation,
  )
  const storedRotation =
    piece.terrain === HexTerrain.ladder || piece.id === Pieces.battlement
      ? ladderBattlementPieceRotation
      : rotation
  const underHexIds = piecePlaneCoords.map((cubeCoord) =>
    genBoardHexID({ ...cubeCoord, altitude: placementAltitude }),
  )
  const underHexes = underHexIds.map((id) => newBoardHexes[id])
  const shipDeckHexIDs = getShipDeckHexIDs(newBoardPieces)
  const isShipDeckUnderAtLeastOne = underHexIds.some((id) =>
    shipDeckHexIDs.has(id),
  )
  // Fluid on fluid, and solid on a half-level fluid, rise only a half level; every other
  // combination (including a fluid tile placed on solid/table or a ship deck)
  // rises a whole level.
  const isSettledOnFluidForIncrement =
    isSettledOnFluid(underHexes) && !isShipDeckUnderAtLeastOne
  // Ships sit at a full level: a half-level fluid cap counts as a full one.
  const newPieceAltitude = isShipPieceID(piece.id)
    ? getShipPlacementAltitude(placementAltitude) + 1
    : placementAltitude +
      getLandAltitudeIncrement(
        piece.terrain,
        isSettledOnFluidForIncrement,
        placementAltitude,
      )
  // A Void Mat or Marker is flat paper on the table: its surface is the level
  // it lies on, not one above it, so editing it never raises the viewing level.
  const reportedSurfaceAltitude =
    piece.terrain === HexTerrain.voidMat ? placementAltitude : newPieceAltitude
  const newHexIds = piecePlaneCoords.map((cubeCoord) =>
    genBoardHexID({ ...cubeCoord, altitude: newPieceAltitude }),
  )
  const overHexIds = piecePlaneCoords.map((cubeCoord) =>
    genBoardHexID({ ...cubeCoord, altitude: newPieceAltitude + 1 }),
  )
  const isLaurPillarStack = Boolean(supportingLaurPillar)
  const isLaurPillarStackSpaceFree =
    isLaurPillarStack &&
    newHexIds.every((id) => {
      const hex = newBoardHexes[id]
      return (
        isHexFree(id) ||
        (hex.boardPieceUID === supportingLaurPillar?.uid &&
          hex.isVerticalClearanceHex)
      )
    })
  const isCastleWallPiece = piece.id.includes(PiecePrefixes.castleWall)
  const isCastleArchPiece =
    piece.id === Pieces.castleArch || piece.id === Pieces.castleArchNoDoor
  const isStartZonePiece = piece.terrain === HexTerrain.startZone
  const isGlyphPiece =
    piece.terrain === HexTerrain.glyphPower ||
    piece.terrain === HexTerrain.glyphTreasure
  // Validate
  // A hex whose template range starts above level 1 (the Ship Bow figurehead,
  // the ships' notch hexes) leaves its own level to whatever is there.
  const isSpaceFree = newHexIds.every(
    (id, i) => isHexBaseLevelOpen(piece.id, i) || isHexFree(id),
  )
  const isVerticalClearanceForPiece = newHexIds.every((_, i) => {
    const clearanceHexIds = getHexObstructionOffsets(piece, i).map((j) => {
      const altitude = newPieceAltitude + j
      return genBoardHexID({ ...piecePlaneCoords[i], altitude })
    })
    return clearanceHexIds.every((clearanceHexId) => {
      const hex = newBoardHexes?.[clearanceHexId]
      if (!hex) return true // if no boardHex is written, then it is definitely empty
      const terrain = hex?.terrain
      const isBlocked = isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)
      return !isBlocked
    })
  })
  // Castle-wall height is independent of the extracted support predicate.
  const isSolidUnderAll = underHexIds.every((id) =>
    isSolidTerrainHex(newBoardHexes?.[id]?.terrain ?? ''),
  )
  const isEmptyUnderAll = underHexIds.every(
    (id) => (newBoardHexes?.[id]?.terrain ?? '') === HexTerrain.empty,
  )
  const isCastleWallUnder = underHexIds.some(
    (id) => newBoardHexes?.[id]?.terrain === HexTerrain.castleWall,
  )
  const isWallWalkOnWallType =
    piece.terrain === HexTerrain.wallWalk && isCastleWallUnder
  const isPlacingLandTile =
    (isFluidTerrainHex(piece.terrain) || isSolidTerrainHex(piece.terrain)) &&
    !isWallWalkOnWallType
  const isBattlementPieceSupported_true = true // TODO: validate pieces
  const isPlacingObstacle =
    piece.isObstaclePiece &&
    (isSpaceFree || isLaurPillarStackSpaceFree) &&
    isVerticalClearanceForPiece &&
    isSupportAcceptedByStrictPlacement
  const isLadderPieceID = piece.terrain === HexTerrain.ladder
  const isBattlementPieceID = piece.id === Pieces.battlement
  const isRoadWallPieceID = piece.terrain === HexTerrain.roadWall
  const isRoadWallPieceSupported_true = true // TODO: validate pieces
  const isPlacingBattlement =
    isBattlementPieceID && isBattlementPieceSupported_true
  const isPlacingRoadWall = isRoadWallPieceID && isRoadWallPieceSupported_true
  if (
    !allowDuplicate &&
    findIdenticalPiece(boardPieces, {
      inventoryID: piece.id,
      pieceCoords: originOfTile,
      altitude: placementAltitude,
      rotation: storedRotation,
    })
  ) {
    return {
      newBoardHexes: boardHexes,
      newBoardPieces: boardPieces,
      error: { message: IDENTICAL_PIECE_MESSAGE },
      displacedUIDs: [],
      surfaceAltitude: newPieceAltitude,
    }
  }

  // START ZONES: abstract overlays rendered from boardPieces, not physical boardHexes.
  if (isStartZonePiece) {
    isDuplicateStartZone = newBoardPieces.some((boardPiece) => {
      const existingPiece = piecesSoFar[boardPiece.inventoryID]
      return (
        existingPiece?.terrain === HexTerrain.startZone &&
        boardPiece.altitude === placementAltitude &&
        boardPiece.pieceCoords.q === originOfTile.q &&
        boardPiece.pieceCoords.r === originOfTile.r &&
        boardPiece.pieceCoords.s === originOfTile.s
      )
    })

    if (!isDuplicateStartZone) {
      addBoardPiece(rotation)
    }
  }
  // Glyphs are overlays: they render from boardPieces and never own a cell.
  else if (isGlyphPiece) {
    if (
      allowUnsupportedGlyph ||
      piecePlaneCoords.every((coords, index) =>
        isOverlaySurface(
          underHexes[index],
          coords,
          placementAltitude,
          boardPieces,
        ),
      )
    ) {
      addBoardPiece(rotation)
    } else {
      addPieceError = {
        message: GLYPH_SURFACE_MESSAGE,
      }
    }
  }

  // ROPE LADDER: Autoadd piece id, render from boardPieces
  else if (piece.terrain === HexTerrain.ropeLadder) {
    try {
      // add the new rope ladder piece
      addBoardPiece(rotation)
    } catch (error) {
      addPieceError = { message: 'Unable to place rope ladder', error }
    }
  }
  // PORT ADD-ONS (Laur walls and ruins, the Deflector Shield): Autoadd
  // piece id, render from boardPieces
  else if (isPortAddonPieceID(piece.id)) {
    try {
      // add the new add-on piece
      if (isSupportAcceptedByStrictPlacement || permissive) {
        addBoardPiece(rotation)
      }
    } catch (error) {
      addPieceError = { message: 'Unable to place laur wall addon', error }
    }
  }
  // VOID MAT AND MARKER: boardPieces only. They fill no cells, so land,
  // obstacles and pylons go on them as on the bare table.
  else if (piece.terrain === HexTerrain.voidMat) {
    addBoardPiece(rotation)
  }
  // ROADWALLS: Autoadd piece id, render from boardPieces
  else if (isPlacingRoadWall) {
    try {
      // Add the new roadwall piece
      addBoardPiece(rotation)
    } catch (error) {
      addPieceError = { message: 'Unable to place roadwall', error }
    }
  }
  // BATTLEMENTS: Autoadd piece id, render from boardPieces
  else if (isPlacingBattlement) {
    try {
      // Add the new battlement piece
      addBoardPiece(ladderBattlementPieceRotation)
    } catch (error) {
      addPieceError = { message: 'Unable to place battlement', error }
    }
  }
  // FORTRESS BANNER: a separate piece which clips onto its exact battlement.
  else if (piece.id === Pieces.fortressBanner) {
    const hasBattlement = Boolean(
      getFortressBannerBattlement(
        {
          inventoryID: piece.id,
          pieceCoords: originOfTile,
          altitude: placementAltitude,
          rotation,
        },
        newBoardPieces,
      ),
    )
    if (hasBattlement || permissive) {
      addBoardPiece(rotation)
    } else {
      addPieceError = {
        message: 'Fortress Banner can only be placed on a battlement.',
      }
    }
  }

  // ALL PIECES BELOW ARE RENDERED FROM BOARD HEXES

  // LADDERS
  else if (isLadderPieceID) {
    const isPlacingLadder =
      isLadderPieceID &&
      isSpaceFree &&
      isVerticalClearanceForPiece &&
      isSupportAcceptedByStrictPlacement
    if (isPlacingLadder || permissive) {
      newHexIds.forEach((newHexID, i) => {
        const hexUnderneath = newBoardHexes?.[underHexIds[i]]
        // remove caps covered by this obstacle
        if (hexUnderneath?.isCap) {
          clearCap(hexUnderneath.id)
        }
        // write in the new hex
        trackDisplaced(newHexID)
        newBoardHexes[newHexID] = {
          id: newHexID,
          q: piecePlaneCoords[i].q,
          r: piecePlaneCoords[i].r,
          s: piecePlaneCoords[i].s,
          altitude: newPieceAltitude,
          terrain: piece.terrain,
          pieceID: ladderBattlementPieceID,
          boardPieceUID: uid,
          inventoryID: piece.id,
          pieceRotation: ladderBattlementPieceRotation,
          isObstacleOrigin: true, // ladders have one origin, and one vertical clearance auxiliary
          isObstacleAuxiliary: false,
          obstacleHeight: piece.height,
        }
        // write in the new vertical clearances, this will block some pieces at these coordinates
        Array(piece.height)
          .fill(0)
          .forEach((_, j) => {
            if (j === 0) {
              // SKIP the first hex, it's the ladder origin hex
              return
            }
            const clearanceHexAltitude = newPieceAltitude + j
            const clearanceID = genBoardHexID({
              ...piecePlaneCoords[i],
              altitude: clearanceHexAltitude,
            })
            trackDisplaced(clearanceID)
            newBoardHexes[clearanceID] = {
              id: clearanceID,
              q: piecePlaneCoords[i].q,
              r: piecePlaneCoords[i].r,
              s: piecePlaneCoords[i].s,
              altitude: clearanceHexAltitude,
              terrain: piece.terrain,
              pieceID: ladderBattlementPieceID,
              boardPieceUID: uid,
              inventoryID: piece.id,
              pieceRotation: ladderBattlementPieceRotation,
              isObstacleOrigin: false, // ladders have one origin, and one vertical clearance auxiliary
              isObstacleAuxiliary: false,
              obstacleHeight: piece.height, // probably unused
              isVerticalClearanceHex: true, // ladders have one origin, and one vertical clearance auxiliary
            }
          })
      })
      // add the new ladder piece
      addBoardPiece(ladderBattlementPieceRotation)
    } else {
      addPieceError = { message: 'Unable to place ladder' }
    }
  }
  // RUINS / FORTIFIED WALL
  else if (
    piece.terrain === HexTerrain.ruin ||
    piece.terrain === HexTerrain.fortifiedWall
  ) {
    // Where a wall may stand (its edges and nodes against everything else)
    // is the cell rule, checked at the end of addPiece. Here only support is
    // a placement rule.
    const isPlacingRuin = pieceSupport.supported
    if (isPlacingRuin || permissive) {
      // Write a hex only where the key is free: another piece keeps its hex.
      const writeWallHex = (hex: BoardHex) => {
        if (!newBoardHexes[hex.id]) newBoardHexes[hex.id] = hex
      }
      newHexIds.forEach((newHexID, i) => {
        const isObstacleOrigin = i === 0 // hacking off the template order, should be 0 but we shift the template for ruins, (because then the wallWalk template handily matches the vertical clearance of a ruin)
        const isObstacleAuxiliary = i > 0

        // write in vertical clearances for all the hexes a ruin borders
        // these are writing inside the loop for all ground-level hexes
        getHexObstructionOffsets(piece, i).forEach((j) => {
          if (j === 0) {
            // SKIP the first hex, it's the obstacle origin/auxiliary hex
            return
          }
          const clearanceHexAltitude = newPieceAltitude + j
          const clearanceID = genBoardHexID({
            ...piecePlaneCoords[i],
            altitude: clearanceHexAltitude,
          })
          writeWallHex({
            id: clearanceID,
            q: piecePlaneCoords[i].q,
            r: piecePlaneCoords[i].r,
            s: piecePlaneCoords[i].s,
            altitude: clearanceHexAltitude,
            terrain: piece.terrain,
            pieceID,
            boardPieceUID: uid,
            inventoryID: piece.id,
            pieceRotation: rotation,
            isVerticalClearanceHex: true,
          })
        })

        // write in the new ruin hex origin and auxiliary
        writeWallHex({
          id: newHexID,
          q: piecePlaneCoords[i].q,
          r: piecePlaneCoords[i].r,
          s: piecePlaneCoords[i].s,
          altitude: newPieceAltitude,
          terrain: piece.terrain,
          pieceID,
          boardPieceUID: uid,
          inventoryID: piece.id,
          pieceRotation: rotation,
          isObstacleOrigin: isObstacleOrigin,
          isObstacleAuxiliary,
        })
      })
      // add the new piece
      addBoardPiece(rotation)
    } else {
      const requiredSupportHexes =
        verticalSupportTemplates[piece.id]?.filter(Boolean).length ?? 0
      addPieceError = {
        message: `${piece.title} needs solid ground under ${requiredSupportHexes} ${requiredSupportHexes === 1 ? 'hex' : 'hexes'}`,
      }
    }
  }

  // CASTLE BASE
  else if (piece.id.includes(PiecePrefixes.castleBase)) {
    const isPlacingCastleBase =
      isSpaceFree && isSupportAcceptedByStrictPlacement
    if (isPlacingCastleBase || permissive) {
      newHexIds.forEach((newHexID, i) => {
        const hexUnderneath = newBoardHexes?.[underHexIds[i]]
        if (hexUnderneath) clearCap(hexUnderneath.id)
        trackDisplaced(newHexID)
        newBoardHexes[newHexID] = {
          id: newHexID,
          q: piecePlaneCoords[i].q,
          r: piecePlaneCoords[i].r,
          s: piecePlaneCoords[i].s,
          altitude: newPieceAltitude,
          terrain: piece.terrain,
          pieceID,
          boardPieceUID: uid,
          inventoryID: piece.id,
          pieceRotation: rotation,
          isObstacleOrigin: true,
        }
      })
      addBoardPiece(rotation)
    } else {
      if (!isSpaceFree) {
        addPieceError = { message: 'No space free for castle base' }
      }
      if (!isSupportAcceptedByStrictPlacement) {
        addPieceError = { message: 'Castle base is not supported there' }
      }
    }
  }
  // CASTLE ARCH (no error reporting)
  else if (isCastleArchPiece) {
    const isPlacingCastleArch =
      isCastleArchPiece &&
      isSupportAcceptedByStrictPlacement &&
      isSpaceFree &&
      isVerticalClearanceForPiece
    if (isPlacingCastleArch || permissive) {
      newHexIds.forEach((newHexID, i) => {
        const hexUnderneath = newBoardHexes?.[underHexIds[i]]
        const obstacleHeight = piece.height
        // remove the cap from land hex below
        if (hexUnderneath) clearCap(hexUnderneath.id)
        trackDisplaced(newHexID)
        newBoardHexes[newHexID] = {
          id: newHexID,
          q: piecePlaneCoords[i].q,
          r: piecePlaneCoords[i].r,
          s: piecePlaneCoords[i].s,
          altitude: newPieceAltitude,
          terrain: piece.terrain,
          pieceID,
          boardPieceUID: uid,
          inventoryID: piece.id,
          pieceRotation: rotation,
          isObstacleOrigin: i === 0, // The first boardHex is marked to render the obstacle model
          isObstacleAuxiliary: i !== 0,
          obstacleHeight,
        }

        // vertical clearances
        Array(obstacleHeight)
          .fill(0)
          .forEach((_, j) => {
            // For some reason castle walls don't ignore the first one, perhaps accounted for upstream
            const clearanceHexAltitude = newPieceAltitude + 1 + j
            const clearanceID = genBoardHexID({
              ...piecePlaneCoords[i],
              altitude: clearanceHexAltitude,
            })
            trackDisplaced(clearanceID)
            newBoardHexes[clearanceID] = {
              id: clearanceID,
              q: piecePlaneCoords[i].q,
              r: piecePlaneCoords[i].r,
              s: piecePlaneCoords[i].s,
              altitude: clearanceHexAltitude,
              terrain: piece.terrain,
              pieceID,
              boardPieceUID: uid,
              inventoryID: piece.id,
              pieceRotation: rotation,
              isVerticalClearanceHex: true,
            }
          })
      })
      // add the new piece
      addBoardPiece(rotation)
    } else {
      if (!isSupportAcceptedByStrictPlacement) {
        addPieceError = {
          message:
            'Castle arch must be supported by its outer hexes or be placed on the table',
        }
      }
      if (!isSpaceFree) {
        addPieceError = { message: 'No space free for castle arch' }
      }
      if (!isVerticalClearanceForPiece) {
        addPieceError = {
          message: 'Not enough vertical clearance for castle arch',
        }
      }
    }
  }
  // CASTLE WALL (no error reporting)
  else if (isCastleWallPiece) {
    const isPlacingCastleWall =
      isCastleWallPiece &&
      isSupportAcceptedByStrictPlacement &&
      isSpaceFree &&
      isVerticalClearanceForPiece
    if (isPlacingCastleWall || permissive) {
      newHexIds.forEach((newHexID, i) => {
        const hexUnderneath = newBoardHexes?.[underHexIds[i]]
        const isHexUnderneathCastleBase = hexUnderneath?.pieceID.includes(
          PiecePrefixes.castleBase,
        )
        const wallAltitude = isHexUnderneathCastleBase
          ? placementAltitude
          : newPieceAltitude
        const obstacleHeight =
          piece.height -
          (isHexUnderneathCastleBase || isSolidUnderAll || isEmptyUnderAll
            ? 0
            : 1)
        if (isHexUnderneathCastleBase) {
          /* 
           A naked castle-base (which is rare and weird) is a piece we track.
           But once a wall is placed on the base, we only track the wall piece, and overwrite the base piece.
           That is the wall standing where it belongs, so the base isn't displaced (no conflict).
           */
          claimedHexIDs.push(hexUnderneath.id)
          newBoardHexes[hexUnderneath.id] = {
            id: hexUnderneath.id,
            q: piecePlaneCoords[i].q,
            r: piecePlaneCoords[i].r,
            s: piecePlaneCoords[i].s,
            altitude: wallAltitude,
            terrain: piece.terrain,
            pieceID,
            boardPieceUID: uid,
            inventoryID: piece.id,
            pieceRotation: rotation,
            isObstacleOrigin: i === 0, // first hex marks the wall/arch model
            isObstacleAuxiliary: i !== 0, // arches have 2 aux hexes that render only an under-hex-cap
            obstacleHeight,
          }
        } else {
          // remove the cap from land hex below
          if (hexUnderneath) clearCap(hexUnderneath.id)
          trackDisplaced(newHexID)
          newBoardHexes[newHexID] = {
            id: newHexID,
            q: piecePlaneCoords[i].q,
            r: piecePlaneCoords[i].r,
            s: piecePlaneCoords[i].s,
            altitude: wallAltitude,
            terrain: piece.terrain,
            pieceID,
            boardPieceUID: uid,
            inventoryID: piece.id,
            pieceRotation: rotation,
            isObstacleOrigin: i === 0, // The first boardHex is marked to render the obstacle model
            isObstacleAuxiliary: i !== 0,
            obstacleHeight,
          }
        }

        // vertical clearances will be adjusted to start lower if placing on a base
        Array(obstacleHeight)
          .fill(0)
          .forEach((_, j) => {
            // For some reason castle walls don't ignore the first one, perhaps accounted for upstream
            const clearanceHexAltitude = wallAltitude + 1 + j
            const clearanceID = genBoardHexID({
              ...piecePlaneCoords[i],
              altitude: clearanceHexAltitude,
            })
            trackDisplaced(clearanceID)
            newBoardHexes[clearanceID] = {
              id: clearanceID,
              q: piecePlaneCoords[i].q,
              r: piecePlaneCoords[i].r,
              s: piecePlaneCoords[i].s,
              altitude: clearanceHexAltitude,
              terrain: piece.terrain,
              pieceID,
              boardPieceUID: uid,
              inventoryID: piece.id,
              pieceRotation: rotation,
              isVerticalClearanceHex: true,
            }
          })
      })
      // add the new piece
      addBoardPiece(rotation)
    } else {
      if (!isSupportAcceptedByStrictPlacement) {
        addPieceError = {
          message:
            'Castle wall must be supported by solid terrain, the table, or existing castle pieces',
        }
      }
      if (!isSpaceFree) {
        addPieceError = { message: 'No space free for castle wall' }
      }
      if (!isVerticalClearanceForPiece) {
        addPieceError = {
          message: 'Not enough vertical clearance for castle wall',
        }
      }
    }
  }
  // WALLWALK ONTO WALL
  else if (isWallWalkOnWallType && (isSpaceFree || permissive)) {
    newHexIds.forEach((newHexID, iForEach) => {
      const hexAbove = newBoardHexes?.[overHexIds[iForEach]]
      const isSolidAbove = isSolidTerrainHex(hexAbove?.terrain)
      trackDisplaced(newHexID)
      newBoardHexes[newHexID] = {
        id: newHexID,
        q: piecePlaneCoords[iForEach].q,
        r: piecePlaneCoords[iForEach].r,
        s: piecePlaneCoords[iForEach].s,
        altitude: newPieceAltitude,
        terrain: piece.terrain,
        pieceID,
        boardPieceUID: uid,
        inventoryID: piece.id,
        pieceRotation: rotation,
        isCap: !isSolidAbove,
        isObstacleOrigin: iForEach === 0, // mark subterrain origin hex
        isObstacleAuxiliary: iForEach !== 0, // mark non-origin hex
      }
    })
    // add the new piece
    addBoardPiece(rotation)
  }
  // OBSTACLES: trees, bushes, palms, glaciers, outcrops, laurPillar
  else if (piece.isObstaclePiece && (isPlacingObstacle || permissive)) {
    const openBaseHexIndices = new Set(openBaseHexTemplates[piece.id] ?? [])
    newHexIds.forEach((newHexID, i) => {
      const isOpenBaseHex = openBaseHexIndices.has(i)
      // A template range that starts above level 1 (Ship Bow figurehead) leaves
      // the lower levels completely free: no base hex, no cap cleared.
      const isRangeAboveBase = isHexBaseLevelOpen(piece.id, i)
      const hexUnderneath = newBoardHexes?.[underHexIds[i]]
      // remove caps covered by this obstacle (open base hexes leave the cap below intact)
      if (hexUnderneath && !isOpenBaseHex && !isRangeAboveBase) {
        clearCap(hexUnderneath.id)
      }
      // write in the new base level hexes (origin+auxiliaries)
      if (!isRangeAboveBase) {
        trackDisplaced(newHexID)
        newBoardHexes[newHexID] = {
          id: newHexID,
          q: piecePlaneCoords[i].q,
          r: piecePlaneCoords[i].r,
          s: piecePlaneCoords[i].s,
          altitude: newPieceAltitude,
          terrain: piece.terrain,
          pieceID,
          boardPieceUID: uid,
          inventoryID: piece.id,
          pieceRotation: rotation,
          isObstacleOrigin: i === 0, //only the first hex is an origin (because we made the template arrays this way. with origin hex at index 0)
          isObstacleAuxiliary: i !== 0 && !isOpenBaseHex, // big tree, glaciers/outcrops, have aux hexes that render only a cap
          isVerticalClearanceHex: isOpenBaseHex,
          obstacleHeight: piece.height,
        }
      }
      //  if we have a vertical obstruction template for an obstacle, use it, otherwise use its height
      if (verticalObstructionTemplates[piece.id]) {
        try {
          // write in vertical clearances for the different parts of obstacle
          getHexObstructionOffsets(piece, i).forEach((j) => {
            if (j === 0) {
              // SKIP the first hex, it's the obstacle origin/auxiliary hex
              return
            }
            const clearanceHexAltitude = newPieceAltitude + j
            const clearanceID = genBoardHexID({
              ...piecePlaneCoords[i],
              altitude: clearanceHexAltitude,
            })
            if (!newBoardHexes[clearanceID] || permissive) {
              // BUGFIX: only write in vertical clearance if nothing is already there? But...this seems an incomplete solution
              trackDisplaced(clearanceID)
              newBoardHexes[clearanceID] = {
                id: clearanceID,
                q: piecePlaneCoords[i].q,
                r: piecePlaneCoords[i].r,
                s: piecePlaneCoords[i].s,
                altitude: clearanceHexAltitude,
                terrain: piece.terrain,
                pieceID,
                boardPieceUID: uid,
                inventoryID: piece.id,
                pieceRotation: rotation,
                isVerticalClearanceHex: true,
              }
            }
          })
        } catch (error) {
          addPieceError = {
            message: 'Failed to fill out vertical obstruction for obstacle',
            error,
          }
        }
      } else {
        try {
          // write in the new vertical clearances, this will block some pieces at these coordinates
          Array(piece.height)
            .fill(0)
            .forEach((_, j) => {
              if (j === 0) {
                // SKIP the first hex, it's the obstacle origin/auxiliary hex
                return
              }
              const clearanceHexAltitude = newPieceAltitude + j
              const clearanceID = genBoardHexID({
                ...piecePlaneCoords[i],
                altitude: clearanceHexAltitude,
              })
              trackDisplaced(clearanceID)
              newBoardHexes[clearanceID] = {
                id: clearanceID,
                q: piecePlaneCoords[i].q,
                r: piecePlaneCoords[i].r,
                s: piecePlaneCoords[i].s,
                altitude: clearanceHexAltitude,
                terrain: piece.terrain,
                pieceID,
                boardPieceUID: uid,
                inventoryID: piece.id,
                pieceRotation: rotation,
                isVerticalClearanceHex: true,
              }
            })
        } catch (error) {
          addPieceError = {
            message: 'Failed placing vertical clearance for obstacle',
            error,
          }
        }
      }
    })

    // add the new piece
    addBoardPiece(rotation)
  } else if (piece.isObstaclePiece && !permissive) {
    if (!isSpaceFree) {
      addPieceError = { message: 'Not enough space for obstacle' }
    }
    if (!isVerticalClearanceForPiece) {
      addPieceError = { message: 'Not enough vertical clearance for obstacle' }
    }
    if (!isSupportAcceptedByStrictPlacement) {
      addPieceError = { message: 'Obstacle is not supported there' }
    }
  }
  // LAND
  else if (isPlacingLandTile) {
    // castle-wallwalk placed here as normal land
    const isLandPieceSupported = isSupportAcceptedByStrictPlacement
    if ((isSpaceFree && isLandPieceSupported) || permissive) {
      try {
        newHexIds.forEach((newHexID, iForEach) => {
          const hexUnderneath = newBoardHexes?.[underHexIds[iForEach]]
          const hexAbove = newBoardHexes?.[overHexIds[iForEach]]
          const isSolidOrFluidAbove =
            isSolidTerrainHex(hexAbove?.terrain) ||
            isFluidTerrainHex(hexAbove?.terrain)
          if (hexUnderneath) {
            // solids and fluids can replace the cap below (fluid-on-fluid included)
            // remove cap beneath this land hex
            clearCap(hexUnderneath.id)
          }

          trackDisplaced(newHexID)
          newBoardHexes[newHexID] = {
            id: newHexID,
            q: piecePlaneCoords[iForEach].q,
            r: piecePlaneCoords[iForEach].r,
            s: piecePlaneCoords[iForEach].s,
            altitude: newPieceAltitude,
            terrain: piece.terrain,
            pieceID,
            boardPieceUID: uid,
            inventoryID: piece.id,
            pieceRotation: rotation,
            isCap: !isSolidOrFluidAbove, // not a cap if solid/fluid hex directly above
            isObstacleOrigin: iForEach === 0, // mark subterrain origin hex
            isObstacleAuxiliary: iForEach !== 0, // mark non-origin hex
            interlockType: interlockTemplates[piece.template][iForEach],
            interlockRotation:
              interlockRotationTemplates[piece.template][iForEach],
          }
        })
      } catch (error) {
        addPieceError = { message: 'Could not place land tile', error }
      }
      // add the new piece
      addBoardPiece(rotation)
    } else {
      if (!isSpaceFree) {
        addPieceError = { message: 'No space free for land tile' }
      }
      if (!isLandPieceSupported) {
        addPieceError = { message: 'Land tile is not supported there' }
      }
    }
  }
  const hasBoardPiece = newBoardPieces.some((p) => p.uid === uid)
  if (hasBoardPiece) {
    // The cell rule: pairs that share an edge or node with an edges-and-nodes
    // piece at an overlapping level conflict, like two owners of one hex.
    const cellInput = {
      piece: {
        inventoryID: piece.id,
        pieceCoords: originOfTile,
        rotation,
        altitude: placementAltitude,
      },
      uid,
      writtenHexes: claimedHexIDs
        .map((id) => newBoardHexes[id])
        .filter((hex) => hex?.boardPieceUID === uid),
      boardHexes: conflictBoardHexes ?? boardHexes,
      boardPieces: conflictBoardPieces ?? boardPieces,
      reportConflict,
    }
    // The land attached pieces (ladders, rope ladders, battlements, road
    // walls) block, and ladders that do not plug together. Strict placement
    // refuses these.
    const blockedUIDs = findBlockedHexConflicts({
      ...cellInput,
      piece: {
        ...cellInput.piece,
        // The rotation a VirtualScape ladder or battlement is saved with.
        rotation:
          isLadderPieceID || isBattlementPieceID
            ? ladderBattlementPieceRotation
            : rotation,
      },
    })
    if (!permissive && blockedUIDs.length > 0) {
      return {
        newBoardHexes: clone(boardHexes),
        newBoardPieces: clone(boardPieces),
        error: {
          message: isBlockedHexesPieceID(piece.id)
            ? `Something is in the way of the ${piece.title.toLowerCase()}`
            : 'A ladder, battlement or road wall blocks that space',
        },
        displacedUIDs: [],
        surfaceAltitude: reportedSurfaceAltitude,
      }
    }
    for (const conflictUID of [
      ...findCellConflicts(cellInput, glyphsFollowLand),
      ...blockedUIDs,
    ]) {
      displacedUIDs.add(conflictUID)
    }
    shareEdgeNodeIndex(boardPieces, newBoardPieces, piece.id)
  }
  if (!hasBoardPiece && !addPieceError && !isDuplicateStartZone) {
    addPieceError = {
      message: `Unhandled piece placement for ${piece.id} (${piece.terrain})`,
    }
  }

  return {
    newBoardHexes: pendingBoardHexes
      ? Object.assign(boardHexes, pendingBoardHexes)
      : newBoardHexes,
    newBoardPieces,
    error: addPieceError,
    displacedUIDs: [...displacedUIDs],
    surfaceAltitude: reportedSurfaceAltitude,
  }
}

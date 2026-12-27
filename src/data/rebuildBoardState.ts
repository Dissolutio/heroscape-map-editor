import {
  type ConflictContact,
  type ReportConflict,
  hexConflictContact,
} from './conflictContact'
import getPieceTemplateCoords from './rotationTransforms'
import { HexTerrain, type MapState } from '../types'
import { normalizeBoardPieces } from '../utils/map-utils'
import { addPiece } from './addPiece'
import { piecesSoFar } from './pieces'
import {
  getIsBelowTable,
  getPieceFootprintCells,
  isBlockedHexesPieceID,
} from './hexGrid/pieceCells'
import { evaluateLaurAddonConflicts } from './laurAddonConflicts'
import { getPieceIdentityKey } from './duplicatePieces'
import type { ObjectiveMarker } from './objectiveMarkers'
import { getOverlayCellConflicts } from './overlayCellConflicts'

/** Just the list of conflicted piece uids from a full replay. */
export function computeConflictedPieceUIDs(
  boardPieces: MapState['boardPieces'],
  glyphsFollowLand = true,
  objectiveMarkers: readonly ObjectiveMarker[] = [],
) {
  const { conflictedPieceUIDs } = rebuildBoardStateFromPieces(
    boardPieces,
    {},
    glyphsFollowLand,
    objectiveMarkers,
  )
  return conflictedPieceUIDs
}

/**
 * Replay `boardPieces`, in array order, onto an empty board using permissive
 * placement (the same mode the app paints and loads with), and report which
 * pieces ended up in conflict.
 *
 * Rules this encodes, which the tests in src/__tests__/replay-conflicts.test.ts
 * pin down:
 *  - A hex has one owner, so a later piece takes over a contested hex and both
 *    it and the piece it displaced are reported as conflicted.
 *  - Pieces whose inventoryID is not registered are skipped (and therefore
 *    absent from the returned boardPieces).
 *  - A rope ladder that reaches below the table conflicts on its own: the
 *    table is not a piece.
 *  - Laur add-on edges and verified footprints also contribute conflicts.
 *
 * (Moved verbatim out of store/map-slice.ts so it can be tested without
 * constructing the zustand store.)
 */
export function rebuildBoardStateFromPieces(
  boardPieces: MapState['boardPieces'],
  initialBoardHexes: MapState['boardHexes'] = {},
  glyphsFollowLand = true,
  objectiveMarkers: readonly ObjectiveMarker[] = [],
  reportConflict?: ReportConflict,
) {
  const conflicts = new Set<string>()
  let workingHexes: MapState['boardHexes'] = Object.fromEntries(
    Object.entries(initialBoardHexes)
      .filter(([, hex]) => !hex.boardPieceUID)
      .map(([id, hex]) => [
        id,
        hex.terrain === HexTerrain.empty ? { ...hex, isCap: true } : hex,
      ]),
  )
  let workingPieces: MapState['boardPieces'] = []
  const duplicateGroups = reportConflict
    ? new Map<string, string[]>()
    : undefined
  const firstPieceByIdentity = new Map<string, string>()
  let hasBlockingPiece = false

  for (const boardPiece of normalizeBoardPieces(boardPieces)) {
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) continue
    const identity = getPieceIdentityKey(boardPiece)
    const earlierUID = firstPieceByIdentity.get(identity)
    if (earlierUID) {
      conflicts.add(earlierUID)
      conflicts.add(boardPiece.uid)
      if (reportConflict) {
        const cells = getPieceFootprintCells(boardPiece)
        const contacts = cells.length
          ? cells
          : getPieceTemplateCoords({
              clickedHex: boardPiece.pieceCoords,
              rotation: boardPiece.rotation,
              template: piece.template,
              isVsTile: false,
            }).map((hex) => hexConflictContact(hex, boardPiece.altitude))
        for (const previous of duplicateGroups?.get(identity) ?? [earlierUID]) {
          for (const contact of contacts.length
            ? contacts
            : [
                hexConflictContact(boardPiece.pieceCoords, boardPiece.altitude),
              ]) {
            reportConflict(previous, boardPiece.uid, contact)
          }
        }
      }
    } else {
      firstPieceByIdentity.set(identity, boardPiece.uid)
    }

    if (duplicateGroups) {
      const group = duplicateGroups.get(identity)
      if (group) group.push(boardPiece.uid)
      else duplicateGroups.set(identity, [boardPiece.uid])
    }

    const result = addPiece({
      piece,
      boardHexes: workingHexes,
      boardPieces: workingPieces,
      pieceCoords: boardPiece.pieceCoords,
      placementAltitude: boardPiece.altitude,
      rotation: boardPiece.rotation,
      isVsTile: false,
      uid: boardPiece.uid,
      permissive: true,
      allowDuplicate: true,
      glyphsFollowLand,
      reportConflict,
      reuseBoardHexes: hasBlockingPiece ? 'after-blockers' : 'before-blockers',
    })
    hasBlockingPiece ||= isBlockedHexesPieceID(piece.id)

    workingHexes = result.newBoardHexes
    workingPieces = result.newBoardPieces
    for (const displacedUID of result.displacedUIDs ?? []) {
      conflicts.add(displacedUID)
      conflicts.add(boardPiece.uid)
    }
    if (getIsBelowTable(boardPiece)) {
      conflicts.add(boardPiece.uid)
      if (reportConflict) {
        for (const { cell, bottom, top } of getPieceFootprintCells(
          boardPiece,
        )) {
          if (Math.floor(bottom) < 0)
            reportConflict(boardPiece.uid, null, {
              cell,
              bottom,
              top: Math.min(top, 0),
            })
        }
      }
    }
  }

  for (const uid of evaluateLaurAddonConflicts(
    workingPieces,
    workingHexes,
    reportConflict,
  )) {
    conflicts.add(uid)
  }
  for (const uid of getOverlayCellConflicts({
    boardPieces: workingPieces,
    boardHexes: workingHexes,
    objectiveMarkers,
    followLand: glyphsFollowLand,
    reportConflict,
  })) {
    conflicts.add(uid)
  }

  return {
    boardHexes: workingHexes,
    boardPieces: workingPieces,
    conflictedPieceUIDs: [...conflicts],
  }
}

export type PieceConflict = {
  otherUID: string | null
  contacts: readonly ConflictContact[]
}

/** Replay the canonical rules with contact reporting enabled for one piece. */
export function getPieceConflicts(
  boardPieces: MapState['boardPieces'],
  uid: string,
  glyphsFollowLand = true,
  objectiveMarkers: readonly ObjectiveMarker[] = [],
): PieceConflict[] {
  const contactsByOtherUID = new Map<
    string | null,
    Map<string, ConflictContact>
  >()
  rebuildBoardStateFromPieces(
    boardPieces,
    {},
    glyphsFollowLand,
    objectiveMarkers,
    (first, second, contact) => {
      if (uid !== first && uid !== second) return
      const other = uid === first ? second : first
      let contacts = contactsByOtherUID.get(other)
      if (!contacts) {
        contacts = new Map()
        contactsByOtherUID.set(other, contacts)
      }
      const { cell, bottom, top } = contact
      contacts.set(`${cell}/${bottom}/${top}`, { cell, bottom, top })
    },
  )
  return [...contactsByOtherUID].map(([otherUID, contacts]) => ({
    otherUID,
    contacts: [...contacts.values()],
  }))
}

import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from '../data/objectiveMarkers'
import { useSyncExternalStore } from 'react'
import { addPiece } from '../data/addPiece'
import type { ConflictContact } from '../data/conflictContact'
import {
  getConflictOffsets,
  type ConflictOffset,
} from '../data/conflictOffsets'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import {
  getPieceConflicts,
  type PieceConflict,
} from '../data/rebuildBoardState'
import getPieceTemplateCoords from '../data/rotationTransforms'
import useBoundStore from '../store/store'
import type { BoardHexes, BoardPiece, BoardPieces } from '../types'
import { HEXGRID_HEX_HEIGHT, HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'

export type InspectionPiece = {
  piece: BoardPiece
  boardHexes: BoardHexes
  contacts: readonly ConflictContact[]
  marker?: ObjectiveMarker
  offset: ConflictOffset
}
type Inspection = {
  pieces: InspectionPiece[]
  label: string
  closing: boolean
}
export const INSPECTION_DURATION_MS = 240
let inspection: Inspection | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getConflictInspection = () => inspection
export function useConflictInspection() {
  const current = useSyncExternalStore(
    subscribe,
    getConflictInspection,
    getConflictInspection,
  )
  const capture = useBoundStore((state) => state.isTakingPicture)
  return capture ? null : current
}
function publish(value: Inspection | null) {
  inspection = value
  for (const listener of listeners) listener()
}

export function closeConflictInspection() {
  if (!inspection || inspection.closing) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    publish(null)
    return
  }
  publish({ ...inspection, closing: true })
  timer = setTimeout(() => publish(null), INSPECTION_DURATION_MS + 34)
}

let cachedState: ReturnType<typeof useBoundStore.getState> | undefined
const cached = new Map<string, PieceConflict[]>()
export function getPlacedPieceConflicts(uid: string) {
  const state = useBoundStore.getState()
  if (
    cachedState?.boardPieces !== state.boardPieces ||
    cachedState?.isOverlayPiecesFollowLand !==
      state.isOverlayPiecesFollowLand ||
    cachedState?.hexMap.objectiveMarkers !== state.hexMap.objectiveMarkers
  ) {
    cached.clear()
    cachedState = state
  }
  let details = cached.get(uid)
  if (!details) {
    details = getPieceConflicts(
      state.boardPieces,
      uid,
      state.isOverlayPiecesFollowLand,
      state.hexMap.objectiveMarkers,
    )
    cached.set(uid, details)
  }
  return details
}

function bounds(piece: BoardPiece, definition: (typeof piecesSoFar)[string]) {
  const cells = getPieceFootprintCells(piece)
  const coords = getPieceTemplateCoords({
    clickedHex: piece.pieceCoords,
    rotation: piece.rotation,
    template: definition.template,
    isVsTile: false,
  })
  const points = [
    ...coords,
    ...cells.flatMap(({ hexes }) => hexes),
    piece.pieceCoords,
  ].map((hex) => getBoardHex3DCoords({ ...hex, altitude: 0 }))
  const middle = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2
  const x = middle(points.map(({ x }) => x))
  const z = middle(points.map(({ z }) => z))
  return {
    uid: piece.uid,
    x,
    z,
    radius:
      Math.max(...points.map((point) => Math.hypot(point.x - x, point.z - z))) +
      HEXGRID_HEX_RADIUS,
    bottom:
      Math.min(piece.altitude, ...cells.map(({ bottom }) => bottom)) *
      HEXGRID_HEX_HEIGHT,
    top:
      Math.max(
        piece.altitude + (definition.height ?? 1),
        ...cells.map(({ top }) => top),
      ) * HEXGRID_HEX_HEIGHT,
  }
}

function buildVisualHexes(
  piece: BoardPiece,
  boardHexes: BoardHexes,
  boardPieces: BoardPieces,
  glyphsFollowLand: boolean,
) {
  const definition = piecesSoFar[piece.inventoryID]
  if (!definition) return {}
  // Restore any cells a later piece overwrote, keeping the original support.
  const { newBoardHexes } = addPiece({
    piece: definition,
    boardHexes: Object.fromEntries(
      Object.entries(boardHexes).filter(
        ([, hex]) => hex.boardPieceUID !== piece.uid,
      ),
    ),
    boardPieces: boardPieces.filter(({ uid }) => uid !== piece.uid),
    pieceCoords: piece.pieceCoords,
    placementAltitude: piece.altitude,
    rotation: piece.rotation,
    uid: piece.uid,
    isVsTile: false,
    permissive: true,
    allowDuplicate: true,
    glyphsFollowLand,
  })
  return Object.fromEntries(
    Object.entries(newBoardHexes).filter(
      ([, hex]) => hex.boardPieceUID === piece.uid,
    ),
  )
}

export function openConflictInspection(uid: string) {
  const state = useBoundStore.getState()
  const focus = state.boardPieces.find((piece) => piece.uid === uid)
  const definition = focus && piecesSoFar[focus.inventoryID]
  if (!focus || !definition || !state.conflictedPieceUIDs.includes(uid)) return
  const conflicts = getPlacedPieceConflicts(uid)
  if (!conflicts.length) return
  const byUID = new Map(state.boardPieces.map((piece) => [piece.uid, piece]))
  const markers = new Map(
    state.hexMap.objectiveMarkers?.map((marker) => [marker.uid, marker]),
  )
  const peers = conflicts.flatMap(
    ({
      otherUID,
      contacts,
    }): Array<Pick<InspectionPiece, 'piece' | 'marker' | 'contacts'>> => {
      if (!otherUID) return []
      const piece = byUID.get(otherUID)
      if (piece && piecesSoFar[piece.inventoryID]) return [{ piece, contacts }]
      const marker = markers.get(otherUID)
      if (!marker) return []
      return [
        {
          piece: {
            uid: marker.uid,
            inventoryID: '',
            pieceCoords: marker.anchor,
            altitude: marker.anchor.altitude,
            rotation: marker.rotation,
          },
          marker,
          contacts,
        },
      ]
    },
  )
  const offsets = getConflictOffsets(
    bounds(focus, definition),
    peers.map(({ piece, marker }) => {
      if (!marker) return bounds(piece, piecesSoFar[piece.inventoryID])
      const points = getObjectiveMarkerFootprint(marker).map((coords) =>
        getBoardHex3DCoords({ ...coords, altitude: marker.anchor.altitude }),
      )
      const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
      const z = points.reduce((sum, point) => sum + point.z, 0) / points.length
      return {
        uid: marker.uid,
        x,
        z,
        radius:
          HEXGRID_HEX_RADIUS +
          Math.max(
            ...points.map((point) => Math.hypot(point.x - x, point.z - z)),
          ),
        bottom: marker.anchor.altitude * HEXGRID_HEX_HEIGHT,
        top: marker.anchor.altitude * HEXGRID_HEX_HEIGHT + 0.1,
      }
    }),
    conflicts.some(({ otherUID }) => otherUID === null),
  )
  const names = conflicts.map(({ otherUID }) => {
    if (!otherUID) return 'table'
    const piece = byUID.get(otherUID)
    if (piece) return piecesSoFar[piece.inventoryID]?.title ?? piece.inventoryID
    return (
      state.hexMap.objectiveMarkers?.find((marker) => marker.uid === otherUID)
        ?.name ?? 'objective marker'
    )
  })
  const subjects: Array<
    Pick<InspectionPiece, 'piece' | 'marker' | 'contacts'>
  > = [
    { piece: focus, contacts: conflicts.flatMap(({ contacts }) => contacts) },
    ...peers,
  ]
  const pieces = subjects.map(({ piece, contacts, marker }) => ({
    piece,
    marker,
    contacts,
    offset: offsets.get(piece.uid) ?? { x: 0, y: 0, z: 0 },
    boardHexes: buildVisualHexes(
      piece,
      state.boardHexes,
      state.boardPieces,
      state.isOverlayPiecesFollowLand,
    ),
  }))
  clearTimeout(timer)
  publish({
    pieces,
    label: `${definition.title} and ${[...new Set(names)].join(', ')}`,
    closing: false,
  })
}

export function getConflictPeerNames(uid: string) {
  const state = useBoundStore.getState()
  const pieces = new Map(
    state.boardPieces.map((piece) => [piece.uid, piece.inventoryID]),
  )
  return [
    ...new Set(
      getPlacedPieceConflicts(uid).map(({ otherUID }) => {
        if (!otherUID) return 'table'
        const inventoryID = pieces.get(otherUID)
        return inventoryID
          ? (piecesSoFar[inventoryID]?.title ?? inventoryID)
          : (state.hexMap.objectiveMarkers?.find(
              (marker) => marker.uid === otherUID,
            )?.name ?? 'objective marker')
      }),
    ),
  ]
}

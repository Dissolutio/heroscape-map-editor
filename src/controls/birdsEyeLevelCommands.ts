import { enqueueSnackbar } from 'notistack'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import {
  getBirdsEyeLevels,
  planBirdsEyeLevelMove,
} from '../data/birdsEyeLevelCommands'
import { mapTableHexes } from '../data/fitMapToPieces'
import {
  getMarkerSurfaceMessage,
  getObjectiveMarkerPlacementStatus,
} from '../data/objectiveMarkerPlacement'
import { getMarkerTargetAltitude, getOverlayLevel } from '../data/overlayLevels'
import { piecesSoFar } from '../data/pieces'
import { getPieceDisplayedLevel } from '../data/placementLevels'
import useBoundStore from '../store/store'

export function navigateBirdsEyeLevel(direction: 1 | -1) {
  const state = useBoundStore.getState()
  const { levels } = getBirdsEyeLevels(
    { boardHexes: state.boardHexes, boardPieces: state.boardPieces },
    state.viewingLevel,
    state.hexMap.objectiveMarkers,
  )
  const target =
    direction === 1
      ? levels.find((level) => level > state.viewingLevel)
      : levels.filter((level) => level < state.viewingLevel).pop()
  if (target !== undefined) state.toggleViewingLevel(target)
}

export function moveSelectedBirdsEyeLevel(direction: 1 | -1) {
  const state = useBoundStore.getState()
  const board = {
    boardHexes: state.boardHexes,
    boardPieces: state.boardPieces,
    hexMap: state.hexMap,
    setsUsed: state.hexMap.setsUsed,
    conflictedPieceUIDs: state.conflictedPieceUIDs,
  }
  const selected = includeCastleBaseWallPairs(
    state.boardPieces.filter((piece) =>
      state.selectedPieceIDs.includes(piece.uid),
    ),
    state.boardPieces,
  )
  const anchor = selected.find(
    (piece) =>
      piece.uid === state.selectedPieceIDs[state.selectedPieceIDs.length - 1],
  )
  const anchorPiece = anchor && piecesSoFar[anchor.inventoryID]
  const marker = state.hexMap.objectiveMarkers?.find(
    (candidate) => candidate.uid === state.selectedObjectiveMarkerUID,
  )
  const current = marker
    ? getOverlayLevel(marker.anchor.altitude)
    : anchor && anchorPiece
      ? getPieceDisplayedLevel(anchorPiece, anchor, board)
      : state.viewingLevel
  const { levels } = getBirdsEyeLevels(
    board,
    current,
    state.hexMap.objectiveMarkers,
  )
  const index = levels.indexOf(current)
  const target = levels[index + direction]
  if (target === undefined) return

  const warn = (message: string) =>
    enqueueSnackbar({ message, variant: 'warning', autoHideDuration: 5000 })

  if (marker) {
    const updated = {
      ...marker,
      anchor: {
        ...marker.anchor,
        altitude: getMarkerTargetAltitude(
          { mode: 'exact', displayedLevel: target },
          marker.anchor.altitude,
          marker.anchor,
          state.boardHexes,
        ),
      },
    }
    const placement = getObjectiveMarkerPlacementStatus({
      marker: updated,
      boardHexes: state.boardHexes,
      boardPieces: state.boardPieces,
      markers: state.hexMap.objectiveMarkers ?? [],
      mapHexIDs: mapTableHexes(state.hexMap),
      hexMap: state.hexMap,
      followLand: state.isOverlayPiecesFollowLand,
    })
    if (placement.status === 'blocked') {
      warn(getMarkerSurfaceMessage('birdsEye'))
      return
    }
    state.moveObjectiveMarker(marker.uid, updated.anchor)
  } else if (anchor) {
    const plan = planBirdsEyeLevelMove(board, selected, anchor.uid, target)
    if ('error' in plan) {
      warn(plan.error)
      return
    }
    state.movePieces({
      moves: plan.moves,
      keepMovedOverlaysAtRequestedLevel: true,
    })
  }
  useBoundStore.getState().toggleViewingLevel(target)
}

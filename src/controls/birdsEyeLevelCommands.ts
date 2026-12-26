import { finishPendingTurn } from './pendingTurn'
import { enqueueSnackbar } from 'notistack'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import {
  getBirdsEyeLevels,
  planBirdsEyeLevelMove,
} from '../data/birdsEyeLevelCommands'
import { mapTableHexes } from '../data/fitMapToPieces'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import { piecesSoFar } from '../data/pieces'
import { getPieceDisplayedLevel } from '../data/placementLevels'
import useBoundStore from '../store/store'

export function navigateBirdsEyeLevel(direction: 1 | -1) {
  finishPendingTurn()
  const state = useBoundStore.getState()
  const { levels } = getBirdsEyeLevels(
    { boardHexes: state.boardHexes, boardPieces: state.boardPieces },
    state.viewingLevel,
    false,
  )
  const target =
    direction === 1
      ? levels.find((level) => level > state.viewingLevel)
      : levels.filter((level) => level < state.viewingLevel).pop()
  if (target !== undefined) state.toggleViewingLevel(target)
}

export function moveSelectedBirdsEyeLevel(direction: 1 | -1) {
  finishPendingTurn()
  const state = useBoundStore.getState()
  const board = {
    boardHexes: state.boardHexes,
    boardPieces: state.boardPieces,
    hexMap: state.hexMap,
    setsUsed: state.hexMap.setsUsed,
    conflictedPieceUIDs: state.conflictedPieceUIDs,
  }
  const selected = includeFortressBannerPairs(
    includeCastleBaseWallPairs(
      state.boardPieces.filter((piece) =>
        state.selectedPieceIDs.includes(piece.uid),
      ),
      state.boardPieces,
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
  const current =
    marker?.anchor.altitude ??
    (anchor && anchorPiece
      ? getPieceDisplayedLevel(anchorPiece, anchor, board)
      : state.viewingLevel)
  const { levels } = getBirdsEyeLevels(
    board,
    current,
    Boolean(anchor || marker),
  )
  const index = levels.indexOf(current)
  const target = levels[index + direction]
  if (target === undefined) return

  const warn = (message: string) =>
    enqueueSnackbar({ message, variant: 'warning', autoHideDuration: 5000 })

  if (marker) {
    const updated = {
      ...marker,
      anchor: { ...marker.anchor, altitude: target },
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
      warn('Markers must fit on a supported space.')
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

import { enqueueSnackbar } from 'notistack'
import { getGroupRotationBlockedReason } from '../data/evaluateGroupRotation'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import { piecesSoFar } from '../data/pieces'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import {
  type PlacementBlockedReason,
  hangsOffMap,
  isOutsideInfiniteMapCoordinateLimit,
  placementBlockedMessages,
} from '../data/placement'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import {
  isRotationPivotAtPieceOrigin,
  isRotationPivotEnabled,
  resolveRotationPivot,
} from '../data/rotationPivot'
import useBoundStore from '../store/store'
import {
  getRotationByListStep,
  hasIntegerRotationSteps,
} from './getPossibleRotationsForPenMode'

/**
 * `previewNext` is for the readout's rotate buttons: after rotating it shows a
 * ghost of the next click's result, which the button clears on mouse leave.
 * Hotkeys have no mouse leave, so they must not leave a preview behind.
 */
export function rotateSelectedPieces(
  direction: 1 | -1,
  { previewNext = false }: { previewNext?: boolean } = {},
) {
  const {
    boardPieces,
    boardHexes,
    hexMap,
    selectedPieceIDs,
    cameraMode,
    isTouchFirst,
    rotationPivot: storedRotationPivot,
    movePieces,
    setPiecePreviews,
  } = useBoundStore.getState()
  const selectedBoardPieces = includeCastleBaseWallPairs(
    boardPieces.filter((piece) => selectedPieceIDs.includes(piece.uid)),
    boardPieces,
  )
  const groupRotationPivot = resolveRotationPivot(
    selectedPieceIDs,
    boardPieces,
    boardHexes,
    storedRotationPivot,
  )
  const firstBp = selectedBoardPieces[0]
  if (!firstBp) return

  const showBlockedRotation = (reason?: PlacementBlockedReason) => {
    enqueueSnackbar({
      message: reason
        ? placementBlockedMessages[reason]
        : 'That rotation is blocked.',
      variant: 'warning',
      autoHideDuration: 5000,
    })
  }

  const isMulti = selectedBoardPieces.length > 1
  const hasNonOriginPivot =
    !isMulti &&
    groupRotationPivot !== undefined &&
    !isRotationPivotAtPieceOrigin(
      firstBp.pieceCoords,
      groupRotationPivot.coords,
    )

  if (!isRotationPivotEnabled({ cameraMode, isTouchFirst })) {
    const targetRotations = new Map(
      selectedBoardPieces.map((piece) => [
        piece.uid,
        getRotationByListStep(piece.inventoryID, piece.rotation, direction),
      ]),
    )
    const moves = rotatePiecesInPlace(
      selectedBoardPieces,
      targetRotations,
      direction,
    )
    const blockedReason = getGroupRotationBlockedReason(
      { boardHexes, boardPieces, hexMap },
      selectedBoardPieces,
      moves,
    )
    if (blockedReason) {
      showBlockedRotation(blockedReason)
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(null)
    movePieces({
      moves,
      ...(cameraMode === 'birdsEye' ? { preserveExactLevels: true } : {}),
    })
    return
  }

  if (isMulti || hasNonOriginPivot) {
    if (hasNonOriginPivot && !hasIntegerRotationSteps(firstBp.inventoryID)) {
      showBlockedRotation()
      setPiecePreviews(null)
      return
    }

    const moves = rotateGroupAroundPivot(
      selectedBoardPieces,
      groupRotationPivot?.coords ??
        selectedPieceIDs[selectedPieceIDs.length - 1],
      direction,
    )
    const blockedReason = getGroupRotationBlockedReason(
      { boardHexes, boardPieces, hexMap },
      selectedBoardPieces,
      moves,
    )
    if (blockedReason) {
      showBlockedRotation(blockedReason)
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(null)
    movePieces({ moves, preserveRotationPivot: true })
    return
  }

  const moves = selectedBoardPieces.map((piece) => ({
    uid: piece.uid,
    newPieceCoords: piece.pieceCoords,
    newRotation: getRotationByListStep(
      piece.inventoryID,
      piece.rotation,
      direction,
    ),
  }))
  const singlePiece = piecesSoFar[firstBp.inventoryID]
  if (!singlePiece) {
    throw new Error(`Missing piece definition for ${firstBp.inventoryID}`)
  }
  const move = moves[0]
  if (
    move &&
    isOutsideInfiniteMapCoordinateLimit(hexMap, {
      piece: singlePiece,
      coords: move.newPieceCoords,
      rotation: move.newRotation ?? firstBp.rotation,
    })
  ) {
    showBlockedRotation('coordinateLimit')
    setPiecePreviews(null)
    return
  }
  if (
    move &&
    hangsOffMap(
      boardHexes,
      {
        piece: singlePiece,
        coords: move.newPieceCoords,
        rotation: move.newRotation ?? firstBp.rotation,
      },
      hexMap,
    )
  ) {
    showBlockedRotation('offMap')
    setPiecePreviews(null)
    return
  }
  setPiecePreviews(null)
  movePieces({ moves })
  if (!previewNext) return
  setPiecePreviews(
    selectedBoardPieces.map((piece) => ({
      ...piece,
      rotation: getRotationByListStep(
        piece.inventoryID,
        piece.rotation,
        direction,
        2,
      ),
    })),
  )
}

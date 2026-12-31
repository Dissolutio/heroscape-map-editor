import { enqueueSnackbar } from 'notistack'
import { getGroupRotationBlockedReason } from '../data/evaluateGroupRotation'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import { piecesSoFar } from '../data/pieces'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import type { BoardPiece } from '../types'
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
  getLastSelectedPieceCoords,
  resolveRotationPivot,
} from '../data/rotationPivot'
import useBoundStore from '../store/store'
import {
  getPossibleRotationsForPenMode,
  getRotationByListStep,
  hasIntegerRotationSteps,
} from './getPossibleRotationsForPenMode'

function applyMovesToPieces(
  pieces: readonly BoardPiece[],
  moves: ReturnType<typeof rotateGroupAroundPivot>,
) {
  const movesByUID = new Map(moves.map((move) => [move.uid, move]))
  return pieces.map((piece) => {
    const move = movesByUID.get(piece.uid)
    return move
      ? {
          ...piece,
          pieceCoords: move.newPieceCoords,
          rotation: move.newRotation ?? piece.rotation,
        }
      : piece
  })
}

function rotateGroupBySteps(
  pieces: readonly BoardPiece[],
  pivot: string | BoardPiece['pieceCoords'],
  direction: 1 | -1,
  steps: number,
) {
  let rotatedPieces = [...pieces]
  let lastMoves: ReturnType<typeof rotateGroupAroundPivot> = []
  for (let index = 0; index < steps; index += 1) {
    lastMoves = rotateGroupAroundPivot(rotatedPieces, pivot, direction)
    rotatedPieces = applyMovesToPieces(rotatedPieces, lastMoves)
  }
  const lastMovesByUID = new Map(lastMoves.map((move) => [move.uid, move]))
  return pieces.map((piece) => {
    const rotated = rotatedPieces.find(({ uid }) => uid === piece.uid)
    const lastMove = lastMovesByUID.get(piece.uid)
    return {
      uid: piece.uid,
      newPieceCoords: rotated?.pieceCoords ?? piece.pieceCoords,
      newRotation: rotated?.rotation ?? piece.rotation,
      ...(lastMove?.newEdgeId === undefined
        ? {}
        : { newEdgeId: lastMove.newEdgeId }),
    }
  })
}

function rotateInPlaceBySteps(
  pieces: readonly BoardPiece[],
  direction: 1 | -1,
  steps: number,
) {
  let rotatedPieces = [...pieces]
  let lastMoves: ReturnType<typeof rotatePiecesInPlace> = []
  for (let index = 0; index < steps; index += 1) {
    const targetRotations = new Map(
      rotatedPieces.map((piece) => [
        piece.uid,
        getRotationByListStep(piece.inventoryID, piece.rotation, direction),
      ]),
    )
    lastMoves = rotatePiecesInPlace(rotatedPieces, targetRotations, direction)
    rotatedPieces = applyMovesToPieces(rotatedPieces, lastMoves)
  }
  const lastMovesByUID = new Map(lastMoves.map((move) => [move.uid, move]))
  return pieces.map((piece) => {
    const rotated = rotatedPieces.find(({ uid }) => uid === piece.uid)
    const lastMove = lastMovesByUID.get(piece.uid)
    return {
      uid: piece.uid,
      newPieceCoords: rotated?.pieceCoords ?? piece.pieceCoords,
      newRotation: rotated?.rotation ?? piece.rotation,
      ...(lastMove?.newEdgeId === undefined
        ? {}
        : { newEdgeId: lastMove.newEdgeId }),
    }
  })
}

/**
 * `previewNext` is for the readout's rotate buttons: after rotating it shows a
 * ghost of the next click's result, which the button clears on mouse leave.
 * Hotkeys have no mouse leave, so they must not leave a preview behind.
 */
export function rotateSelectedPieces(
  direction: 1 | -1,
  {
    previewNext = false,
    steps = 1,
    showBlocked = true,
  }: { previewNext?: boolean; steps?: number; showBlocked?: boolean } = {},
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
  const selectedBoardPieces = includeFortressBannerPairs(
    includeCastleBaseWallPairs(
      boardPieces.filter((piece) => selectedPieceIDs.includes(piece.uid)),
      boardPieces,
    ),
    boardPieces,
  )
  const groupRotationPivot = resolveRotationPivot(
    selectedPieceIDs,
    boardPieces,
    boardHexes,
    storedRotationPivot,
  )
  const firstBp = selectedBoardPieces[0]
  if (!firstBp) return false

  const showBlockedRotation = (reason?: PlacementBlockedReason) => {
    if (!showBlocked) return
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
    const moves = rotateInPlaceBySteps(selectedBoardPieces, direction, steps)
    const blockedReason = getGroupRotationBlockedReason(
      { boardHexes, boardPieces, hexMap },
      selectedBoardPieces,
      moves,
    )
    if (blockedReason) {
      showBlockedRotation(blockedReason)
      setPiecePreviews(null)
      return false
    }
    setPiecePreviews(null)
    movePieces({
      moves,
      ...(cameraMode === 'birdsEye' ? { preserveExactLevels: true } : {}),
    })
    return true
  }

  if (isMulti || hasNonOriginPivot) {
    if (hasNonOriginPivot && !hasIntegerRotationSteps(firstBp.inventoryID)) {
      showBlockedRotation()
      setPiecePreviews(null)
      return false
    }

    const moves = rotateGroupBySteps(
      selectedBoardPieces,
      groupRotationPivot?.coords ??
        getLastSelectedPieceCoords(selectedPieceIDs, boardPieces) ??
        firstBp.pieceCoords,
      direction,
      steps,
    )
    const blockedReason = getGroupRotationBlockedReason(
      { boardHexes, boardPieces, hexMap },
      selectedBoardPieces,
      moves,
    )
    if (blockedReason) {
      showBlockedRotation(blockedReason)
      setPiecePreviews(null)
      return false
    }
    setPiecePreviews(null)
    movePieces({ moves, preserveRotationPivot: true })
    return true
  }

  const moves = selectedBoardPieces.map((piece) => ({
    uid: piece.uid,
    newPieceCoords: piece.pieceCoords,
    newRotation: getRotationByListStep(
      piece.inventoryID,
      piece.rotation,
      direction,
      steps,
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
    return false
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
    return false
  }
  setPiecePreviews(null)
  movePieces({ moves })
  if (!previewNext) return true
  setPiecePreviews(
    selectedBoardPieces.map((piece) => ({
      ...piece,
      rotation: getRotationByListStep(
        piece.inventoryID,
        piece.rotation,
        direction,
        steps + 1,
      ),
    })),
  )
  return true
}

export function rotateSelectedPiecesWithWheel(direction: 1 | -1) {
  const { boardPieces, selectedPieceIDs } = useBoundStore.getState()
  const selectedPieces = boardPieces.filter((piece) =>
    selectedPieceIDs.includes(piece.uid),
  )
  const firstPiece = selectedPieces[0]
  if (!firstPiece) return false
  const maxSteps =
    selectedPieces.length > 1
      ? 6
      : getPossibleRotationsForPenMode(firstPiece.inventoryID).length
  for (let steps = 1; steps < maxSteps; steps += 1) {
    if (rotateSelectedPieces(direction, { steps, showBlocked: false })) {
      return true
    }
  }
  return false
}

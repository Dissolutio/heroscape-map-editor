import { Switch } from '@/components/ui/checkbox'
import { useMemo } from 'react'
import {
  getConflictPeerNames,
  openConflictInspection,
} from '../world/conflictInspection'
import { Button } from '@/components/ui/button'
import {
  MdAdd,
  MdDeleteOutline,
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdRotateRight,
} from 'react-icons/md'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode'
import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'
import { rotateSelectedPieces } from './rotateSelectedPieces'
import {
  hasCastleBaseWallPair,
  includeCastleBaseWallPairs,
} from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import { moveSelectedBirdsEyeLevel } from './birdsEyeLevelCommands'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'
import { getMostImportantPlacementPreviewProblem } from '../data/placementPreview'
import { selectWithEverythingOnTop } from '../selection/selectionMenuActions'

export function SelectedPieceToolbox({ onDone }: { onDone: () => void }) {
  const multi = useBoundStore((s) => s.isPhoneMultiSelect)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const selectedPieceIDs = useBoundStore((state) => state.selectedPieceIDs)
  const setSelectedPieceIDs = useBoundStore(
    (state) => state.setSelectedPieceIDs,
  )
  const movePieces = useBoundStore((state) => state.movePieces)
  const selectedPieces = boardPieces.filter((piece) =>
    selectedPieceIDs.includes(piece.uid),
  )
  const piecesOnTop = useMemo(
    () =>
      selectedPieceIDs.length
        ? selectWithEverythingOnTop(boardPieces, boardHexes, selectedPieceIDs)
        : [],
    [boardPieces, boardHexes, selectedPieceIDs],
  )
  const transformPieces = includeFortressBannerPairs(
    includeCastleBaseWallPairs(selectedPieces, boardPieces),
    boardPieces,
  )
  const hasCastlePair = hasCastleBaseWallPair(transformPieces, boardPieces)
  const conflictedPieceUIDs = useBoundStore(
    (state) => state.conflictedPieceUIDs,
  )
  const unsupportedPieceUIDs = useBoundStore(
    (state) => state.unsupportedPieceUIDs,
  )
  const dragPreview = useBoundStore((state) => state.dragPreview)
  const isDraggingPiece = useBoundStore((state) => state.isDraggingPiece)
  const isTouchFirst = useBoundStore((state) => state.isTouchFirst)
  const cameraMode = useBoundStore((state) => state.cameraMode)
  const firstPiece = selectedPieces[0]
  if (!firstPiece) return null

  const piece = piecesSoFar[firstPiece.inventoryID]
  const title =
    selectedPieces.length > 1
      ? `${selectedPieces.length} pieces selected`
      : (piece?.title ?? firstPiece.inventoryID)
  const problem = getSelectedPieceProblem(
    { boardHexes, boardPieces },
    selectedPieces,
    conflictedPieceUIDs,
    unsupportedPieceUIDs,
  )
  const isPhoneDrag = isTouchFirst && isDraggingPiece
  const dragDiagnostics =
    dragPreview?.members?.map(
      ({ status, reason, unsupported, unsupportedReason }) => ({
        status,
        reason,
        unsupported,
        unsupportedReason,
      }),
    ) ??
    (dragPreview?.status
      ? [
          {
            status: dragPreview.status,
            reason: dragPreview.reason,
            unsupported: false,
            unsupportedReason: undefined,
          },
        ]
      : [])
  const dragProblem =
    getMostImportantPlacementPreviewProblem(
      dragDiagnostics,
      cameraMode === 'birdsEye' ? 'exact' : 'smart',
    )?.problem ?? null
  const visibleProblem = isPhoneDrag ? dragProblem : problem
  const conflictedSelection =
    !isPhoneDrag && visibleProblem?.kind === 'conflicted'
      ? [...selectedPieceIDs]
          .reverse()
          .find((uid) => conflictedPieceUIDs.includes(uid))
      : undefined
  const peers = conflictedSelection
    ? getConflictPeerNames(conflictedSelection)
    : []
  const conflictLabel = peers.length
    ? `Conflicted: ${peers.join(', ')}`
    : visibleProblem?.text
  const canMoveDown = hasCastlePair
    ? transformPieces.every((selected) => selected.altitude > 0)
    : selectedPieces.some((selected) => selected.altitude > 0)
  const moveLevel = (delta: 1 | -1) => {
    // Bird's eye moves pieces to exact levels, explains refusals and keeps
    // the piece's level in view.
    if (useBoundStore.getState().cameraMode === 'birdsEye') {
      moveSelectedBirdsEyeLevel(delta)
      return
    }
    if (
      hasCastlePair &&
      transformPieces.some((selected) => selected.altitude + delta < 0)
    ) {
      return
    }
    movePieces({
      moves: transformPieces
        .filter((selected) => selected.altitude + delta >= 0)
        .map((selected) => ({
          uid: selected.uid,
          newPieceCoords: selected.pieceCoords,
          newAltitude: selected.altitude + delta,
        })),
    })
  }

  return (
    <div
      className="build-toolbox"
      data-testid="selected-piece-toolbox"
      key={selectedPieceIDs.join(',')}
    >
      <div
        className="build-toolbox-preview"
        data-testid="selected-piece-toolbox-preview"
      >
        <PieceFootprintPreview
          inventoryID={firstPiece.inventoryID}
          rotation={firstPiece.rotation}
        />
        <div>
          <strong>{title}</strong>
          {conflictedSelection ? (
            <button
              type="button"
              className="build-toolbox-conflicted build-toolbox-conflict-button"
              aria-label={`Inspect conflict. ${conflictLabel}`}
              data-conflict-inspection-button=""
              onClick={() => openConflictInspection(conflictedSelection)}
            >
              {conflictLabel}
            </button>
          ) : visibleProblem ? (
            <span
              className={
                visibleProblem.kind !== 'unsupported'
                  ? 'build-toolbox-conflicted'
                  : 'build-toolbox-unsupported'
              }
            >
              {visibleProblem.text}
            </span>
          ) : (
            <span>Alt {firstPiece.altitude} · Drag the piece on the map</span>
          )}
        </div>
        <label
          htmlFor="phone-multi"
          className="flex min-h-11 items-center gap-1 text-xs"
        >
          <Switch
            id="phone-multi"
            checked={multi}
            onChange={(event) => {
              const store = useBoundStore.getState()
              store.togglePenMode(SELECT_PEN_MODE, { preserveSelection: true })
              store.setIsPhoneMultiSelect(event.target.checked)
              if (!event.target.checked) onDone()
            }}
          />
          Multi-select{multi ? ` (${selectedPieceIDs.length})` : ''}
        </label>
        <Button
          className="build-toolbox-done"
          onClick={() => {
            useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
            useBoundStore.getState().setIsPhoneMultiSelect(false)
            onDone()
          }}
        >
          Done
        </Button>
      </div>
      <div className="build-toolbox-actions">
        <Button
          aria-label="Select with everything on top"
          title={
            piecesOnTop.length > selectedPieceIDs.length
              ? 'Includes pieces supported directly or through other pieces, even if they also rest on something outside the selection.'
              : 'Nothing is resting on the selected pieces.'
          }
          disabled={piecesOnTop.length === selectedPieceIDs.length}
          onClick={() => setSelectedPieceIDs(piecesOnTop)}
          variant="outline"
        >
          Stack
        </Button>
        <Button
          aria-label="Rotate piece"
          onClick={() => rotateSelectedPieces(1)}
          variant="outline"
        >
          <MdRotateRight aria-hidden="true" />
          Rotate
        </Button>
        <Button
          aria-label="Level Up"
          onClick={() => moveLevel(1)}
          variant="outline"
        >
          <MdKeyboardArrowUp aria-hidden="true" />
          Up
        </Button>
        <Button
          aria-label="Level Down"
          disabled={!canMoveDown}
          onClick={() => moveLevel(-1)}
          variant="outline"
        >
          <MdKeyboardArrowDown aria-hidden="true" />
          Down
        </Button>
        <Button
          aria-label="Place another"
          onClick={() =>
            pickPieceAsPenMode(firstPiece.uid, { preserveSelection: true })
          }
          variant="outline"
        >
          <MdAdd aria-hidden="true" />
          Another
        </Button>
        <Button
          aria-label="Delete"
          onClick={deleteSelectedPieces}
          variant="destructive-outline"
        >
          <MdDeleteOutline aria-hidden="true" />
          Delete
        </Button>
      </div>
    </div>
  )
}

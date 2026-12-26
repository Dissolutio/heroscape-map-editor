import { finishPendingTurn } from './pendingTurn'
import type { CameraControls } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  getConflictPeerNames,
  openConflictInspection,
} from '../world/conflictInspection'
import { Button } from '@/components/ui/button'
import {
  MdCheck,
  MdCheckBoxOutlineBlank,
  MdDeleteOutline,
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdOpenInFull,
  MdRotateRight,
  MdSelectAll,
} from 'react-icons/md'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import { PieceFootprintPreview } from './PieceFootprintPreview'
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
import { HexDirectionPad } from './HexDirectionPad'
import { useSelectedPieceMove } from './useSelectedPieceMove'
import { useCameraAzimuth } from './useCameraAzimuth'

export function SelectedPieceToolbox({
  onDone,
  cameraControlsRef,
}: {
  onDone: () => void
  cameraControlsRef: React.RefObject<CameraControls>
}) {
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
  const selectedMarker = useBoundStore((state) =>
    state.hexMap.objectiveMarkers?.find(
      (marker) => marker.uid === state.selectedObjectiveMarkerUID,
    ),
  )
  const firstPiece = selectedPieces[0]
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveDockHeight, setMoveDockHeight] = useState(0)
  const movePanelRef = useRef<HTMLDivElement>(null)
  const historyEntry = useRef(false)
  const moveActions = useSelectedPieceMove(cameraControlsRef, movePanelRef)
  const cameraRotation = useCameraAzimuth(
    cameraControlsRef,
    cameraMode === 'birdsEye',
    moveOpen,
  )
  useEffect(() => {
    if (!moveOpen) return
    useBoundStore.getState().setSelectedMovePadOpen(true)
    window.history.pushState({ selectedMovePad: true }, '')
    historyEntry.current = true
    const closeOnPop = () => {
      historyEntry.current = false
      setMoveOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setMoveOpen(false)
    }
    window.addEventListener('popstate', closeOnPop)
    window.addEventListener('keydown', closeOnEscape)
    requestAnimationFrame(moveActions.ensureVisible)
    return () => {
      window.removeEventListener('popstate', closeOnPop)
      window.removeEventListener('keydown', closeOnEscape)
      useBoundStore.getState().setSelectedMovePadOpen(false)
      moveActions.endHold()
      moveActions.clearPreview()
      if (historyEntry.current) {
        historyEntry.current = false
        window.history.back()
      }
    }
  }, [
    moveActions.clearPreview,
    moveActions.endHold,
    moveActions.ensureVisible,
    moveOpen,
  ])
  if (!firstPiece && !selectedMarker) return null

  const piece = firstPiece ? piecesSoFar[firstPiece.inventoryID] : undefined
  const title = selectedMarker
    ? (selectedMarker.name ??
      `Objective marker ${selectedMarker.content.value}`)
    : selectedPieces.length > 1
      ? `${selectedPieces.length} pieces selected`
      : (piece?.title ?? firstPiece?.inventoryID ?? 'Selected piece')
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
    finishPendingTurn()
    const { boardPieces, selectedPieceIDs } = useBoundStore.getState()
    const transformPieces = includeFortressBannerPairs(
      includeCastleBaseWallPairs(
        boardPieces.filter((piece) => selectedPieceIDs.includes(piece.uid)),
        boardPieces,
      ),
      boardPieces,
    )
    if (!firstPiece) return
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
      key={`${selectedPieceIDs.join(',')}:${selectedMarker?.uid ?? ''}`}
    >
      <div
        className="build-toolbox-preview"
        data-testid="selected-piece-toolbox-preview"
      >
        {firstPiece && (
          <PieceFootprintPreview
            inventoryID={firstPiece.inventoryID}
            rotation={firstPiece.rotation}
          />
        )}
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
            <span>
              {selectedMarker
                ? 'Objective marker · Drag to move'
                : `Alt ${firstPiece?.altitude ?? 0} · Drag the piece on the map`}
            </span>
          )}
        </div>
        {!selectedMarker && (
          <Button
            aria-label="Multi-select"
            title="Multi-select"
            aria-pressed={multi}
            variant={multi ? 'default' : 'outline'}
            className="size-11 min-h-11 min-w-11 shrink-0 p-0"
            onClick={() => {
              const store = useBoundStore.getState()
              store.togglePenMode(SELECT_PEN_MODE, { preserveSelection: true })
              store.setIsPhoneMultiSelect(!multi)
              if (multi) onDone()
            }}
          >
            {multi ? (
              <MdSelectAll aria-hidden="true" />
            ) : (
              <MdCheckBoxOutlineBlank aria-hidden="true" />
            )}
          </Button>
        )}
        <Button
          className="build-toolbox-done"
          onClick={() => {
            useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
            useBoundStore.getState().setIsPhoneMultiSelect(false)
            if (selectedMarker) {
              useBoundStore.getState().setSelectedObjectiveMarkerUID(null)
            }
            onDone()
          }}
        >
          Done
        </Button>
      </div>
      <div className="build-toolbox-actions">
        {!selectedMarker && (
          <Button
            aria-label="Select with everything on top"
            title={
              piecesOnTop.length > selectedPieceIDs.length
                ? 'Includes pieces supported directly or through other pieces, even if they also rest on something outside the selection.'
                : 'Nothing is resting on the selected pieces.'
            }
            disabled={piecesOnTop.length === selectedPieceIDs.length}
            onClick={() => {
              finishPendingTurn()
              const current = useBoundStore.getState()
              setSelectedPieceIDs(
                selectWithEverythingOnTop(
                  current.boardPieces,
                  current.boardHexes,
                  current.selectedPieceIDs,
                ),
              )
            }}
            variant="outline"
          >
            Stack
          </Button>
        )}
        {!selectedMarker && (
          <Button
            aria-label="Rotate piece"
            onClick={() => rotateSelectedPieces(1)}
            variant="outline"
          >
            <MdRotateRight aria-hidden="true" />
            Rotate
          </Button>
        )}
        {!selectedMarker && (
          <Button
            aria-label="Level Up"
            onClick={() => moveLevel(1)}
            variant="outline"
          >
            <MdKeyboardArrowUp aria-hidden="true" />
            Up
          </Button>
        )}
        {!selectedMarker && (
          <Button
            aria-label="Level Down"
            disabled={!canMoveDown}
            onClick={() => moveLevel(-1)}
            variant="outline"
          >
            <MdKeyboardArrowDown aria-hidden="true" />
            Down
          </Button>
        )}
        <Button
          aria-label="Move"
          aria-pressed={moveOpen}
          onClick={() => {
            const dock = document.querySelector('.pull-dock')
            setMoveDockHeight(dock?.getBoundingClientRect().height ?? 0)
            setMoveOpen(true)
          }}
          variant="outline"
        >
          <MdOpenInFull aria-hidden="true" />
          Move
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
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={movePanelRef}
            className="selected-move-overlay"
            data-open={moveOpen}
            data-selected-move-overlay=""
            aria-hidden={!moveOpen}
            style={{ minHeight: moveDockHeight }}
          >
            <div className="selected-move-overlay-header">
              <strong>
                Move {selectedMarker ? 'objective marker' : 'selection'}
              </strong>
              <Button
                aria-label="Close move pad"
                title="Close move pad"
                onClick={() => setMoveOpen(false)}
                variant="outline"
                className="size-11 min-h-11 min-w-11 p-0"
              >
                <MdCheck aria-hidden="true" />
              </Button>
            </div>
            <HexDirectionPad
              label={`Move selected ${selectedMarker ? 'objective marker' : selectedPieces.length > 1 ? 'pieces' : 'piece'}`}
              onMove={moveActions.move}
              onPreviewMove={moveActions.preview}
              onClearPreview={moveActions.clearPreview}
              disabledDirections={moveActions.disabledDirections}
              cameraRotation={cameraRotation}
              isRing
              onHoldStart={moveActions.startHold}
              onHoldEnd={moveActions.endHold}
            />
          </div>,
          document.body,
        )}
    </div>
  )
}

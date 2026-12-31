import type { CameraControls } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  getConflictPeerNames,
  openConflictInspection,
} from '../world/conflictInspection'
import { Button } from '@/components/ui/button'
import {
  MdCheck,
  MdDeleteOutline,
  MdEdit,
  MdKeyboardArrowDown,
  MdKeyboardArrowUp,
  MdOpenInFull,
  MdRotateRight,
} from 'react-icons/md'
import { TbHexagonPlus, TbHexagonPlusFilled } from 'react-icons/tb'
import { LuSquareDashed } from 'react-icons/lu'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import { PiecePickerIcon } from './PiecePickerIcon'
import { pickerFamilyFor } from '../data/buildPickerFamilies'
import useBoundStore from '../store/store'
import { rotateSelectedPieces } from './rotateSelectedPieces'
import { toggleMultiSelect } from './toggleMultiSelect'
import {
  hasCastleBaseWallPair,
  includeCastleBaseWallPairs,
} from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import { moveSelectedBirdsEyeLevel } from './birdsEyeLevelCommands'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'
import { HexDirectionPad } from './HexDirectionPad'
import { useSelectedPieceMove } from './useSelectedPieceMove'
import { useBackButton } from '../hooks/useBackButton'
import { FollowCameraTurn } from './FollowCameraTurn'
import { useDragProblem } from './useDragProblem'

export function SelectedPieceToolbox({
  onDone,
  cameraControlsRef,
  phone,
  onEditMarker,
  moveCenter,
}: {
  onDone: () => void
  cameraControlsRef: React.RefObject<CameraControls>
  phone: boolean
  onEditMarker: (uid: string) => void
  /** In the middle of the landscape move ring, in place of the check. */
  moveCenter?: React.ReactNode
}) {
  const multi = useBoundStore((s) => s.isPhoneMultiSelect)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const selectedPieceIDs = useBoundStore((state) => state.selectedPieceIDs)
  const movePieces = useBoundStore((state) => state.movePieces)
  const selectedPieces = boardPieces.filter((piece) =>
    selectedPieceIDs.includes(piece.uid),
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
  const isDraggingPiece = useBoundStore((state) => state.isDraggingPiece)
  const isTouchFirst = useBoundStore((state) => state.isTouchFirst)
  const selectedMarker = useBoundStore((state) =>
    state.hexMap.objectiveMarkers?.find(
      (marker) => marker.uid === state.selectedObjectiveMarkerUID,
    ),
  )
  const firstPiece = selectedPieces[0]
  const [moveOpen, setMoveOpen] = useState(false)
  const [moveDockHeight, setMoveDockHeight] = useState(0)
  const movePanelRef = useRef<HTMLDivElement>(null)
  const moveActions = useSelectedPieceMove(cameraControlsRef, movePanelRef)
  useBackButton(moveOpen, () => setMoveOpen(false))
  useEffect(() => {
    if (!moveOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setMoveOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    requestAnimationFrame(moveActions.ensureVisible)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      moveActions.endHold()
      moveActions.clearPreview()
    }
  }, [
    moveActions.clearPreview,
    moveActions.endHold,
    moveActions.ensureVisible,
    moveOpen,
  ])
  const dragProblem = useDragProblem()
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

  const rotateButton = !selectedMarker && (
    <Button
      aria-label="Rotate piece"
      title="Turn the piece"
      onClick={() => rotateSelectedPieces(1)}
      variant="outline"
    >
      <MdRotateRight aria-hidden="true" />
      Rotate
    </Button>
  )
  const upButton = !selectedMarker && (
    <Button
      aria-label="Level Up"
      title="Move up one level"
      onClick={() => moveLevel(1)}
      variant="outline"
    >
      <MdKeyboardArrowUp aria-hidden="true" />
      Up
    </Button>
  )
  const downButton = !selectedMarker && (
    <Button
      aria-label="Level Down"
      title="Move down one level"
      disabled={!canMoveDown}
      onClick={() => moveLevel(-1)}
      variant="outline"
    >
      <MdKeyboardArrowDown aria-hidden="true" />
      Down
    </Button>
  )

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
        {firstPiece &&
          (pickerFamilyFor.get(firstPiece.inventoryID) === 'Map marks' ? (
            <PiecePickerIcon id={firstPiece.inventoryID} />
          ) : (
            <PieceFootprintPreview
              inventoryID={firstPiece.inventoryID}
              rotation={firstPiece.rotation}
            />
          ))}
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
            title={multi ? 'Stop selecting several' : 'Select several pieces'}
            aria-pressed={multi}
            variant={multi ? 'default' : 'outline'}
            className="size-11 min-h-11 min-w-11 shrink-0 p-0"
            onClick={toggleMultiSelect}
          >
            {multi ? (
              <TbHexagonPlusFilled aria-hidden="true" />
            ) : (
              <TbHexagonPlus aria-hidden="true" />
            )}
          </Button>
        )}
        {!selectedMarker && isTouchFirst && (
          <Button
            aria-label="Box select"
            title="Draw a box to select pieces"
            variant="outline"
            className="size-11 min-h-11 min-w-11 shrink-0 p-0"
            onClick={() => useBoundStore.getState().startTouchBox()}
          >
            <LuSquareDashed aria-hidden="true" />
          </Button>
        )}
        <Button
          className="build-toolbox-done"
          title="Finish with this selection"
          onClick={() => {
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
        {rotateButton}
        {upButton}
        {downButton}
        <Button
          aria-label="Move"
          title="Step it one hex at a time"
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
        {selectedMarker && phone && (
          <Button
            aria-label="Edit objective marker"
            title="Edit the marker"
            onClick={() => onEditMarker(selectedMarker.uid)}
            variant="outline"
          >
            <MdEdit aria-hidden="true" />
            Edit
          </Button>
        )}
        <Button
          aria-label="Delete"
          title="Delete what is selected"
          onClick={() => {
            if (selectedMarker) {
              useBoundStore.getState().removeObjectiveMarker(selectedMarker.uid)
              return
            }
            deleteSelectedPieces()
          }}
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
              <div className="selected-move-status">
                <strong>{title}</strong>
                {visibleProblem ? (
                  <span
                    className={
                      visibleProblem.kind === 'unsupported'
                        ? 'build-toolbox-unsupported'
                        : 'build-toolbox-conflicted'
                    }
                  >
                    {visibleProblem.text}
                  </span>
                ) : (
                  firstPiece && <span>Alt {firstPiece.altitude}</span>
                )}
              </div>
              <Button
                aria-label="Close move pad"
                title="Close move pad"
                onClick={() => setMoveOpen(false)}
                variant="outline"
                className="size-11 min-h-11 min-w-11 p-0"
              >
                {moveCenter ?? <MdCheck aria-hidden="true" />}
              </Button>
            </div>
            {/* In landscape these stay in the strip, beside the ring. */}
            {moveOpen && !moveCenter && (
              <>
                <div className="selected-move-turn">{rotateButton}</div>
                <div className="selected-move-levels">
                  {upButton}
                  {downButton}
                </div>
              </>
            )}
            <FollowCameraTurn cameraControlsRef={cameraControlsRef}>
              <HexDirectionPad
                label={`Move selected ${selectedMarker ? 'objective marker' : selectedPieces.length > 1 ? 'pieces' : 'piece'}`}
                onMove={moveActions.move}
                onPreviewMove={moveActions.preview}
                onClearPreview={moveActions.clearPreview}
                disabledDirections={moveActions.disabledDirections}
                isRing
                onHoldStart={moveActions.startHold}
                onHoldEnd={moveActions.endHold}
              />
            </FollowCameraTurn>
          </div>,
          document.body,
        )}
    </div>
  )
}

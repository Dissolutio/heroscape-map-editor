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
import getPieceTemplateCoords from '../data/rotationTransforms'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode'
import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'
import { rotateSelectedPieces } from './rotateSelectedPieces'
import {
  hasCastleBaseWallPair,
  includeCastleBaseWallPairs,
} from '../data/castleBaseWallPairing'
import { stepBirdsEyeLevel } from './birdsEyeLevelCommands'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'
import { getMostImportantPlacementPreviewProblem } from '../data/placementPreview'

export function PieceFootprintPreview({
  inventoryID,
  rotation,
}: {
  inventoryID: string
  rotation: number
}) {
  const piece = piecesSoFar[inventoryID]
  if (!piece) return null

  const coords = getPieceTemplateCoords({
    clickedHex: { q: 0, r: 0, s: 0 },
    rotation,
    template: piece.template,
    isVsTile: false,
  })
  const radius = 0.52
  const centers = (coords.length ? coords : [{ q: 0, r: 0 }]).map(
    ({ q, r }) => ({
      x: Math.sqrt(3) * (q + r / 2),
      y: 1.5 * r,
    }),
  )
  const minX = Math.min(...centers.map(({ x }) => x)) - radius
  const maxX = Math.max(...centers.map(({ x }) => x)) + radius
  const minY = Math.min(...centers.map(({ y }) => y)) - radius
  const maxY = Math.max(...centers.map(({ y }) => y)) + radius

  return (
    <svg
      aria-hidden="true"
      className="piece-footprint-preview"
      preserveAspectRatio="xMidYMid meet"
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
    >
      {centers.map(({ x, y }) => (
        <polygon
          key={`${x}:${y}`}
          points={Array.from({ length: 6 }, (_, point) => {
            const angle = ((30 + point * 60) * Math.PI) / 180
            return `${x + radius * Math.cos(angle)},${y + radius * Math.sin(angle)}`
          }).join(' ')}
          fill="currentColor"
          stroke="var(--card)"
          strokeWidth="0.08"
        />
      ))}
    </svg>
  )
}

export function SelectedPieceToolbox({ onDone }: { onDone: () => void }) {
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const selectedPieceIDs = useBoundStore((state) => state.selectedPieceIDs)
  const movePieces = useBoundStore((state) => state.movePieces)
  const selectedPieces = boardPieces.filter((piece) =>
    selectedPieceIDs.includes(piece.uid),
  )
  const transformPieces = includeCastleBaseWallPairs(
    selectedPieces,
    boardPieces,
  )
  const hasCastlePair = hasCastleBaseWallPair(transformPieces, boardPieces)
  const boardHexes = useBoundStore((state) => state.boardHexes)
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
  const canMoveDown = hasCastlePair
    ? transformPieces.every((selected) => selected.altitude > 0)
    : selectedPieces.some((selected) => selected.altitude > 0)
  const moveLevel = (delta: 1 | -1) => {
    // Bird's eye moves pieces to exact levels, explains refusals and keeps
    // the piece's level in view.
    if (useBoundStore.getState().cameraMode === 'birdsEye') {
      stepBirdsEyeLevel(delta)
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
          {visibleProblem ? (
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
        <Button
          className="build-toolbox-done"
          onClick={() => {
            useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
            onDone()
          }}
        >
          Done
        </Button>
      </div>
      <div className="build-toolbox-actions">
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

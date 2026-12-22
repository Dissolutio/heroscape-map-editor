import { Button } from '@/components/ui/button'
import {
  MdAdd,
  MdDeleteOutline,
  MdOpenWith,
  MdRotateRight,
} from 'react-icons/md'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode'
import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'
import { rotateSelectedPieces } from './rotateSelectedPieces'
import { stepBirdsEyeLevel } from './birdsEyeLevelCommands'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'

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
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const conflictedPieceUIDs = useBoundStore(
    (state) => state.conflictedPieceUIDs,
  )
  const unsupportedPieceUIDs = useBoundStore(
    (state) => state.unsupportedPieceUIDs,
  )
  const firstPiece = selectedPieces[0]
  if (!firstPiece) return null

  const piece = piecesSoFar[firstPiece.inventoryID]
  const title = piece?.title ?? firstPiece.inventoryID
  const problem = getSelectedPieceProblem(
    { boardHexes, boardPieces },
    selectedPieces,
    conflictedPieceUIDs,
    unsupportedPieceUIDs,
  )
  const canMoveDown = selectedPieces.some((selected) => selected.altitude > 0)
  const moveLevel = (delta: 1 | -1) => {
    // Bird's eye moves pieces to exact levels, explains refusals and keeps
    // the piece's level in view.
    if (useBoundStore.getState().cameraMode === 'birdsEye') {
      stepBirdsEyeLevel(delta)
      return
    }
    movePieces({
      moves: selectedPieces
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
        aria-label={`${title} preview`}
        className="build-toolbox-preview"
        data-testid="selected-piece-toolbox-preview"
        role="img"
      >
        <PieceFootprintPreview
          inventoryID={firstPiece.inventoryID}
          rotation={firstPiece.rotation}
        />
        <div>
          <strong>{title}</strong>
          <span>
            {piece?.size ?? 1}-hex · Alt {firstPiece.altitude} · Rotation{' '}
            {firstPiece.rotation}
          </span>
          {problem && (
            <span
              className={
                problem.kind === 'conflicted'
                  ? 'build-toolbox-conflicted'
                  : 'build-toolbox-unsupported'
              }
            >
              {problem.text}
            </span>
          )}
        </div>
      </div>
      <div className="build-toolbox-actions">
        <Button
          aria-label="Rotate piece"
          className="min-h-11"
          onClick={() => rotateSelectedPieces(1)}
          variant="outline"
        >
          <MdRotateRight aria-hidden="true" />
          Rotate
        </Button>
        <Button
          aria-label="Level Up"
          className="min-h-11"
          onClick={() => moveLevel(1)}
          variant="outline"
        >
          <MdAdd aria-hidden="true" />
          Level Up
        </Button>
        <Button
          aria-label="Level Down"
          className="min-h-11"
          disabled={!canMoveDown}
          onClick={() => moveLevel(-1)}
          variant="outline"
        >
          Level Down
        </Button>
        <div className="build-toolbox-move-hint">
          <MdOpenWith aria-hidden="true" />
          <span>Move · Drag the piece on the map</span>
        </div>
        <Button
          aria-label="Place another"
          className="min-h-11"
          onClick={() =>
            pickPieceAsPenMode(firstPiece.uid, { preserveSelection: true })
          }
          variant="outline"
        >
          <MdAdd aria-hidden="true" />
          Place another
        </Button>
        <Button
          aria-label="Delete"
          className="min-h-11"
          onClick={deleteSelectedPieces}
          variant="destructive-outline"
        >
          <MdDeleteOutline aria-hidden="true" />
          Delete
        </Button>
        <Button
          aria-label="Done"
          className="min-h-11"
          onClick={() => {
            useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
            onDone()
          }}
        >
          Done
        </Button>
      </div>
    </div>
  )
}

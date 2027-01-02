import { Button } from '@/components/ui/button'
import { SimpleTooltip } from '@/components/ui/tooltip'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import {
  MdBookmarkBorder,
  MdDeleteOutline,
  MdEdit,
  MdZoomIn,
} from 'react-icons/md'
import { getGroupRotationBlockedReason } from '../data/evaluateGroupRotation'
import {
  hasCastleBaseWallPair,
  includeCastleBaseWallPairs,
} from '../data/castleBaseWallPairing'
import {
  getIsBelowTable,
  HANGS_INTO_TABLE_MESSAGE,
} from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import { getUnsupportedReasonText } from '../data/supportReasonText'
import { SelectionProblem, useSelectionFix } from './SelectionProblem'
import { previewHandlers } from './previewHandlers'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import {
  isRotationPivotAtPieceOrigin,
  isRotationPivotEnabled,
  getLastSelectedPieceCoords,
  resolveRotationPivot,
} from '../data/rotationPivot'
import {
  isGlyphBoardPiece,
  isStartZoneBoardPiece,
} from '../data/startZoneVisibility'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getHiddenSelectionPieces } from '../selection/selectionMenuActions'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode'
import useBoundStore from '../store/store'
import { moveSelectedBirdsEyeLevel } from './birdsEyeLevelCommands'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { makeBuriedStatusChecker } from '../utils/buriedStatus'
import { zoomToPieces } from '../utils/camera-utils'
import { useSelectedPieceMove } from './useSelectedPieceMove'
import { FollowCameraTurn } from './FollowCameraTurn'
import {
  genBoardHexID,
  getBoardHexesRectangularMapDimensions,
} from '../utils/map-utils'
import { ConvertTerrainQuickSelect } from './ConvertTerrainQuickSelect'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { promptToSaveSelection } from './SaveSelectionButton'
import { useHotkeyConfig } from './useHotkeyConfig'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import { HexDirectionPad } from './HexDirectionPad'
import {
  getRotationByListStep,
  hasIntegerRotationSteps,
} from './getPossibleRotationsForPenMode'
import { rotateSelectedPieces } from './rotateSelectedPieces'

/** One line: what is selected, and where. */
function PieceInfo({
  title,
  tooltip,
  altitude,
  rotation,
}: {
  title: string
  tooltip: string
  altitude: string
  rotation: string
}) {
  return (
    <div className="flex h-5 items-baseline justify-between gap-2">
      <SimpleTooltip
        title={<span style={{ whiteSpace: 'pre-line' }}>{tooltip}</span>}
        side="left"
      >
        <p className="m-0 min-w-0 cursor-help truncate font-semibold text-[13px]">
          {title}
        </p>
      </SimpleTooltip>
      <p className="m-0 flex-none text-[11px] text-muted-foreground">
        Level {altitude} · Rot {rotation}
      </p>
    </div>
  )
}

type StatusNote = { text: string; title: string }

/**
 * One line of a fixed height, with or without a problem: the buttons below it
 * must not move under the pointer when a move makes or solves one.
 */
function PieceStatusIndicators({
  isMulti,
  conflicted,
  conflictedReason,
  unsupported,
  unsupportedReason,
  notes,
}: {
  isMulti: boolean
  conflicted: number
  conflictedReason?: string
  unsupported: number
  unsupportedReason?: string
  /** What else there is to know, without being a problem. */
  notes: StatusNote[]
}) {
  const { conflictedUID, dropFix } = useSelectionFix()
  return (
    <div className="selected-piece-status">
      {conflicted > 0 && (
        <SelectionProblem
          problem={{
            kind: 'conflicted',
            text: isMulti
              ? `${conflicted} conflicted`
              : conflictedReason
                ? `Conflicted: ${conflictedReason}`
                : 'Conflicted',
          }}
          conflictedUID={conflictedUID}
          isCount={isMulti}
        />
      )}
      {unsupported > 0 && (
        <SelectionProblem
          problem={{
            kind: 'unsupported',
            text: isMulti
              ? `${unsupported} unsupported`
              : `Unsupported: ${unsupportedReason}`,
          }}
          dropFix={dropFix}
        />
      )}
      {notes.length > 0 && (
        <span
          className="selected-piece-note"
          title={notes.map(({ title }) => title).join('\n')}
        >
          {notes.map(({ text }) => text).join(' · ')}
        </span>
      )}
      {!conflicted && !unsupported && !notes.length && (
        <span className="selected-piece-note">No problems</span>
      )}
    </div>
  )
}

function PieceTransformControls({
  selectedPieceIDs,
  pivotEnabled,
  disabledMoveDirections,
  canMoveDown,
  allHalfLevelFluid,
  onMove,
  onRotate,
  onAltitude,
  onPreviewMove,
  onPreviewRotate,
  onPreviewAltitude,
  onClearPreview,
  cameraControlsRef,
  onHoldStart,
  onHoldEnd,
}: {
  selectedPieceIDs: string[]
  pivotEnabled: boolean
  disabledMoveDirections: number[]
  canMoveDown: boolean
  allHalfLevelFluid: boolean
  onMove: (direction: number) => void
  onRotate: (direction: 1 | -1) => void
  onAltitude: (delta: number) => void
  onPreviewMove: (direction: number) => void
  onPreviewRotate: (direction: 1 | -1) => void
  onPreviewAltitude: (delta: number) => void
  onClearPreview: () => void
  cameraControlsRef: RefObject<CameraControls>
  onHoldStart: (direction: number, isTouch: boolean) => void
  onHoldEnd: () => void
}) {
  const isMulti = selectedPieceIDs.length > 1
  const rotateTarget =
    isMulti && pivotEnabled
      ? 'selected pieces around the pivot hex'
      : 'selected piece'
  const rotateButton = (direction: 1 | -1, way: string, label: string) => (
    <Button
      title={`Rotate ${rotateTarget} ${way}`}
      onClick={() => onRotate(direction)}
      {...previewHandlers(() => onPreviewRotate(direction), onClearPreview)}
      variant="outline"
      size="sm"
    >
      {label}
    </Button>
  )
  const altitudeButton = (delta: number, title: string, label: string) => (
    <Button
      title={title}
      disabled={delta < 0 && !canMoveDown}
      onClick={() => onAltitude(delta)}
      {...previewHandlers(() => onPreviewAltitude(delta), onClearPreview)}
      variant="outline"
      size="sm"
    >
      {label}
    </Button>
  )

  return (
    <div className="mt-0.5 flex gap-2.5">
      <FollowCameraTurn cameraControlsRef={cameraControlsRef}>
        <HexDirectionPad
          label={`Move selected ${isMulti ? 'pieces' : 'piece'}`}
          onMove={onMove}
          onPreviewMove={onPreviewMove}
          onClearPreview={onClearPreview}
          disabledDirections={disabledMoveDirections}
          isRing
          isSmall
          onHoldStart={onHoldStart}
          onHoldEnd={onHoldEnd}
        />
      </FollowCameraTurn>
      {/* A half-level step sits beside its whole one, so it moves no button. */}
      <div className="selected-piece-steps" data-half={allHalfLevelFluid}>
        {altitudeButton(1, 'Move selected piece up one level', '↑ Up')}
        {allHalfLevelFluid &&
          altitudeButton(0.5, 'Move selected piece up half a level', '+½')}
        {altitudeButton(-1, 'Move selected piece down one level', '↓ Down')}
        {allHalfLevelFluid &&
          altitudeButton(-0.5, 'Move selected piece down half a level', '−½')}
        {rotateButton(-1, 'counter-clockwise', '↺ CCW')}
        {rotateButton(1, 'clockwise', 'CW ↻')}
      </div>
    </div>
  )
}

/** Everything that isn't a move: one row of icons, always the same five. */
function PieceActions({
  selectedPieceIDs,
  onZoom,
}: {
  selectedPieceIDs: string[]
  onZoom: () => void
}) {
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const isMulti = selectedPieceIDs.length > 1
  const withKey = (text: string, key?: string | null) =>
    showHotkeyHints && key ? `${text} (${key.toUpperCase()})` : text
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div role="group" aria-label="More" className="selected-piece-actions">
      <SimpleTooltip
        title={isMulti ? 'Select one piece to use as pen' : 'Use as pen'}
        side="top"
      >
        <Button
          variant="outline"
          size="sm"
          aria-label="Use selected piece as pen"
          aria-disabled={isMulti}
          onClick={() => {
            if (!isMulti)
              pickPieceAsPenMode(selectedPieceIDs[0], {
                preserveSelection: true,
              })
          }}
        >
          <MdEdit aria-hidden="true" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip title="Zoom to" side="top">
        <Button
          variant="outline"
          size="sm"
          aria-label={`Zoom to selected ${isMulti ? 'pieces' : 'piece'}`}
          onClick={onZoom}
        >
          <MdZoomIn aria-hidden="true" />
        </Button>
      </SimpleTooltip>
      <ConvertTerrainQuickSelect pieceUIDs={selectedPieceIDs} iconOnly />
      <SimpleTooltip
        title={withKey('Save selection', hotkeyLookup.saveSelection)}
        side="top"
      >
        <Button
          variant="outline"
          size="sm"
          aria-label="Save selection"
          onClick={promptToSaveSelection}
        >
          <MdBookmarkBorder aria-hidden="true" />
        </Button>
      </SimpleTooltip>
      <SimpleTooltip
        title={withKey(`Delete piece${isMulti ? 's' : ''}`, 'delete')}
        side="top"
      >
        <Button
          variant="destructive-outline"
          size="sm"
          aria-label={`Delete piece${isMulti ? 's' : ''}`}
          onClick={deleteSelectedPieces}
          {...previewHandlers(
            () => setPiecePreviews([]),
            () => setPiecePreviews(null),
          )}
        >
          <MdDeleteOutline aria-hidden="true" />
        </Button>
      </SimpleTooltip>
    </div>
  )
}

/**
 * All controls for the selected piece(s): what it is, its problems, moving it,
 * and a row of other actions. Its height and its buttons' places are the same
 * for every selection, so rapid clicks land on the same button.
 *
 * Designed to live inside SelectedPieceReadout so it floats over the 3D view.
 */
export function SelectedPieceControls({
  cameraControlsRef,
}: {
  cameraControlsRef: RefObject<CameraControls>
}) {
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const isShowStartZones = useBoundStore((s) => s.isShowStartZones)
  const isShowGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const storedRotationPivot = useBoundStore((s) => s.rotationPivot)
  const pivotEnabled = useBoundStore(isRotationPivotEnabled)
  const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const movePieces = useBoundStore((s) => s.movePieces)
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const selectedMove = useSelectedPieceMove(cameraControlsRef)
  const { width: mapWidth, length: mapLength } =
    getBoardHexesRectangularMapDimensions(boardHexes)

  const selectedBoardPieces = boardPieces.filter((bp) =>
    selectedPieceIDs.includes(bp.uid),
  )
  const selectedTransformPieces = includeCastleBaseWallPairs(
    selectedBoardPieces,
    boardPieces,
  )
  const hasCastlePair = hasCastleBaseWallPair(
    selectedTransformPieces,
    boardPieces,
  )
  const isTransformMulti = selectedTransformPieces.length > 1
  const groupRotationPivot = resolveRotationPivot(
    selectedPieceIDs,
    boardPieces,
    boardHexes,
    storedRotationPivot,
  )
  const firstBp = selectedBoardPieces[0]
  if (!firstBp) return null

  const isMulti = selectedBoardPieces.length > 1
  const hiddenSelectionPieces = getHiddenSelectionPieces(
    boardPieces,
    boardHexes,
    selectedPieceIDs,
    viewingLevel,
    isShowStartZones,
    isShowGlyphs,
  )
  const hiddenSelectionMessage =
    hiddenSelectionPieces.length === 0
      ? null
      : isMulti
        ? `${hiddenSelectionPieces.length} of ${selectedBoardPieces.length} selected are hidden`
        : !isShowStartZones && isStartZoneBoardPiece(firstBp)
          ? 'This piece is hidden by a view toggle.'
          : !isShowGlyphs && isGlyphBoardPiece(firstBp)
            ? 'This piece is hidden by a view toggle.'
            : 'This piece is hidden at the current viewing level.'
  const hasNonOriginPivot =
    !isTransformMulti &&
    groupRotationPivot !== undefined &&
    !isRotationPivotAtPieceOrigin(
      firstBp.pieceCoords,
      groupRotationPivot.coords,
    )

  // --- Status computations ---
  const conflictedUIDSet = new Set(conflictedPieceUIDs)
  const unsupportedUIDSet = new Set(unsupportedPieceUIDs)
  const unsupportedCount = selectedBoardPieces.filter((bp) =>
    unsupportedUIDSet.has(bp.uid),
  ).length
  const unsupportedReason =
    !isMulti && unsupportedCount
      ? getUnsupportedReasonText(
          { boardHexes, boardPieces },
          firstBp,
          unsupportedUIDSet,
        )
      : undefined
  const conflictedReason =
    !isMulti && getIsBelowTable(firstBp) ? HANGS_INTO_TABLE_MESSAGE : undefined
  const isLandTerrain = (terrain: string) =>
    isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)

  type BP = (typeof selectedBoardPieces)[number]
  const getLandFootprint = (bp: BP) => {
    const piece = piecesSoFar[bp.inventoryID]
    if (!piece || !isLandTerrain(piece.terrain)) return null
    return getPieceTemplateCoords({
      clickedHex: bp.pieceCoords,
      rotation: bp.rotation,
      template: piece.template,
      isVsTile: false,
    })
  }
  // The real surface altitude a piece was written at (only ever bp.altitude + 0.5 for a
  // stacked fluid, or + 1 otherwise) - found by checking which candidate hex it actually owns.
  const getSurfaceAltitude = (bp: BP): number | null => {
    const footprint = getLandFootprint(bp)
    if (!footprint?.length) return null
    const origin = footprint[0]
    for (const candidate of [bp.altitude + 0.5, bp.altitude + 1]) {
      const hex = boardHexes[genBoardHexID({ ...origin, altitude: candidate })]
      if (hex?.boardPieceUID === bp.uid) return candidate
    }
    return null
  }
  const isHalfLevelFluidPiece = (bp: BP) => {
    const piece = piecesSoFar[bp.inventoryID]
    if (!piece || !isFluidTerrainHex(piece.terrain)) return false
    const surfaceAltitude = getSurfaceAltitude(bp)
    return surfaceAltitude !== null && !Number.isInteger(surfaceAltitude)
  }
  // Only offer the half-level nudge when every selected piece is itself a half-level fluid
  // tile (a fluid stacked on another fluid) - not encouraged for regular fluid/land pieces.
  const allHalfLevelFluid = selectedBoardPieces.every(isHalfLevelFluidPiece)
  const checkBuriedStatus = makeBuriedStatusChecker(boardHexes, boardPieces)
  const pieceStatuses = selectedBoardPieces.map((bp) => ({
    isConflicted: conflictedUIDSet.has(bp.uid),
    isLandPiece: isLandTerrain(piecesSoFar[bp.inventoryID]?.terrain ?? ''),
    ...(checkBuriedStatus(bp) ?? {
      isSubterrainBuried: false,
      isBuried: false,
      isPartiallyBuried: false,
    }),
  }))
  const conflictedCount = pieceStatuses.filter((s) => s.isConflicted).length
  const buriedCount = pieceStatuses.filter(
    (s) => s.isLandPiece && s.isBuried,
  ).length
  const partiallyBuriedCount = pieceStatuses.filter(
    (s) => s.isLandPiece && s.isPartiallyBuried,
  ).length
  const subBuriedCount = pieceStatuses.filter(
    (s) => s.isLandPiece && s.isSubterrainBuried,
  ).length

  // --- Info readout ---
  const titleLabel = isMulti
    ? `${selectedBoardPieces.length} pieces selected`
    : (piecesSoFar[firstBp.inventoryID]?.title ?? firstBp.inventoryID)

  const tooltipLines = isMulti
    ? selectedBoardPieces
        .map(
          (bp) =>
            `${piecesSoFar[bp.inventoryID]?.title ?? bp.inventoryID}  alt:${getSurfaceAltitude(bp) ?? bp.altitude + 1}  rot:${bp.rotation}`,
        )
        .join('\n')
    : ''

  const altitudes = selectedBoardPieces.map(
    (bp) => getSurfaceAltitude(bp) ?? bp.altitude + 1,
  )
  const rotations = selectedBoardPieces.map((bp) => bp.rotation)
  const minAlt = Math.min(...altitudes)
  const maxAlt = Math.max(...altitudes)
  const altLabel = minAlt === maxAlt ? String(minAlt) : `${minAlt}–${maxAlt}`
  const rotLabel = rotations.every((r) => r === rotations[0])
    ? String(rotations[0])
    : 'mixed'

  // --- Preview helpers ---
  const previewRotate = (direction: 1 | -1) => {
    if (!pivotEnabled) {
      const rotations = new Map(
        selectedTransformPieces.map((piece) => [
          piece.uid,
          getRotationByListStep(piece.inventoryID, piece.rotation, direction),
        ]),
      )
      const moves = rotatePiecesInPlace(
        selectedTransformPieces,
        rotations,
        direction,
      )
      setPiecePreviews(
        selectedTransformPieces.map((piece) => {
          const move = moves.find((candidate) => candidate.uid === piece.uid)
          if (!move)
            throw new Error(`Missing rotation preview for ${piece.uid}`)
          return {
            ...piece,
            pieceCoords: move.newPieceCoords,
            rotation: move.newRotation ?? piece.rotation,
          }
        }),
      )
      return
    }
    if (isTransformMulti || hasNonOriginPivot) {
      if (!isTransformMulti && !hasIntegerRotationSteps(firstBp.inventoryID)) {
        setPiecePreviews(null)
        return
      }
      const moves = rotateGroupAroundPivot(
        selectedTransformPieces,
        groupRotationPivot?.coords ??
          getLastSelectedPieceCoords(selectedPieceIDs, boardPieces) ??
          firstBp.pieceCoords,
        direction,
      )
      const movesByUID = new Map(moves.map((move) => [move.uid, move]))
      setPiecePreviews(
        selectedTransformPieces.map((bp) => {
          const move = movesByUID.get(bp.uid)
          if (!move) {
            throw new Error(`Missing rotation preview for ${bp.uid}`)
          }
          return {
            ...bp,
            pieceCoords: move.newPieceCoords,
            rotation: move.newRotation ?? bp.rotation,
          }
        }),
      )
      return
    }
    setPiecePreviews(
      selectedTransformPieces.map((bp) => {
        return {
          ...bp,
          rotation: getRotationByListStep(
            bp.inventoryID,
            bp.rotation,
            direction,
          ),
        }
      }),
    )
  }
  const previewAltitude = (delta: number) => {
    if (
      hasCastlePair &&
      selectedTransformPieces.some((bp) => bp.altitude + delta < 0)
    ) {
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(
      selectedTransformPieces
        .filter((bp) => bp.altitude + delta >= 0)
        .map((bp) => ({ ...bp, altitude: bp.altitude + delta })),
    )
  }
  // --- Action handlers ---
  const rotateSelectedPiece = (direction: 1 | -1) => {
    rotateSelectedPieces(direction, { previewNext: true })
  }

  const moveSelectedPieceAltitude = (delta: number) => {
    if (
      useBoundStore.getState().cameraMode === 'birdsEye' &&
      (delta === 1 || delta === -1)
    ) {
      setPiecePreviews(null)
      moveSelectedBirdsEyeLevel(delta)
      return
    }
    if (
      hasCastlePair &&
      selectedTransformPieces.some((bp) => bp.altitude + delta < 0)
    ) {
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(null)
    const moves = []
    for (const bp of selectedTransformPieces) {
      const newAltitude = bp.altitude + delta
      if (newAltitude < 0) continue
      moves.push({ uid: bp.uid, newPieceCoords: bp.pieceCoords, newAltitude })
    }
    movePieces({ moves })
    const movedPieces = selectedTransformPieces
      .filter((bp) => bp.altitude + delta >= 0)
      .map((bp) => ({ ...bp, altitude: bp.altitude + delta }))
    setPiecePreviews(
      movedPieces
        .filter((bp) => bp.altitude + delta >= 0)
        .map((bp) => ({ ...bp, altitude: bp.altitude + delta })),
    )
  }

  const handleZoomToSelected = () => {
    zoomToPieces({
      cameraControlsRef,
      boardHexes,
      boardPieces,
      targetUIDs: selectedPieceIDs,
      mapWidth,
      mapLength,
      isBirdsEye: useBoundStore.getState().cameraMode === 'birdsEye',
    })
  }

  const notes: StatusNote[] = []
  if (hiddenSelectionMessage)
    notes.push({
      text: isMulti ? `${hiddenSelectionPieces.length} hidden` : 'Hidden',
      title: hiddenSelectionMessage,
    })
  if (buriedCount)
    notes.push({
      text: isMulti ? `${buriedCount} buried` : 'Buried',
      title: 'Buried: no hexes from this piece show to the surface',
    })
  if (partiallyBuriedCount > buriedCount)
    notes.push({
      text: isMulti
        ? `${partiallyBuriedCount - buriedCount} partially buried`
        : 'Partially buried',
      title:
        'Partially buried: at least one hex from this piece is covered by land above it',
    })
  if (subBuriedCount)
    notes.push({
      text: isMulti
        ? `${subBuriedCount} subterrain-buried`
        : 'Subterrain-buried',
      title:
        'Subterrain-buried: all sides of this piece are connected to other pieces',
    })

  return (
    <>
      <PieceInfo
        title={titleLabel}
        tooltip={isMulti ? tooltipLines : titleLabel}
        altitude={altLabel}
        rotation={rotLabel}
      />
      <PieceStatusIndicators
        isMulti={isMulti}
        conflicted={conflictedCount}
        conflictedReason={conflictedReason}
        unsupported={unsupportedCount}
        unsupportedReason={unsupportedReason}
        notes={notes}
      />
      <PieceTransformControls
        selectedPieceIDs={selectedPieceIDs}
        pivotEnabled={pivotEnabled}
        disabledMoveDirections={selectedMove.disabledDirections}
        canMoveDown={
          hasCastlePair
            ? selectedTransformPieces.every((bp) => bp.altitude > 0)
            : selectedBoardPieces.some((bp) => bp.altitude > 0)
        }
        allHalfLevelFluid={allHalfLevelFluid}
        onMove={selectedMove.move}
        onRotate={rotateSelectedPiece}
        onAltitude={moveSelectedPieceAltitude}
        onPreviewMove={selectedMove.preview}
        onPreviewRotate={previewRotate}
        onPreviewAltitude={previewAltitude}
        onClearPreview={selectedMove.clearPreview}
        cameraControlsRef={cameraControlsRef}
        onHoldStart={selectedMove.startHold}
        onHoldEnd={selectedMove.endHold}
      />
      <PieceActions
        selectedPieceIDs={selectedPieceIDs}
        onZoom={handleZoomToSelected}
      />
    </>
  )
}

import { Button, ButtonGroup } from '@/components/ui/button'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { getGroupRotationBlockedReason } from '../data/evaluateGroupRotation'
import {
  hasCastleBaseWallPair,
  includeCastleBaseWallPairs,
} from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import {
  getIsBelowTable,
  HANGS_INTO_TABLE_MESSAGE,
} from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import { canShiftPieces } from '../data/shiftAllPieces'
import { getUnsupportedReasonText } from '../data/supportReasonText'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import {
  isRotationPivotAtPieceOrigin,
  isRotationPivotEnabled,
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
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import {
  genBoardHexID,
  getBoardHexesRectangularMapDimensions,
} from '../utils/map-utils'
import { ConvertTerrainQuickSelect } from './ConvertTerrainQuickSelect'
import DeletePieceButton from './DeletePieceButton'
import { HexDirectionPad } from './HexDirectionPad'
import {
  getRotationByListStep,
  hasIntegerRotationSteps,
} from './getPossibleRotationsForPenMode'
import { rotateSelectedPieces } from './rotateSelectedPieces'

const FONT_SIZE = 8

function PieceInfo({
  title,
  tooltip,
  isMulti,
  altitude,
  rotation,
  hasStatus,
}: {
  title: string
  tooltip: string
  isMulti: boolean
  altitude: string
  rotation: string
  hasStatus: boolean
}) {
  return (
    <>
      <SimpleTooltip
        title={
          isMulti ? (
            <span style={{ whiteSpace: 'pre-line' }}>{tooltip}</span>
          ) : (
            ''
          )
        }
        side="left"
      >
        <p
          className={cn(
            'm-0 mb-1 font-semibold text-[11px]',
            isMulti ? 'cursor-help' : 'cursor-default',
          )}
        >
          {title}
        </p>
      </SimpleTooltip>
      <p
        className={cn(
          'm-0 text-[10px] text-muted-foreground',
          hasStatus ? 'mb-0.5' : 'mb-2',
        )}
      >
        Alt: {altitude} &nbsp; Rot: {rotation}
      </p>
    </>
  )
}

function PieceStatusIndicators({
  isMulti,
  conflicted,
  conflictedReason,
  unsupported,
  unsupportedReason,
  buried,
  partiallyBuried,
  subBuried,
}: {
  isMulti: boolean
  conflicted: number
  conflictedReason?: string
  unsupported: number
  unsupportedReason?: string
  buried: number
  partiallyBuried: number
  subBuried: number
}) {
  if (!conflicted && !unsupported && !buried && !partiallyBuried && !subBuried)
    return null

  return (
    <div className="mb-1.5">
      {conflicted > 0 && (
        <p
          title={conflictedReason ?? 'Piece collides with other pieces'}
          className="m-0 font-bold text-[10px] text-destructive leading-snug"
        >
          {isMulti
            ? `${conflicted} conflicted`
            : conflictedReason
              ? `Conflicted: ${conflictedReason}`
              : 'Conflicted'}
        </p>
      )}
      {unsupported > 0 && (
        <p className="m-0 font-bold text-[10px] text-warning leading-snug">
          {isMulti
            ? `${unsupported} unsupported`
            : `Unsupported: ${unsupportedReason}`}
        </p>
      )}
      {buried > 0 && (
        <p
          title="No hexes from this piece show to the surface"
          className="m-0 text-[10px] text-muted-foreground leading-snug"
        >
          {isMulti ? `${buried} buried` : 'Buried'}
        </p>
      )}
      {partiallyBuried > 0 && (isMulti || buried === 0) && (
        <p
          title="At least one hex from this piece is covered by land above it"
          className="m-0 text-[10px] text-muted-foreground leading-snug"
        >
          {isMulti
            ? `${partiallyBuried - buried} partially buried`
            : 'Partially buried'}
        </p>
      )}
      {subBuried > 0 && (
        <p
          title="All sides of this piece are connected to other pieces"
          className="m-0 text-[10px] text-muted-foreground leading-snug"
        >
          {isMulti ? `${subBuried} subterrain-buried` : 'Subterrain-buried'}
        </p>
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
  onZoom,
  onMove,
  onRotate,
  onAltitude,
  onPreviewMove,
  onPreviewRotate,
  onPreviewAltitude,
  onClearPreview,
}: {
  selectedPieceIDs: string[]
  pivotEnabled: boolean
  disabledMoveDirections: number[]
  canMoveDown: boolean
  allHalfLevelFluid: boolean
  onZoom: () => void
  onMove: (direction: number) => void
  onRotate: (direction: 1 | -1) => void
  onAltitude: (delta: number) => void
  onPreviewMove: (direction: number) => void
  onPreviewRotate: (direction: 1 | -1) => void
  onPreviewAltitude: (delta: number) => void
  onClearPreview: () => void
}) {
  const isMulti = selectedPieceIDs.length > 1
  const rotateButton = (direction: 1 | -1, title: string, label: string) => (
    <Button
      key={direction}
      title={title}
      onClick={() => onRotate(direction)}
      onMouseEnter={() => onPreviewRotate(direction)}
      onMouseLeave={onClearPreview}
      onFocus={() => onPreviewRotate(direction)}
      onBlur={onClearPreview}
      variant="outline"
      size="sm"
      className="min-h-7 px-2 uppercase"
      style={{ fontSize: FONT_SIZE }}
    >
      {label}
    </Button>
  )
  const altitudeButton = (delta: number, title: string, label: string) => (
    <Button
      key={delta}
      title={title}
      disabled={delta < 0 && !canMoveDown}
      onClick={() => onAltitude(delta)}
      onMouseEnter={() => onPreviewAltitude(delta)}
      onMouseLeave={onClearPreview}
      onFocus={() => onPreviewAltitude(delta)}
      onBlur={onClearPreview}
      variant="outline"
      size="sm"
      className="min-h-7 px-2 uppercase"
      style={{ fontSize: FONT_SIZE }}
    >
      {label}
    </Button>
  )

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        title={`Zoom to selected terrain${selectedPieceIDs.length > 1 ? 's' : ''}`}
        onClick={onZoom}
        className="mt-0.5 mb-1 min-h-7 w-full uppercase"
        style={{ fontSize: FONT_SIZE }}
      >
        {`Zoom To Selected${selectedPieceIDs.length > 1 ? ' Pieces' : ' Piece'}`}
      </Button>
      <HexDirectionPad
        label={`Move selected ${isMulti ? 'pieces' : 'piece'}`}
        onMove={onMove}
        onPreviewMove={onPreviewMove}
        onClearPreview={onClearPreview}
        disabledDirections={disabledMoveDirections}
      />
      <ButtonGroup
        aria-label={
          isMulti && pivotEnabled
            ? 'Rotate selected pieces around the pivot hex'
            : 'Rotate selected piece'
        }
        className="mt-1"
      >
        {rotateButton(
          -1,
          isMulti && pivotEnabled
            ? 'Rotate selected pieces around the pivot hex counter-clockwise'
            : 'Rotate selected piece counter-clockwise',
          '↺ CCW',
        )}
        {rotateButton(
          1,
          isMulti && pivotEnabled
            ? 'Rotate selected pieces around the pivot hex clockwise'
            : 'Rotate selected piece clockwise',
          'CW ↻',
        )}
      </ButtonGroup>
      <ButtonGroup aria-label="Move selected piece altitude" className="mt-1">
        {altitudeButton(1, 'Move selected piece up one level', '↑ Up')}
        {altitudeButton(-1, 'Move selected piece down one level', '↓ Down')}
      </ButtonGroup>
      {allHalfLevelFluid && (
        <ButtonGroup
          aria-label="Move selected piece half-level"
          className="mt-1"
        >
          {altitudeButton(0.5, 'Move selected piece up half a level', '↑ Up ½')}
          {altitudeButton(
            -0.5,
            'Move selected piece down half a level',
            '↓ Down ½',
          )}
        </ButtonGroup>
      )}
      <ButtonGroup className="mt-1">
        <DeletePieceButton />
      </ButtonGroup>
      <ConvertTerrainQuickSelect pieceUIDs={selectedPieceIDs} />
    </>
  )
}

/**
 * All controls for manipulating the currently selected piece(s):
 * - title / alt / rot readout
 * - translate (6 directions)
 * - rotate (CW / CCW)
 * - raise / lower altitude
 * - delete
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
  const hexMap = useBoundStore((s) => s.hexMap)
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
  const { width: mapWidth, length: mapLength } =
    getBoardHexesRectangularMapDimensions(boardHexes)

  const selectedBoardPieces = boardPieces.filter((bp) =>
    selectedPieceIDs.includes(bp.uid),
  )
  const selectedTransformPieces = includeFortressBannerPairs(
    includeCastleBaseWallPairs(selectedBoardPieces, boardPieces),
    boardPieces,
  )
  const hasCastlePair = hasCastleBaseWallPair(
    selectedTransformPieces,
    boardPieces,
  )
  const isTransformMulti = selectedTransformPieces.length > 1
  const disabledMoveDirections = Object.keys(HEX_DIRECTIONS)
    .map(Number)
    .filter(
      (direction) =>
        !canShiftPieces(direction, selectedTransformPieces, boardHexes, hexMap),
    )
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
  const previewMove = (direction: number) => {
    if (
      !canShiftPieces(direction, selectedTransformPieces, boardHexes, hexMap)
    ) {
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(
      selectedTransformPieces.map((bp) => ({
        ...bp,
        pieceCoords: hexUtilsAdd(bp.pieceCoords, HEX_DIRECTIONS[direction]),
      })),
    )
  }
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
          selectedPieceIDs[selectedPieceIDs.length - 1],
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
  const clearPreview = () => setPiecePreviews(null)

  // --- Action handlers ---
  const moveSelectedPiece = (direction: number) => {
    if (!canShiftPieces(direction, selectedTransformPieces, boardHexes, hexMap))
      return
    setPiecePreviews(null)
    // one store update: one undo step, and the pieces move as a group
    movePieces({
      moves: selectedTransformPieces.map((bp) => ({
        uid: bp.uid,
        newPieceCoords: hexUtilsAdd(bp.pieceCoords, HEX_DIRECTIONS[direction]),
      })),
    })
    const movedPieces = selectedTransformPieces.map((bp) => ({
      ...bp,
      pieceCoords: hexUtilsAdd(bp.pieceCoords, HEX_DIRECTIONS[direction]),
    }))
    if (!canShiftPieces(direction, movedPieces, boardHexes, hexMap)) {
      setPiecePreviews(null)
      return
    }
    setPiecePreviews(
      movedPieces.map((bp) => ({
        ...bp,
        pieceCoords: hexUtilsAdd(bp.pieceCoords, HEX_DIRECTIONS[direction]),
      })),
    )
  }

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

  return (
    <>
      <PieceInfo
        title={titleLabel}
        tooltip={tooltipLines}
        isMulti={isMulti}
        altitude={altLabel}
        rotation={rotLabel}
        hasStatus={Boolean(
          conflictedCount ||
            unsupportedCount ||
            buriedCount ||
            partiallyBuriedCount ||
            subBuriedCount,
        )}
      />
      <PieceStatusIndicators
        isMulti={isMulti}
        conflicted={conflictedCount}
        conflictedReason={conflictedReason}
        unsupported={unsupportedCount}
        unsupportedReason={unsupportedReason}
        buried={buriedCount}
        partiallyBuried={partiallyBuriedCount}
        subBuried={subBuriedCount}
      />
      {hiddenSelectionMessage && (
        <p className="m-0 mb-1 text-[10px] text-muted-foreground">
          {hiddenSelectionMessage}
        </p>
      )}
      {selectedPieceIDs.length === 1 && selectedBoardPieces.length === 1 && (
        <SimpleTooltip title="Use this piece as the pen">
          <Button
            variant="outline"
            size="sm"
            aria-label="Use selected piece as pen"
            onClick={() =>
              pickPieceAsPenMode(firstBp.uid, { preserveSelection: true })
            }
            className="mt-0.5 mb-1 min-h-7 w-full uppercase"
            style={{ fontSize: FONT_SIZE }}
          >
            Use as Pen
          </Button>
        </SimpleTooltip>
      )}
      <PieceTransformControls
        selectedPieceIDs={selectedPieceIDs}
        pivotEnabled={pivotEnabled}
        disabledMoveDirections={disabledMoveDirections}
        canMoveDown={
          hasCastlePair
            ? selectedTransformPieces.every((bp) => bp.altitude > 0)
            : selectedBoardPieces.some((bp) => bp.altitude > 0)
        }
        allHalfLevelFluid={allHalfLevelFluid}
        onZoom={handleZoomToSelected}
        onMove={moveSelectedPiece}
        onRotate={rotateSelectedPiece}
        onAltitude={moveSelectedPieceAltitude}
        onPreviewMove={previewMove}
        onPreviewRotate={previewRotate}
        onPreviewAltitude={previewAltitude}
        onClearPreview={clearPreview}
      />
    </>
  )
}

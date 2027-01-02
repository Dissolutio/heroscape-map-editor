import { Button } from '@/components/ui/button'
import { endPick } from '../controls/buildDock/choosePiece'
import type { ThreeEvent } from '@react-three/fiber'
import { closeSnackbar, enqueueSnackbar } from 'notistack'
import { getPieceIDForPenMode } from '../data/flatPieceSizes.ts'
import { IDENTICAL_PIECE_MESSAGE } from '../data/duplicatePieces.ts'
import {
  getLaurAddonAim,
  getLaurAddonOpenRotations,
} from '../data/laurAddonPlacement.ts'
import { getBattlementPenAim } from '../data/battlementPlacement.ts'
import { getFortressBannerEdge } from '../data/fortressBannerAim.ts'
import { getPieceDisplayedLevel } from '../data/placementLevels.ts'
import { LAUR_ADDON_STACK_INCREMENT } from '../data/laurAddonStacking.ts'
import {
  decideLaurVariantPlacement,
  getLaurStackableVariantID,
} from '../data/laurVariantPenModes.ts'
import {
  getMarkerSurfaceMessage,
  getObjectiveMarkerPlacementStatus,
} from '../data/objectiveMarkerPlacement.ts'
import {
  OBJECTIVE_MARKER_PEN_MODE,
  type ObjectiveMarker,
  getObjectiveMarkerDraftContent,
} from '../data/objectiveMarkers.ts'
import { piecesSoFar } from '../data/pieces.ts'
import { isPortAddonPieceID } from '../data/portPieces.ts'
import { findVoidMatAtTableHex, getPaintRotation } from '../data/voidMat.ts'
import {
  LAUR_STACKABLE_VARIANT_UNAVAILABLE_MESSAGE,
  type ResolvedPlacement,
  type PlacementPolicy,
  isPlacementBlocked,
  evaluatePlacementPlan,
  getPlacementPolicy,
  placementBlockedMessages,
  resolvePlacement,
  resolvePlacementPlan,
} from '../data/placement.ts'
import getPieceTemplateCoords from '../data/rotationTransforms.ts'
import {
  GLYPHS_HIDDEN_MESSAGE,
  START_ZONES_HIDDEN_MESSAGE,
} from '../data/startZoneVisibility.ts'
import { OBJECTIVE_MARKERS_HIDDEN_MESSAGE } from '../data/objectiveMarkerVisibility.ts'
import {
  getMarkerTargetAltitude,
  getOverlayLevel,
} from '../data/overlayLevels.ts'
import {
  RECONCILABLE_LAUR_PIECE_PAIRS,
  countPiecesUsedWithLaurStacking,
  reconcileLaurLegacyToStackableUsage,
} from '../inventory/laurInventoryReconcile.ts'
import useBoundStore from '../store/store.ts'
import {
  type BoardHex,
  HexTerrain,
  PICK_PEN_MODE,
  type Piece,
  type PieceInventory,
  SELECT_PEN_MODE,
  Pieces,
} from '../types.ts'
import { isFluidTerrainHex } from '../utils/board-utils.ts'
import { cubeToPixel } from '../utils/hex-utils.ts'
import { triggerHaptic } from '../utils/haptics.ts'
import {
  didFluidStackCrossWarningLimit,
  getFluidRunLengthAt,
} from '../utils/fluidStacks.ts'
import {
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
} from '../utils/terrain-constraints.ts'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode.tsx'
import { getPiecesLeft } from '../utils/pieceStock.ts'
import { undoWithSelectionRestore } from '../utils/undoWithSelectionRestore.ts'
import { warnIfTallFluidStack } from '../utils/warnAboutLoadedMap.ts'
import {
  didLastPointerGestureMove,
  isPointerReleaseMoved,
} from '../utils/pointerGesture.ts'
import { startPlacementRest } from './placementRest'

type ClickHandlerDependencies = Pick<
  ReturnType<typeof useBoundStore.getState>,
  | 'addObjectiveMarker'
  | 'boardHexes'
  | 'boardPieces'
  | 'hexMap'
  | 'paintTile'
  | 'penMode'
  | 'penModeRotation'
  | 'pieceSize'
  | 'toggleSelectedPieceID'
> & {
  objectiveMarkerMapHexIDs: ReadonlySet<string>
}

type EmptyHexClickHandlerDependencies = Pick<
  ReturnType<typeof useBoundStore.getState>,
  'penMode' | 'toggleSelectedPieceID'
>

/**
 * Select mode, a click on an empty table hex: select the Void Mat lying
 * there (nothing else is at that spot, or the click would have hit it), or
 * clear the selection. Shift/Ctrl/Cmd adds the mat to the selection.
 */

export function createEmptyHexClickHandler({
  penMode,
  toggleSelectedPieceID,
}: EmptyHexClickHandlerDependencies) {
  return (event: ThreeEvent<MouseEvent>, boardHex?: BoardHex) => {
    if (useBoundStore.getState().isTakingPicture) return
    event.stopPropagation()
    if (event.intersections[0]?.eventObject !== event.eventObject) return
    if (event.button !== 0 || penMode !== SELECT_PEN_MODE) return
    if (didLastPointerGestureMove(event.button)) return
    const isMultiSelect = event.shiftKey || event.ctrlKey || event.metaKey
    const { boardPieces, boardHexes } = useBoundStore.getState()
    const mat = boardHex
      ? findVoidMatAtTableHex(boardPieces, boardHexes, boardHex)
      : undefined
    if (mat) {
      toggleSelectedPieceID(mat.uid, isMultiSelect, {
        x: event.point.x,
        z: event.point.z,
      })
      return
    }
    if (isMultiSelect) return
    toggleSelectedPieceID('')
  }
}

function getAvailableLaurStackableInventory(): PieceInventory | undefined {
  const state = useBoundStore.getState()
  const hasConstraints = hasActiveTerrainConstraints({
    setsUsed: state.hexMap.setsUsed,
    terrainConstraintSource: state.terrainConstraintSource,
    customConstraintInventoryFileName: state.customConstraintInventoryFileName,
  })
  if (!hasConstraints) return undefined

  const availableInventory = getEffectiveTerrainConstraintInventory({
    setsUsed: state.hexMap.setsUsed,
    terrainConstraintSource: state.terrainConstraintSource,
    customConstraintInventory: state.customConstraintInventory,
    userPieceInventory: state.userPieceInventory,
  })
  const usedInventory = countPiecesUsedWithLaurStacking(state.boardPieces)
  const reconciledUsedInventory = reconcileLaurLegacyToStackableUsage({
    usedInventory,
    availableInventory,
  }).reconciledUsedInventory

  return Object.fromEntries(
    RECONCILABLE_LAUR_PIECE_PAIRS.map(({ stackableID }) => [
      stackableID,
      (availableInventory[stackableID] ?? 0) -
        (reconciledUsedInventory[stackableID] ?? 0),
    ]),
  )
}

function highlightUndo() {
  try {
    if (
      typeof window !== 'undefined' &&
      !localStorage.getItem('dock-undo-seen')
    ) {
      localStorage.setItem('dock-undo-seen', '1')
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        for (const button of document.querySelectorAll(
          'button[aria-label^="Undo ("]',
        ))
          button.animate(
            [
              { scale: 1 },
              { scale: 1.18, background: 'var(--accent)' },
              { scale: 1 },
            ],
            { duration: 550, iterations: 2 },
          )
    }
  } catch {
    // Private browsing can disable storage. Placement must still finish.
  }
}
function finishPiecePlacement() {
  highlightUndo()
  useBoundStore.getState().toggleSelectedPieceID('')
  startPlacementRest()
}

function placeStackableLaurVariant(
  piece: Piece,
  placement: Pick<ResolvedPlacement, 'coords' | 'altitude' | 'rotation'>,
  placementPolicy?: PlacementPolicy,
  placementRequest?: {
    pointerHex: BoardHex
    rotation: number
    worldPoint?: { x: number; z: number }
  },
) {
  const state = useBoundStore.getState()
  state.togglePenMode(piece.id)
  const error = state.paintTile({
    piece,
    clickedHexCoords: placement.coords,
    altitude: placement.altitude,
    rotation: placement.rotation,
    placementPolicy,
    placementRequest,
  })
  if (error?.message === IDENTICAL_PIECE_MESSAGE) return
  if (error) {
    enqueueSnackbar({
      message: `Add piece error: ${error.message}.`,
      variant: 'error',
      autoHideDuration: 5000,
    })
    return
  }

  finishPiecePlacement()
  enqueueSnackbar({
    message: 'Placed the stackable version',
    variant: 'success',
    action: (snackbarId) => (
      <Button
        variant="plain"
        onClick={() => {
          closeSnackbar(snackbarId)
          undoWithSelectionRestore()
        }}
      >
        Undo
      </Button>
    ),
  })
}

export function createMapClickHandler({
  addObjectiveMarker,
  boardHexes,
  boardPieces,
  objectiveMarkerMapHexIDs,
  paintTile,
  penMode,
  penModeRotation,
  pieceSize,
  toggleSelectedPieceID,
}: ClickHandlerDependencies) {
  return (event: ThreeEvent<PointerEvent>, hex: BoardHex) => {
    if (useBoundStore.getState().isTakingPicture) return
    event.stopPropagation() // prevent pass through
    if (isPointerReleaseMoved()) return
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (event.button !== 0) {
      // TODO: MultiSelect Copy/Paste: Can paste in copied templates! BUT, user must agree to reading text/images from the clipboard
      // const myClipboard = await navigator.clipboard.readText()
      return
    }
    const state = useBoundStore.getState()
    if (state.penMode === PICK_PEN_MODE) {
      if (hex.boardPieceUID) {
        pickPieceAsPenMode(hex.boardPieceUID)
        endPick()
      } else {
        // MapDisplay3D's capture-phase raycast handles table-level pieces.
      }
      return
    }

    const clickedPiece = hex.boardPieceUID
      ? state.boardPieces.find((piece) => piece.uid === hex.boardPieceUID)
      : undefined
    const clickedPieceDefinition =
      clickedPiece && piecesSoFar[clickedPiece.inventoryID]
    if (
      state.cameraMode === 'birdsEye' &&
      // Exact on purpose, unlike classifyBirdsEyeLevel: a click on a tile half
      // a level down builds on it, as the preview shows.
      // A battlement goes on an edge of the land at the level shown.
      !(
        state.penMode === Pieces.battlement &&
        clickedPiece?.inventoryID !== Pieces.battlement
      ) &&
      // And a banner, on a battlement or any hex.
      !(
        state.penMode === Pieces.fortressBanner &&
        clickedPiece?.inventoryID !== Pieces.fortressBanner
      ) &&
      clickedPiece &&
      clickedPieceDefinition &&
      getPieceDisplayedLevel(clickedPieceDefinition, clickedPiece, {
        boardHexes: state.boardHexes,
        boardPieces: state.boardPieces,
      }) === state.viewingLevel
    ) {
      toggleSelectedPieceID(
        clickedPiece.uid,
        event.shiftKey || event.ctrlKey || event.metaKey,
        event.point ? { x: event.point.x, z: event.point.z } : undefined,
        hex,
      )
      return
    }

    // Select Hex
    if (penMode === SELECT_PEN_MODE) {
      if (hex.boardPieceUID) {
        const isMultiSelect = event.shiftKey || event.ctrlKey || event.metaKey
        toggleSelectedPieceID(
          hex.boardPieceUID,
          isMultiSelect,
          event.point ? { x: event.point.x, z: event.point.z } : undefined,
          hex,
        )
      }
      return
    }
    if (penMode === OBJECTIVE_MARKER_PEN_MODE) {
      const state = useBoundStore.getState()
      if (!state.isShowObjectiveMarkers) {
        enqueueSnackbar({
          message: OBJECTIVE_MARKERS_HIDDEN_MESSAGE,
          variant: 'info',
        })
        return
      }
      const draft = state.objectiveMarkerDraft
      const content = getObjectiveMarkerDraftContent(
        state.hexMap.objectiveMarkers ?? [],
        draft,
      )
      const marker: ObjectiveMarker = {
        uid: '',
        anchor: {
          q: hex.q,
          r: hex.r,
          s: hex.s,
          altitude: getMarkerTargetAltitude(
            getPlacementPolicy(state.cameraMode, state.viewingLevel),
            hex.altitude,
            hex,
            state.boardHexes,
          ),
        },
        size: draft.size,
        style: draft.style,
        content,
        name: draft.name,
        rotation: (penModeRotation % 6) as 0 | 1 | 2 | 3 | 4 | 5,
      }
      const placement = getObjectiveMarkerPlacementStatus({
        marker,
        boardHexes: state.boardHexes,
        mapHexIDs: objectiveMarkerMapHexIDs,
        hexMap: state.hexMap,
        markers: state.hexMap.objectiveMarkers ?? [],
        boardPieces: state.boardPieces,
        followLand: state.isOverlayPiecesFollowLand,
      })
      if (placement.status === 'blocked') {
        enqueueSnackbar({
          message: getMarkerSurfaceMessage(state.cameraMode),
          variant: 'warning',
          autoHideDuration: 2500,
        })
        return
      }
      const uid = addObjectiveMarker(marker)
      if (!uid) {
        enqueueSnackbar({
          message: 'Objective marker could not be placed.',
          variant: 'warning',
          autoHideDuration: 2500,
        })
      } else {
        showLevelOfMarker(marker.anchor.altitude)
        highlightUndo()
        if (draft.pickedNumberOnce) {
          useBoundStore.getState().updateObjectiveMarkerDraft({
            pickedNumberOnce: false,
          })
        }
        toggleSelectedPieceID('')
      }
      return
    }
    const pieceID = getPieceIDForPenMode(penMode, pieceSize)
    placeFromGesture(
      pieceID,
      getPaintRotation(pieceID, hex, penModeRotation),
      hex,
      event.point,
      { paintTile, boardHexes, boardPieces, toggleSelectedPieceID },
      event.shiftKey || event.ctrlKey || event.metaKey,
    )
  }
}

/** A marker on the top land opens one more level, as a glyph does. */
function showLevelOfMarker(altitude: number) {
  const { viewingLevel, toggleViewingLevel } = useBoundStore.getState()
  const level = getOverlayLevel(altitude)
  if (level > viewingLevel) toggleViewingLevel(level)
}

export function warnNoPiecesLeft(
  piece: Piece,
  currentState: ReturnType<
    typeof useBoundStore.getState
  > = useBoundStore.getState(),
) {
  if (getPiecesLeft(currentState, piece.id) !== 0) return
  enqueueSnackbar({
    message: `No ${piece.title} left in this map's terrain.`,
    variant: 'warning',
    autoHideDuration: 8000,
    action: (key) => (
      <Button
        variant="plain"
        onClick={() => {
          closeSnackbar(key)
          useBoundStore.getState().openTerrainConstraints()
        }}
      >
        Change terrain
      </Button>
    ),
    // One message for a whole paint stroke
    key: 'terrain-limit-reached',
    preventDuplicate: true,
  })
  triggerHaptic('placementRefused', currentState.isVibrationEnabled)
}

/** Taps, strokes and stock drops share the same resolver and commit path. */
export function placeFromGesture(
  pieceMode: string,
  penModeRotation: number,
  hex: BoardHex,
  point?: { x: number; z: number },
  {
    paintTile,
    boardHexes,
    boardPieces,
    toggleSelectedPieceID,
  }: Pick<
    ClickHandlerDependencies,
    'paintTile' | 'boardHexes' | 'boardPieces' | 'toggleSelectedPieceID'
  > = useBoundStore.getState(),
  multi = false,
  fixedBattlementRotation = false,
) {
  const piece = piecesSoFar[pieceMode]
  if (!piece) {
    return
  }
  const currentState = useBoundStore.getState()
  const policy = getPlacementPolicy(
    currentState.cameraMode,
    currentState.viewingLevel,
  )
  const placementBoard = {
    boardHexes: currentState.boardHexes,
    boardPieces: currentState.boardPieces,
    hexMap: currentState.hexMap,
    setsUsed: currentState.hexMap.setsUsed,
  }
  const previousAim =
    currentState.laurAddonAim?.pieceID === piece.id &&
    currentState.laurAddonAim.hexID === hex.id
      ? currentState.laurAddonAim
      : null
  const center = cubeToPixel(hex)
  const aim = isPortAddonPieceID(piece.id)
    ? getLaurAddonAim(
        previousAim,
        piece.id,
        hex,
        point ? { x: point.x, z: point.z } : { x: center.x, z: center.y },
        getLaurAddonOpenRotations(
          piece.id,
          hex,
          hex.altitude,
          currentState.boardPieces,
        ),
        previousAim?.rotation ?? penModeRotation,
      )
    : null
  if (!currentState.isDraggingPiece) currentState.setLaurAddonAim(aim)
  const placementRotation =
    piece.id === Pieces.battlement && !fixedBattlementRotation
      ? getBattlementPenAim(hex, point, penModeRotation, placementBoard, policy)
          .rotation
      : piece.id === Pieces.fortressBanner
        ? getFortressBannerEdge(
            hex,
            point,
            penModeRotation,
            placementBoard,
            policy,
          )
        : (aim?.rotation ?? penModeRotation)
  const placementPlan = resolvePlacementPlan(
    piece,
    hex,
    placementRotation,
    placementBoard,
    {
      worldPoint: point ? { x: point.x, z: point.z } : undefined,
      policy,
      laurAddonAim: aim,
    },
  )
  const placement = placementPlan.resolution
  const placementRequest = {
    pointerHex: hex,
    rotation: placementRotation,
    worldPoint: point ? { x: point.x, z: point.z } : undefined,
    laurAddonAim: aim,
  }
  if (isPlacementBlocked(placement)) {
    const message =
      placementBlockedMessages[placement.blocked] ??
      (policy.mode === 'exact'
        ? 'This piece cannot be placed on that surface.'
        : undefined)
    if (message) {
      enqueueSnackbar({ message, variant: 'warning', autoHideDuration: 5000 })
    }
    triggerHaptic('placementRefused', currentState.isVibrationEnabled)
    return
  }
  if (policy.mode === 'exact') {
    const evaluation = evaluatePlacementPlan(placementBoard, placementPlan, {
      glyphsFollowLand: currentState.isOverlayPiecesFollowLand,
    })
    if (evaluation.status === 'blocked') {
      enqueueSnackbar({
        message:
          evaluation.reason === 'duplicatePiece'
            ? IDENTICAL_PIECE_MESSAGE
            : (placementBlockedMessages[
                evaluation.reason as keyof typeof placementBlockedMessages
              ] ??
              evaluation.reason ??
              'This placement is not allowed.'),
        variant: 'warning',
        autoHideDuration: 5000,
      })
      triggerHaptic('placementRefused', currentState.isVibrationEnabled)
      return
    }
  }

  const stackableID = getLaurStackableVariantID(piece.id)
  const target = boardPieces.find(
    (boardPiece) => boardPiece.uid === hex.boardPieceUID,
  )
  if (stackableID && target) {
    const stackablePiece = piecesSoFar[stackableID]
    if (!stackablePiece) {
      throw new Error(`Missing Laur stackable piece definition: ${stackableID}`)
    }
    const stackablePlacement = resolvePlacement(
      stackablePiece,
      hex,
      placementRotation,
      { boardHexes, boardPieces, hexMap: currentState.hexMap },
      {
        worldPoint: point ? { x: point.x, z: point.z } : undefined,
        policy,
      },
    )
    if (!isPlacementBlocked(stackablePlacement)) {
      const isStackPosition =
        stackablePlacement.rule === 'pillarStack' ||
        (stackablePlacement.rule === 'laurAddon' &&
          stackablePlacement.altitude ===
            target.altitude + LAUR_ADDON_STACK_INCREMENT)
      const decision = decideLaurVariantPlacement({
        penID: piece.id,
        target: {
          inventoryID: target.inventoryID,
          isStackPosition,
        },
        availableInventory: isStackPosition
          ? getAvailableLaurStackableInventory()
          : undefined,
      })
      if (decision.kind === 'ask') {
        enqueueSnackbar({
          message: LAUR_STACKABLE_VARIANT_UNAVAILABLE_MESSAGE,
          variant: 'warning',
          action: (snackbarId) => (
            <Button
              variant="plain"
              onClick={() => {
                closeSnackbar(snackbarId)
                placeStackableLaurVariant(
                  stackablePiece,
                  stackablePlacement,
                  policy,
                  placementRequest,
                )
              }}
            >
              Switch anyway
            </Button>
          ),
          autoHideDuration: 10000,
        })
        return
      }
      if (decision.kind === 'place-as' && decision.pieceID !== piece.id) {
        placeStackableLaurVariant(
          stackablePiece,
          stackablePlacement,
          policy,
          placementRequest,
        )
        return
      }
    }
  }

  if (getPiecesLeft(currentState, piece.id) === 0) {
    warnNoPiecesLeft(piece, currentState)
    return
  }

  const { coords, altitude, rotation } = placement
  const error = paintTile({
    piece,
    clickedHexCoords: coords,
    altitude,
    rotation,
    placementPolicy: policy,
    placementRequest,
    automaticBases: placementPlan.automaticBases?.map(
      ({ piece, coords, altitude, rotation }) => ({
        piece,
        clickedHexCoords: coords,
        altitude,
        rotation,
      }),
    ),
  })
  // A fluid tile stacked on fluid tops out half a level up; warn when that
  // makes a straight run taller than the real tiles line up.
  if (!error && placement.rule === 'land' && isFluidTerrainHex(piece.terrain)) {
    const { boardHexes: hexesAfterPaint } = useBoundStore.getState()
    const footprint = getPieceTemplateCoords({
      clickedHex: coords,
      rotation,
      template: piece.template,
      isVsTile: false,
    })
    const runLengths = footprint.map((coord) => ({
      previous: getFluidRunLengthAt(boardHexes, coord, altitude),
      current: getFluidRunLengthAt(hexesAfterPaint, coord, altitude + 0.5),
    }))
    if (
      runLengths.some(({ previous, current }) =>
        didFluidStackCrossWarningLimit(previous, current),
      )
    ) {
      warnIfTallFluidStack(
        enqueueSnackbar,
        Math.max(...runLengths.map(({ current }) => current)),
      )
    }
  }
  // Error from add/remove piece, report error and select piece
  if (error?.message === IDENTICAL_PIECE_MESSAGE) return
  if (error) {
    console.log('🚀 ~ error:', error)
    enqueueSnackbar({
      message: `Add piece error: ${error.message}.`,
      variant: 'error',
      autoHideDuration: 5000,
    })
    // as a hacky thing, if we didn't paint a piece maybe the user was trying to select one
    toggleSelectedPieceID(hex.boardPieceUID ?? '', multi)
  }
  // Placed new piece, deselect piece
  else {
    if (
      piece.terrain === HexTerrain.startZone &&
      !useBoundStore.getState().isShowStartZones
    ) {
      enqueueSnackbar({
        message: START_ZONES_HIDDEN_MESSAGE,
        variant: 'info',
      })
    }
    if (
      (piece.terrain === HexTerrain.glyphPower ||
        piece.terrain === HexTerrain.glyphTreasure) &&
      !useBoundStore.getState().isShowGlyphs
    ) {
      enqueueSnackbar({
        message: GLYPHS_HIDDEN_MESSAGE,
        variant: 'info',
      })
    }
    finishPiecePlacement()
  }
}

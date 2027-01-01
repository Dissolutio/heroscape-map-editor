import type { CameraControls } from '@react-three/drei'
import { useCallback, useMemo, useRef, type RefObject } from 'react'
import { Vector3 } from 'three'
import { includeCastleBaseWallPairs } from '../data/castleBaseWallPairing'
import { includeFortressBannerPairs } from '../data/fortressBanner'
import { mapTableHexes } from '../data/fitMapToPieces'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from '../data/objectiveMarkers'
import { canShiftPieces } from '../data/shiftAllPieces'
import useBoundStore, {
  discardTemporalHistoryEntry,
  type AppTemporalSnapshot,
  type AppState,
} from '../store/store'
import type { CubeCoordinate } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { getBoardHex3DCoords } from '../utils/map-utils'

type Hold = {
  direction: number
  isTouch: boolean
  historySnapshot: AppTemporalSnapshot | undefined
  timer: ReturnType<typeof setTimeout> | undefined
}

type SelectionState = Pick<
  AppState,
  'boardPieces' | 'boardHexes' | 'selectedPieceIDs'
>

type MarkerPlacementState = Pick<
  AppState,
  'boardHexes' | 'boardPieces' | 'hexMap' | 'isOverlayPiecesFollowLand'
>

const EMPTY_OBJECTIVE_MARKERS: ObjectiveMarker[] = []

function getMovePieces(state: SelectionState) {
  const selected = state.boardPieces.filter((piece) =>
    state.selectedPieceIDs.includes(piece.uid),
  )
  return includeFortressBannerPairs(
    includeCastleBaseWallPairs(selected, state.boardPieces),
    state.boardPieces,
  )
}

function getMarkerMoveStatus(
  state: MarkerPlacementState,
  marker: ObjectiveMarker,
) {
  return getObjectiveMarkerPlacementStatus({
    marker,
    boardHexes: state.boardHexes,
    mapHexIDs: mapTableHexes(state.hexMap),
    markers: state.hexMap.objectiveMarkers ?? [],
    boardPieces: state.boardPieces,
    hexMap: state.hexMap,
    followLand: state.isOverlayPiecesFollowLand,
  })
}

function keepMoveTargetVisible(
  cameraControlsRef: RefObject<CameraControls>,
  obstructionRef: RefObject<HTMLElement | null> | undefined,
) {
  const state = useBoundStore.getState()
  const controls = cameraControlsRef.current
  if (!controls) return
  const selectedUIDs = new Set(getMovePieces(state).map((piece) => piece.uid))
  const hexes: (CubeCoordinate & { altitude: number })[] = Object.values(
    state.boardHexes,
  )
    .filter((hex) => hex.boardPieceUID && selectedUIDs.has(hex.boardPieceUID))
    .map(({ q, r, s, altitude }) => ({ q, r, s, altitude }))
  const marker = state.hexMap.objectiveMarkers?.find(
    (item) => item.uid === state.selectedObjectiveMarkerUID,
  )
  if (marker) {
    const footprint = getObjectiveMarkerFootprint(marker)
    hexes.push(
      ...footprint.map((hex) => ({
        ...hex,
        altitude: marker.anchor.altitude,
      })),
    )
  }
  if (!hexes.length) return

  const canvas = document.querySelector<HTMLCanvasElement>('canvas')
  if (!canvas) return
  const bounds = canvas.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return
  const visible = {
    left: bounds.left + 8,
    right: bounds.right - 8,
    top: bounds.top + 8,
    bottom: bounds.bottom - 8,
  }
  const projected = hexes.map((hex) => {
    const world = getBoardHex3DCoords(hex)
    const point = new Vector3(world.x, world.y, world.z).project(
      controls.camera,
    )
    return {
      x: bounds.left + ((point.x + 1) * bounds.width) / 2,
      y: bounds.top + ((1 - point.y) * bounds.height) / 2,
      depth: point.z,
    }
  })
  const minX = Math.min(...projected.map((point) => point.x))
  const maxX = Math.max(...projected.map((point) => point.x))
  const minY = Math.min(...projected.map((point) => point.y))
  const maxY = Math.max(...projected.map((point) => point.y))
  // A panel beside the map covers none of it, nor one in a corner that the
  // pieces are not over.
  const panel = obstructionRef?.current?.getBoundingClientRect()
  if (panel && panel.left < maxX && panel.right > minX)
    visible.bottom = Math.min(visible.bottom, panel.top - 12)
  if (visible.bottom <= visible.top) return
  const shiftX =
    minX < visible.left
      ? visible.left - minX
      : maxX > visible.right
        ? visible.right - maxX
        : 0
  const shiftY =
    minY < visible.top
      ? visible.top - minY
      : maxY > visible.bottom
        ? visible.bottom - maxY
        : 0
  if (shiftX === 0 && shiftY === 0) return

  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  const center = projected[0]
  if (!center) return
  const ndc = new Vector3(
    ((centerX - bounds.left) / bounds.width) * 2 - 1,
    1 - ((centerY - bounds.top) / bounds.height) * 2,
    center.depth,
  )
  const shifted = new Vector3(
    ndc.x + (shiftX * 2) / bounds.width,
    ndc.y - (shiftY * 2) / bounds.height,
    ndc.z,
  )
    .unproject(controls.camera)
    .sub(ndc.unproject(controls.camera))

  const position = controls.getPosition(new Vector3())
  const target = controls.getTarget(new Vector3())
  controls.enabled = false
  const reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  void controls
    .setLookAt(
      position.x - shifted.x,
      position.y - shifted.y,
      position.z - shifted.z,
      target.x - shifted.x,
      target.y - shifted.y,
      target.z - shifted.z,
      !reducedMotion,
    )
    .finally(() => {
      const latest = useBoundStore.getState()
      controls.enabled =
        !latest.isCameraDisabled &&
        !latest.isTakingPicture &&
        !latest.isDraggingPiece
    })
}

export function useSelectedPieceMove(
  cameraControlsRef: RefObject<CameraControls>,
  obstructionRef?: RefObject<HTMLElement | null>,
) {
  const selectedPieceIDs = useBoundStore((state) => state.selectedPieceIDs)
  const selectedObjectiveMarkerUID = useBoundStore(
    (state) => state.selectedObjectiveMarkerUID,
  )
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const hexMap = useBoundStore((state) => state.hexMap)
  const markers = useBoundStore(
    (state) => state.hexMap.objectiveMarkers ?? EMPTY_OBJECTIVE_MARKERS,
  )
  const isOverlayPiecesFollowLand = useBoundStore(
    (state) => state.isOverlayPiecesFollowLand,
  )
  const hold = useRef<Hold | null>(null)

  const disabledDirections = useMemo(() => {
    const marker = markers.find(
      (item) => item.uid === selectedObjectiveMarkerUID,
    )
    if (marker) {
      const markerState: MarkerPlacementState = {
        boardHexes,
        boardPieces,
        hexMap,
        isOverlayPiecesFollowLand,
      }
      return Object.keys(HEX_DIRECTIONS)
        .map(Number)
        .filter((direction) => {
          const moved = {
            ...marker,
            anchor: {
              ...marker.anchor,
              ...hexUtilsAdd(marker.anchor, HEX_DIRECTIONS[direction]),
            },
          }
          return getMarkerMoveStatus(markerState, moved).status === 'blocked'
        })
    }
    const selectedState: SelectionState = {
      boardPieces,
      boardHexes,
      selectedPieceIDs,
    }
    const pieces = getMovePieces(selectedState)
    return Object.keys(HEX_DIRECTIONS)
      .map(Number)
      .filter(
        (direction) => !canShiftPieces(direction, pieces, boardHexes, hexMap),
      )
  }, [
    boardHexes,
    boardPieces,
    hexMap,
    isOverlayPiecesFollowLand,
    markers,
    selectedObjectiveMarkerUID,
    selectedPieceIDs,
  ])

  const move = useCallback(
    (direction: number) => {
      const state = useBoundStore.getState()
      const marker = state.hexMap.objectiveMarkers?.find(
        (item) => item.uid === state.selectedObjectiveMarkerUID,
      )
      state.setPiecePreviews(null)
      state.setObjectiveMarkerDragPreview(null)

      const temporal = useBoundStore.temporal.getState()
      const historyBefore = temporal.pastStates
      const lastHistoryBefore = historyBefore[historyBefore.length - 1]
      if (marker) {
        const moved = {
          ...marker,
          anchor: {
            ...marker.anchor,
            ...hexUtilsAdd(marker.anchor, HEX_DIRECTIONS[direction]),
          },
        }
        if (getMarkerMoveStatus(state, moved).status === 'blocked') return
        state.moveObjectiveMarker(marker.uid, moved.anchor)
      } else {
        const pieces = getMovePieces(state)
        if (!canShiftPieces(direction, pieces, state.boardHexes, state.hexMap))
          return
        state.movePieces({
          moves: pieces.map((piece) => ({
            uid: piece.uid,
            newPieceCoords: hexUtilsAdd(
              piece.pieceCoords,
              HEX_DIRECTIONS[direction],
            ),
          })),
        })
      }

      const historyAfter = useBoundStore.temporal.getState().pastStates
      const historySnapshot = historyAfter[historyAfter.length - 1]
      const createdHistoryEntry =
        historySnapshot !== undefined &&
        (historyAfter.length > historyBefore.length ||
          historySnapshot !== lastHistoryBefore)
      if (createdHistoryEntry && hold.current) {
        if (hold.current.historySnapshot) {
          discardTemporalHistoryEntry(historySnapshot)
        } else {
          hold.current.historySnapshot = historySnapshot
        }
      }

      // The next step, for a mouse or key still on the button. Not for a finger.
      const latest = useBoundStore.getState()
      if (hold.current?.isTouch) {
        // nothing to show
      } else if (marker) {
        const latestMarker = latest.hexMap.objectiveMarkers?.find(
          (item) => item.uid === marker.uid,
        )
        if (!latestMarker) return
        const next = {
          ...latestMarker,
          anchor: {
            ...latestMarker.anchor,
            ...hexUtilsAdd(latestMarker.anchor, HEX_DIRECTIONS[direction]),
          },
        }
        const previewStatus = getMarkerMoveStatus(latest, next)
        if (previewStatus.status !== 'blocked') {
          latest.setObjectiveMarkerDragPreview({
            marker: next,
            status: previewStatus.status,
          })
        }
      } else {
        const nextPieces = getMovePieces(latest)
        if (
          canShiftPieces(
            direction,
            nextPieces,
            latest.boardHexes,
            latest.hexMap,
          )
        ) {
          latest.setPiecePreviews(
            nextPieces.map((piece) => ({
              ...piece,
              pieceCoords: hexUtilsAdd(
                piece.pieceCoords,
                HEX_DIRECTIONS[direction],
              ),
            })),
          )
        }
      }

      requestAnimationFrame(() =>
        keepMoveTargetVisible(cameraControlsRef, obstructionRef),
      )
    },
    [cameraControlsRef, obstructionRef],
  )

  const preview = useCallback((direction: number) => {
    const state = useBoundStore.getState()
    const marker = state.hexMap.objectiveMarkers?.find(
      (item) => item.uid === state.selectedObjectiveMarkerUID,
    )
    if (marker) {
      const moved = {
        ...marker,
        anchor: {
          ...marker.anchor,
          ...hexUtilsAdd(marker.anchor, HEX_DIRECTIONS[direction]),
        },
      }
      const status = getMarkerMoveStatus(state, moved)
      if (status.status !== 'blocked') {
        state.setObjectiveMarkerDragPreview({
          marker: moved,
          status: status.status,
        })
      }
      return
    }
    const pieces = getMovePieces(state)
    if (!canShiftPieces(direction, pieces, state.boardHexes, state.hexMap)) {
      state.setPiecePreviews(null)
      return
    }
    state.setPiecePreviews(
      pieces.map((piece) => ({
        ...piece,
        pieceCoords: hexUtilsAdd(piece.pieceCoords, HEX_DIRECTIONS[direction]),
      })),
    )
  }, [])

  const clearPreview = useCallback(() => {
    const state = useBoundStore.getState()
    state.setPiecePreviews(null)
    state.setObjectiveMarkerDragPreview(null)
  }, [])

  const endHold = useCallback(() => {
    if (!hold.current) return
    if (hold.current.timer) clearTimeout(hold.current.timer)
    hold.current = null
  }, [])

  const startHold = useCallback(
    (direction: number, isTouch: boolean) => {
      endHold()
      hold.current = {
        direction,
        isTouch,
        historySnapshot: undefined,
        timer: undefined,
      }
      move(direction)
      const repeat = () => {
        const active = hold.current
        if (!active) return
        move(active.direction)
        active.timer = setTimeout(repeat, 220)
      }
      hold.current.timer = setTimeout(repeat, 460)
    },
    [endHold, move],
  )

  const ensureVisible = useCallback(
    () => keepMoveTargetVisible(cameraControlsRef, obstructionRef),
    [cameraControlsRef, obstructionRef],
  )

  return {
    disabledDirections,
    move,
    preview,
    clearPreview,
    startHold,
    endHold,
    ensureVisible,
  }
}

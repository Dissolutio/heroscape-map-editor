import type { ThreeEvent } from '@react-three/fiber'
import React from 'react'
import useBoundStore from '../store/store'
import {
  finishPerformanceTiming,
  startPerformanceTiming,
} from '../performance/performanceTiming'
import { isGlyphBoardPiece } from '../data/startZoneVisibility'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import {
  getLaurAddonAim,
  getLaurAddonOpenRotations,
} from '../data/laurAddonPlacement'
import { piecesSoFar } from '../data/pieces'
import { isPortAddonPieceID } from '../data/portPieces'
import type { BoardHex } from '../types'
import { isDragPassThrough, isDragging } from '../world/drag/dragController'
import {
  rememberPointerWorldPoint,
  shouldTrackHoveredWorldPoint,
} from '../world/hoverWorldPoint'
import { reportObjectiveMarkerDragTarget } from '../world/drag/objectiveMarkerDragController'
import { setSelectionMenuHoveredPieceID } from '../selection/selectionMenuPointer'
import {
  cancelPieceHoverClear,
  schedulePieceHoverClear,
} from './pieceHoverTimer'

export default function usePieceHoverState({
  trackIsHovered = true,
}: {
  trackIsHovered?: boolean
} = {}) {
  const toggleHoveredPieceID = useBoundStore((s) => s.toggleHoveredPieceID)
  const toggleHoveredHex = useBoundStore((s) => s.toggleHoveredHex)
  const toggleHoveredWorldPoint = useBoundStore(
    (s) => s.toggleHoveredWorldPoint,
  )
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const hoverTimeout = React.useRef<number | null>(null)
  const pointerMoveFrame = React.useRef<number | null>(null)
  const pendingWorldPoint = React.useRef<{ x: number; z: number } | null>(null)
  const [isHovered, setIsHovered] = React.useState(false)

  const updateLaurAddonAim = (
    pointerHex: BoardHex,
    point: { x: number; z: number },
  ) => {
    const state = useBoundStore.getState()
    const pieceID = getPieceIDForPenMode(state.penMode, state.pieceSize)
    if (!piecesSoFar[pieceID] || !isPortAddonPieceID(pieceID) || isDragging()) {
      state.setLaurAddonAim(null)
      return
    }
    const candidates = getLaurAddonOpenRotations(
      pieceID,
      pointerHex,
      pointerHex.altitude,
      state.boardPieces,
    )
    const previous =
      state.laurAddonAim?.pieceID === pieceID &&
      state.laurAddonAim.hexID === pointerHex.id
        ? state.laurAddonAim
        : null
    state.setLaurAddonAim(
      getLaurAddonAim(
        previous,
        pieceID,
        pointerHex,
        point,
        candidates,
        previous?.rotation ?? state.penModeRotation,
      ),
    )
  }

  const cancelHoverWork = () => {
    if (hoverTimeout.current !== null) {
      window.clearTimeout(hoverTimeout.current)
      hoverTimeout.current = null
    }
    if (pointerMoveFrame.current !== null) {
      window.cancelAnimationFrame(pointerMoveFrame.current)
      pointerMoveFrame.current = null
    }
    pendingWorldPoint.current = null
  }
  const scheduleWorldPoint = (point: { x: number; z: number }) => {
    rememberPointerWorldPoint(point)
    if (!shouldTrackHoveredWorldPoint(useBoundStore.getState().penMode)) {
      pendingWorldPoint.current = null
      return
    }
    if (pointerMoveFrame.current !== null) {
      pendingWorldPoint.current = point
      return
    }
    pendingWorldPoint.current = point
    pointerMoveFrame.current = window.requestAnimationFrame(() => {
      pointerMoveFrame.current = null
      const currentPoint = pendingWorldPoint.current
      pendingWorldPoint.current = null
      if (
        currentPoint &&
        shouldTrackHoveredWorldPoint(useBoundStore.getState().penMode)
      ) {
        toggleHoveredWorldPoint(currentPoint)
      }
    })
  }

  React.useEffect(
    () => () => {
      if (hoverTimeout.current !== null) {
        window.clearTimeout(hoverTimeout.current)
      }
      if (pointerMoveFrame.current !== null) {
        window.cancelAnimationFrame(pointerMoveFrame.current)
      }
    },
    [],
  )

  React.useEffect(() => {
    if (!isTakingPicture) return
    setIsHovered(false)
    if (hoverTimeout.current !== null) {
      window.clearTimeout(hoverTimeout.current)
      hoverTimeout.current = null
    }
    if (pointerMoveFrame.current !== null) {
      window.cancelAnimationFrame(pointerMoveFrame.current)
      pointerMoveFrame.current = null
    }
    pendingWorldPoint.current = null
  }, [isTakingPicture])

  const onPointerEnter = (e: ThreeEvent<PointerEvent>, boardHex: BoardHex) => {
    const startedAt = startPerformanceTiming()
    try {
      // the pointer sees through a piece being dragged (no stopPropagation)
      if (isDragPassThrough(boardHex.boardPieceUID)) return
      cancelPieceHoverClear()
      const state = useBoundStore.getState()
      if (state.isTakingPicture) return
      if (
        !state.isShowGlyphs &&
        isGlyphBoardPiece(
          state.boardPieces.find(
            (piece) => piece.uid === boardHex.boardPieceUID,
          ),
        )
      ) {
        setSelectionMenuHoveredPieceID('')
        return
      }
      setSelectionMenuHoveredPieceID(boardHex.boardPieceUID ?? '')
      if (!isDragging()) e.stopPropagation()
      const point = { x: e.point.x, z: e.point.z }
      if (trackIsHovered) setIsHovered(true)
      if (hoverTimeout.current !== null) {
        window.clearTimeout(hoverTimeout.current)
      }
      hoverTimeout.current = window.setTimeout(() => {
        hoverTimeout.current = null
        toggleHoveredPieceID(boardHex.boardPieceUID ?? '')
        toggleHoveredHex(boardHex)
        updateLaurAddonAim(boardHex, point)
        if (shouldTrackHoveredWorldPoint(useBoundStore.getState().penMode)) {
          scheduleWorldPoint(point)
        }
      }, 50) // Adjust the delay (in milliseconds) as needed
    } finally {
      finishPerformanceTiming('app.pointerHandler', startedAt)
    }
  }
  const onPointerMove = (e: ThreeEvent<PointerEvent>, boardHex?: BoardHex) => {
    const startedAt = startPerformanceTiming()
    try {
      if (useBoundStore.getState().isTakingPicture) return
      if (boardHex) reportObjectiveMarkerDragTarget(boardHex, e)
      if (boardHex) {
        updateLaurAddonAim(boardHex, { x: e.point.x, z: e.point.z })
      }
      scheduleWorldPoint({ x: e.point.x, z: e.point.z })
    } finally {
      finishPerformanceTiming('app.pointerHandler', startedAt)
    }
  }
  const onPointerEnterPID = (e: ThreeEvent<PointerEvent>, pid: string) => {
    const startedAt = startPerformanceTiming()
    try {
      if (isDragPassThrough(pid)) return
      cancelPieceHoverClear()
      const state = useBoundStore.getState()
      if (state.isTakingPicture) return
      if (
        !state.isShowGlyphs &&
        isGlyphBoardPiece(state.boardPieces.find((piece) => piece.uid === pid))
      ) {
        setSelectionMenuHoveredPieceID('')
        return
      }
      setSelectionMenuHoveredPieceID(pid)
      if (!isDragging()) e.stopPropagation()
      if (trackIsHovered) setIsHovered(true)
      if (hoverTimeout.current !== null) {
        window.clearTimeout(hoverTimeout.current)
      }
      hoverTimeout.current = window.setTimeout(() => {
        hoverTimeout.current = null
        toggleHoveredPieceID(pid)
      }, 50) // Adjust the delay (in milliseconds) as needed
    } finally {
      finishPerformanceTiming('app.pointerHandler', startedAt)
    }
  }
  const onPointerOut = (e: ThreeEvent<PointerEvent>) => {
    const startedAt = startPerformanceTiming()
    try {
      e.stopPropagation()
      if (trackIsHovered) setIsHovered(false)
      toggleHoveredHex(undefined)
      useBoundStore.getState().setLaurAddonAim(null)
      schedulePieceHoverClear()
      cancelHoverWork()
    } finally {
      finishPerformanceTiming('app.pointerHandler', startedAt)
    }
  }
  return {
    isHovered: isTakingPicture ? false : isHovered,
    onPointerEnter,
    onPointerEnterPID,
    onPointerOut,
    onPointerMove,
  }
}

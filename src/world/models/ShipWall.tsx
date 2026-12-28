import type { ThreeEvent } from '@react-three/fiber'
import { noop } from 'lodash'
import React, { useEffect, useState } from 'react'
import { piecesSoFar } from '../../data/pieces'
import { getShipDeckPointerHex } from '../../data/shipDeck'
import {
  canDragLandOverShipDeck,
  reportShipDeckDragTarget,
} from '../drag/dragController'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import type { BoardHex, BoardPiece, CubeCoordinate } from '../../types'
import { HexTerrain } from '../../types'
import { isSolidTerrainHex } from '../../utils/board-utils'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import { hexUtilsAdd } from '../../utils/hex-utils'
import { hexUtilsGetShipBuildableCoords } from '../../utils/hex-utils'
import { genBoardHexID } from '../../utils/map-utils'
import { hexTerrainColor } from '../maphex/hexColors'
import { basicModelMaterial } from './materials'
import { getActiveDeckSection, shipDeckColor } from './shipDeckColor'
import { useDisposableGLTF } from './useDisposableGLTF'

type ShipWallProps = {
  pid?: string
  bp?: BoardPiece
  onPointerUp?: (e: ThreeEvent<PointerEvent>, hex: BoardHex) => void
}

export function ShipWall({ pid, bp, onPointerUp }: ShipWallProps) {
  const [hoveredBuildableSection, setHoveredBuildableSection] = useState<
    'forward' | 'aft' | null
  >(null)
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/ship-wall_v2.glb') as any
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const hoveredPieceID = useBoundStore((s) => s.hoveredPieceID)
  const penMode = useBoundStore((s) => s.penMode)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const toggleHoveredHex = useBoundStore((s) => s.toggleHoveredHex)
  const toggleHoveredPieceID = useBoundStore((s) => s.toggleHoveredPieceID)
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)

  const pieceKey = pieceSize === 0 ? penMode : `${penMode}${pieceSize}`
  const selectedPiece = piecesSoFar[pieceKey]
  const isSolidLandPenMode =
    selectedPiece && isSolidTerrainHex(selectedPiece.terrain)
  const isSolidLandPointerActive = () =>
    Boolean(isSolidLandPenMode) || canDragLandOverShipDeck(pid)

  // the deck sections' hexes, at the deck altitude (see getShipDeckPointerHex)
  const getForwardBuildableHex = (): BoardHex =>
    bp ? getShipDeckPointerHex(bp, 'forward', boardHexes) : ({} as BoardHex)
  const getAftBuildableHex = (): BoardHex =>
    bp ? getShipDeckPointerHex(bp, 'aft', boardHexes) : ({} as BoardHex)

  const onPointerEnterForwardBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (!isSolidLandPointerActive()) return
    setHoveredBuildableSection('forward')
    toggleHoveredPieceID(pid ?? '')
    toggleHoveredHex(getForwardBuildableHex())
    e.stopPropagation()
  }

  const onPointerEnterAftBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (!isSolidLandPointerActive()) return
    setHoveredBuildableSection('aft')
    toggleHoveredPieceID(pid ?? '')
    toggleHoveredHex(getAftBuildableHex())
    e.stopPropagation()
  }

  const onPointerOutBuildable = (e: ThreeEvent<PointerEvent>) => {
    setHoveredBuildableSection(null)
    toggleHoveredPieceID('')
    toggleHoveredHex(undefined)
    e.stopPropagation()
  }

  const onPointerEnterNonBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (!pid) return
    if (isSolidLandPenMode) {
      e.stopPropagation()
      toggleHoveredPieceID(pid)
      return
    }
    onPointerEnterPID(e, pid)
  }

  const onPointerOutNonBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (isSolidLandPenMode) {
      e.stopPropagation()
      toggleHoveredPieceID('')
      return
    }
    onPointerOut(e)
  }

  const onPointerUpBody = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (event.button !== 0) return
    if (pid) {
      toggleSelectedPieceID(
        pid,
        event.shiftKey || event.ctrlKey || event.metaKey,
        { x: event.point.x, z: event.point.z },
      )
    }
  }

  const onPointerUpForwardBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (isSolidLandPenMode && onPointerUp) {
      onPointerUp(e, getForwardBuildableHex())
      e.stopPropagation()
      return
    }
    // any other pen: a click on the deck is a click on the ship
    onPointerUpBody(e)
  }

  const onPointerUpAftBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (isSolidLandPenMode && onPointerUp) {
      onPointerUp(e, getAftBuildableHex())
      e.stopPropagation()
      return
    }
    // any other pen: a click on the deck is a click on the ship
    onPointerUpBody(e)
  }

  const onPointerMoveForwardBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (!pid) return
    const targetSection = reportShipDeckDragTarget(
      'forward',
      getForwardBuildableHex(),
      getAftBuildableHex(),
      pid,
      { x: e.point.x, z: e.point.z },
      { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY },
    )
    if (
      targetSection &&
      canDragLandOverShipDeck(pid) &&
      (hoveredBuildableSection !== targetSection || hoveredPieceID !== pid)
    ) {
      setHoveredBuildableSection(targetSection)
      toggleHoveredPieceID(pid)
    }
    if (targetSection) e.stopPropagation()
  }

  const onPointerMoveAftBuildable = (e: ThreeEvent<PointerEvent>) => {
    if (!pid) return
    const targetSection = reportShipDeckDragTarget(
      'aft',
      getAftBuildableHex(),
      getForwardBuildableHex(),
      pid,
      { x: e.point.x, z: e.point.z },
      { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY },
    )
    if (
      targetSection &&
      canDragLandOverShipDeck(pid) &&
      (hoveredBuildableSection !== targetSection || hoveredPieceID !== pid)
    ) {
      setHoveredBuildableSection(targetSection)
      toggleHoveredPieceID(pid)
    }
    if (targetSection) e.stopPropagation()
  }

  // Never trust the local section alone: see getActiveDeckSection
  const activeDeckSection = getActiveDeckSection({
    section: hoveredBuildableSection,
    pid,
    hoveredPieceID,
    isSolidLandPenMode: isSolidLandPointerActive(),
  })
  useEffect(() => {
    if (hoveredBuildableSection !== null && activeDeckSection === null) {
      setHoveredBuildableSection(null)
    }
  }, [hoveredBuildableSection, activeDeckSection])

  const isHighlighted = false
  const color = hexTerrainColor.shipWood
  // Hovering either deck section lights both (one colour for the two decks)
  const buildableColor = shipDeckColor(
    isHighlighted,
    activeDeckSection !== null,
  )

  return (
    <>
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.ShipWall.geometry}
        onPointerUp={(e) => (pid ? onPointerUpBody(e) : noop())}
        onPointerEnter={(e) => (pid ? onPointerEnterNonBuildable(e) : noop())}
        onPointerOut={(e) => (pid ? onPointerOutNonBuildable(e) : noop())}
        material={
          pid
            ? basicModelMaterial(color, isLightsAndShadowsRender)
            : basicModelMaterial(
                color,
                isLightsAndShadowsRender,
                PIECE_PREVIEW_OPACITY,
              )
        }
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.ShipWallForwardBuildable.geometry}
        userData={{ shipDeckUID: pid ?? null, shipDeckSection: 'forward' }}
        onPointerUp={(e) => (pid ? onPointerUpForwardBuildable(e) : noop())}
        onPointerMove={onPointerMoveForwardBuildable}
        onPointerEnter={(e) =>
          pid && isSolidLandPointerActive()
            ? onPointerEnterForwardBuildable(e)
            : pid
              ? onPointerEnterNonBuildable(e)
              : noop()
        }
        onPointerOut={(e) =>
          pid && isSolidLandPointerActive()
            ? onPointerOutBuildable(e)
            : pid
              ? onPointerOutNonBuildable(e)
              : noop()
        }
        material={
          pid
            ? basicModelMaterial(buildableColor, isLightsAndShadowsRender)
            : basicModelMaterial(
                buildableColor,
                isLightsAndShadowsRender,
                PIECE_PREVIEW_OPACITY,
              )
        }
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.ShipWallAftBuildable.geometry}
        userData={{ shipDeckUID: pid ?? null, shipDeckSection: 'aft' }}
        onPointerUp={(e) => (pid ? onPointerUpAftBuildable(e) : noop())}
        onPointerMove={onPointerMoveAftBuildable}
        onPointerEnter={(e) =>
          pid && isSolidLandPointerActive()
            ? onPointerEnterAftBuildable(e)
            : pid
              ? onPointerEnterNonBuildable(e)
              : noop()
        }
        onPointerOut={(e) =>
          pid && isSolidLandPointerActive()
            ? onPointerOutBuildable(e)
            : pid
              ? onPointerOutNonBuildable(e)
              : noop()
        }
        material={
          pid
            ? basicModelMaterial(buildableColor, isLightsAndShadowsRender)
            : basicModelMaterial(
                buildableColor,
                isLightsAndShadowsRender,
                PIECE_PREVIEW_OPACITY,
              )
        }
      />
    </>
  )
}

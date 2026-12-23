import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode } from 'react'
import { type Group } from 'three'
import { type DragPreviewMember, getDragGhostOffset } from '../../data/dragMove'
import { getMostImportantPlacementPreviewProblem } from '../../data/placementPreview'
import { piecesSoFar } from '../../data/pieces'
import { isPortAddonPieceID } from '../../data/portPieces'
import { isRotationPivotEnabled } from '../../data/rotationPivot'
import useBoundStore from '../../store/store'
import type { BoardPiece } from '../../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../../utils/board-utils'
import { getBoardHex3DCoords } from '../../utils/map-utils'
import { getDragPointerLift, getDragPointerWorldPoint } from './dragController'
import { HexRingMarker } from '../HexRingMarker'
import { PreviewArrow } from '../OperationPiecePreviews'
import { PieceGhost3D } from '../PieceGhost3D'
import { PlacementFootprint } from '../PlacementFootprint'
import { PlacementPreviewReason } from '../PlacementPreviewReason'
import { PieceRotationPresentation } from '../PieceRotationPresentation'

/**
 * What a drag shows: each member's footprint where it would land, coloured
 * by its status (ok, conflict, blocked), and, unless blocked, a see-through
 * piece there: land tiles as the pen hover draws them, other pieces through
 * their model. Neither ghost takes pointer events, so the pointer keeps
 * finding the hex under it.
 */
export function DragPreview3D() {
  const dragPreview = useBoundStore((s) => s.dragPreview)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const isTouchFirst = useBoundStore((s) => s.isTouchFirst)
  const outlineGroup = useRef<Group>(null)
  const bumpStartedAt = useRef(0)
  const bumpActive = useRef(false)
  const edgeBumpKey = dragPreview?.edgeBumpKey ?? 0

  useEffect(() => {
    if (
      !edgeBumpKey ||
      (typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return
    }
    bumpStartedAt.current = performance.now()
    bumpActive.current = true
  }, [edgeBumpKey])

  useFrame(({ invalidate }) => {
    if (!bumpActive.current || !outlineGroup.current) return
    const progress = Math.min(
      1,
      (performance.now() - bumpStartedAt.current) / 180,
    )
    outlineGroup.current.position.x =
      Math.sin(progress * Math.PI * 4) * 0.06 * (1 - progress)
    if (progress === 1) {
      outlineGroup.current.position.x = 0
      bumpActive.current = false
    } else {
      invalidate()
    }
  })

  if (!dragPreview) return null
  // The same views that show the rotation pivot; a drag turns around the
  // hex it holds, so its start hex takes the marker's place.
  const startMarker = isRotationPivotEnabled({ cameraMode, isTouchFirst }) && (
    <HexRingMarker
      hex={{
        ...dragPreview.startHex,
        altitude: dragPreview.startHex.altitude + 1,
      }}
    />
  )
  if (!dragPreview.status || !dragPreview.pointerHex) return startMarker || null
  const { pointerHex, startHex, grabbedHex } = dragPreview
  const members: DragPreviewMember[] = dragPreview.members ?? [
    {
      uid: dragPreview.uid,
      pointerHex: dragPreview.pointerHex,
      status: dragPreview.status,
      reason: dragPreview.reason,
      footprintHexes: dragPreview.footprintHexes,
      previewBp: dragPreview.previewBp,
      unsupported: false,
    },
  ]
  const diagnostic = getMostImportantPlacementPreviewProblem(
    members,
    cameraMode === 'birdsEye' ? 'exact' : 'smart',
  )
  const diagnosticAnchor = diagnostic
    ? getBoardHex3DCoords(diagnostic.diagnostic.pointerHex)
    : undefined

  const hasArrow = members.some((member) => {
    const id = boardPieces.find((bp) => bp.uid === member.uid)?.inventoryID
    const piece = piecesSoFar[id ?? '']
    return (
      !!piece &&
      member.status !== 'blocked' &&
      !!member.previewBp &&
      !isSolidTerrainHex(piece.terrain) &&
      !isFluidTerrainHex(piece.terrain) &&
      !isPortAddonPieceID(piece.id)
    )
  })
  const rotationPivotMember =
    members.find((member) => member.uid === dragPreview.uid) ??
    members.find((member) => member.previewBp)
  const rotationPivotPiece = rotationPivotMember?.previewBp
  const hasRotatingGhosts = members.some((member) => member.previewBp)

  return (
    <>
      {startMarker}
      {hasArrow && grabbedHex && (
        <PreviewArrow start={startHex} end={grabbedHex} />
      )}
      {diagnostic?.problem && diagnosticAnchor && (
        <PlacementPreviewReason
          anchor={diagnosticAnchor}
          fallbackHex={diagnostic.diagnostic.pointerHex}
          footprintHexes={diagnostic.diagnostic.footprintHexes}
          problem={diagnostic.problem}
        />
      )}
      <group ref={outlineGroup}>
        {members.map((member) => {
          return (
            <group key={member.uid} userData={{ voidMatDragPreview: true }}>
              <PlacementFootprint
                status={member.status}
                unsupported={member.unsupported}
                footprintHexes={
                  member.edgeIndex === undefined
                    ? member.footprintHexes
                    : [member.pointerHex]
                }
                hoveredHex={member.pointerHex}
                edgeRotation={member.edgeIndex}
              />
            </group>
          )
        })}
      </group>
      {hasRotatingGhosts && pointerHex && rotationPivotPiece && (
        <PointerFollower pointerHex={pointerHex}>
          <PieceRotationPresentation
            targetRotation={rotationPivotPiece.rotation}
            pivot={rotationPivotPiece.pieceCoords}
          >
            {members.map((member) => {
              const originalBp = boardPieces.find((bp) => bp.uid === member.uid)
              if (
                member.status === 'blocked' ||
                !originalBp ||
                !member.previewBp
              ) {
                return null
              }
              return (
                <PieceGhost3D
                  key={member.uid}
                  bp={member.previewBp}
                  kind="drag"
                  unsupported={member.unsupported && member.status === 'ok'}
                  underHexes={member.previewUnderHexes}
                  isShipDeckUnder={member.previewIsShipDeckUnder}
                />
              )
            })}
          </PieceRotationPresentation>
        </PointerFollower>
      )}
    </>
  )
}

function PointerFollower({
  pointerHex,
  children,
}: {
  pointerHex: DragPreviewMember['pointerHex']
  children: ReactNode
}) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const pointer = getDragPointerWorldPoint()
    if (!pointer || !ref.current) return
    const { x, z } = getDragGhostOffset(pointer, pointerHex)
    ref.current.position.set(x, getDragPointerLift(), z)
  })
  return (
    <group ref={ref} userData={{ dragGhost: true }}>
      {children}
    </group>
  )
}

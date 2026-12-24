import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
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
import {
  NEW_UID,
  getDragSourcePreview,
  getDragPointerLift,
  getDragPointerWorldPoint,
} from './dragController'
import { HexRingMarker } from '../HexRingMarker'
import { PreviewArrow } from '../OperationPiecePreviews'
import { FlatTileDragGhost } from '../FlatTileDragGhost'
import { PieceGhost3D } from '../PieceGhost3D'
import { PlacementFootprint } from '../PlacementFootprint'
import { PlacementPreviewReason } from '../PlacementPreviewReason'
import { PieceRotationPresentation } from '../PieceRotationPresentation'
import { isTouchDragPanResisting } from './touchDragPan'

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
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const birdsEyeLook = useBoundStore((s) => s.birdsEyeLook)
  const isTouchFirst = useBoundStore((s) => s.isTouchFirst)
  const isFlatBirdsEye =
    cameraMode === 'birdsEye' && birdsEyeLook === 'flatTiles'
  const edgeBumpKey = dragPreview?.edgeBumpKey ?? 0

  if (!dragPreview) return null
  const sourcePreview = isFlatBirdsEye ? getDragSourcePreview() : null
  // The same views that show the rotation pivot; a drag turns around the
  // hex it holds, so its start hex takes the marker's place.
  const startMarker = dragPreview.uid !== NEW_UID &&
    isRotationPivotEnabled({ cameraMode, isTouchFirst }) && (
      <HexRingMarker
        hex={{
          ...dragPreview.startHex,
          altitude: dragPreview.startHex.altitude + 1,
        }}
      />
    )
  if (!dragPreview.status || !dragPreview.pointerHex) {
    if (!isFlatBirdsEye || !sourcePreview) return startMarker || null
    return (
      <>
        {startMarker}
        <PointerFollower pointerHex={null} anchorHex={sourcePreview.grabbedHex}>
          {sourcePreview.members.map((bp) => (
            <FlatTileDragGhost key={bp.uid} bp={bp} boardHexes={boardHexes} />
          ))}
        </PointerFollower>
      </>
    )
  }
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
    const id =
      member.previewBp?.inventoryID ??
      boardPieces.find((bp) => bp.uid === member.uid)?.inventoryID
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
  const rotationPivotPiece =
    rotationPivotMember?.previewBp ??
    sourcePreview?.members.find((bp) => bp.uid === dragPreview.uid) ??
    sourcePreview?.members[0]
  const hasRotatingGhosts = members.some((member) => member.previewBp)
  const sourceMembers = new Map(
    sourcePreview?.members.map((bp) => [bp.uid, bp]) ?? [],
  )

  return (
    <>
      {startMarker}
      {dragPreview.uid !== NEW_UID && hasArrow && grabbedHex && (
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
      {edgeBumpKey > 0 ? (
        <BoundaryJiggle key={edgeBumpKey}>
          {members.map((member) => (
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
          ))}
        </BoundaryJiggle>
      ) : (
        <group>
          {members.map((member) => (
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
          ))}
        </group>
      )}
      {pointerHex && rotationPivotPiece && (
        <PointerFollower pointerHex={pointerHex}>
          {isFlatBirdsEye
            ? members.map((member) => {
                const source = sourceMembers.get(member.uid)
                const bp =
                  member.previewBp ??
                  (source
                    ? {
                        ...source,
                        pieceCoords: {
                          q:
                            source.pieceCoords.q +
                            pointerHex.q -
                            sourcePreview!.grabbedHex.q,
                          r:
                            source.pieceCoords.r +
                            pointerHex.r -
                            sourcePreview!.grabbedHex.r,
                          s:
                            source.pieceCoords.s +
                            pointerHex.s -
                            sourcePreview!.grabbedHex.s,
                        },
                        altitude: pointerHex.altitude,
                      }
                    : null)
                return bp ? (
                  <FlatTileDragGhost
                    key={member.uid}
                    bp={bp}
                    boardHexes={boardHexes}
                    underHexes={member.previewUnderHexes}
                    isShipDeckUnder={member.previewIsShipDeckUnder}
                  />
                ) : null
              })
            : hasRotatingGhosts && (
                <PieceRotationPresentation
                  targetRotation={rotationPivotPiece.rotation}
                  pivot={rotationPivotPiece.pieceCoords}
                >
                  {members.map((member) => {
                    if (member.status === 'blocked' || !member.previewBp) {
                      return null
                    }
                    return (
                      <PieceGhost3D
                        key={member.uid}
                        bp={member.previewBp}
                        kind="drag"
                        unsupported={
                          member.unsupported && member.status === 'ok'
                        }
                        underHexes={member.previewUnderHexes}
                        isShipDeckUnder={member.previewIsShipDeckUnder}
                      />
                    )
                  })}
                </PieceRotationPresentation>
              )}
        </PointerFollower>
      )}
    </>
  )
}

function BoundaryJiggle({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null)
  const startedAt = useRef(performance.now())
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useFrame(({ invalidate }) => {
    if (reduceMotion || !group.current) return
    const progress = Math.min(1, (performance.now() - startedAt.current) / 180)
    group.current.position.x = Math.sin(progress * Math.PI * 4) * 0.06
    if (progress === 1) {
      group.current.position.x = 0
    } else {
      invalidate()
    }
  })

  return <group ref={group}>{children}</group>
}

function PointerFollower({
  pointerHex,
  anchorHex,
  children,
}: {
  pointerHex: DragPreviewMember['pointerHex'] | null
  anchorHex?: DragPreviewMember['pointerHex']
  children: ReactNode
}) {
  const ref = useRef<Group>(null)
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  useFrame(() => {
    const pointer = getDragPointerWorldPoint()
    if (!pointer || !ref.current) return
    const offset = pointerHex
      ? getDragGhostOffset(pointer, pointerHex)
      : anchorHex
        ? {
            x: pointer.x - getBoardHex3DCoords(anchorHex).x,
            z: pointer.z - getBoardHex3DCoords(anchorHex).z,
          }
        : { x: 0, z: 0 }
    const { x, z } = offset
    const jitter =
      !reduceMotion && isTouchDragPanResisting()
        ? Math.sin(performance.now() / 42) * 0.035
        : 0
    ref.current.position.set(x + jitter, getDragPointerLift(), z - jitter)
  })
  return (
    <group ref={ref} userData={{ dragGhost: true }}>
      {children}
    </group>
  )
}

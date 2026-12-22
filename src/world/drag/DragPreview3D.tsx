import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import type { DragPreviewMember } from '../../data/dragMove'
import { getMostImportantPlacementPreviewProblem } from '../../data/placementPreview'
import { piecesSoFar } from '../../data/pieces'
import { isPortAddonPieceID } from '../../data/portPieces'
import useBoundStore from '../../store/store'
import type { BoardPiece } from '../../types'
import { HexTerrain } from '../../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../../utils/board-utils'
import { genBoardHexID, getBoardHex3DCoords } from '../../utils/map-utils'
import { getDragPointerLift, getDragPointerWorldPoint } from './dragController'
import { LandPieceGhost } from '../LandPieceGhost'
import { getLandPieceGhostSupport } from '../landPieceGhostSupport'
import { LaurAddonPreview } from '../LaurAddonPreview'
import { OperationPiecePreviewItem } from '../OperationPiecePreviews'
import { PlacementFootprint } from '../PlacementFootprint'
import { PlacementPreviewReason } from '../PlacementPreviewReason'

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
  if (!dragPreview?.status || !dragPreview.pointerHex) return null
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

  return (
    <>
      {diagnostic?.problem && diagnosticAnchor && (
        <PlacementPreviewReason
          anchor={diagnosticAnchor}
          fallbackHex={diagnostic.diagnostic.pointerHex}
          footprintHexes={diagnostic.diagnostic.footprintHexes}
          problem={diagnostic.problem}
        />
      )}
      {members.map((member) => {
        const originalBp = boardPieces.find((bp) => bp.uid === member.uid)
        const piece = piecesSoFar[originalBp?.inventoryID ?? '']
        const isLand =
          isSolidTerrainHex(piece?.terrain) || isFluidTerrainHex(piece?.terrain)
        const showGhost =
          member.status !== 'blocked' && !!originalBp && !!member.previewBp
        const landGhost = () => {
          if (!member.previewBp || !piece) return null
          const { pieceCoords, altitude, rotation } = member.previewBp
          const support =
            boardHexes[genBoardHexID({ ...pieceCoords, altitude })]
          const ghostSupport = getLandPieceGhostSupport({
            boardHexes,
            boardPieces,
            piece,
            pieceCoords,
            altitude,
            rotation,
          })
          return (
            <PointerFollower pointerHex={member.pointerHex}>
              <LandPieceGhost
                piece={piece}
                supportHex={{
                  ...pieceCoords,
                  altitude,
                  terrain: support?.terrain ?? HexTerrain.empty,
                }}
                underHexes={member.previewUnderHexes ?? ghostSupport.underHexes}
                isShipDeckUnder={
                  member.previewIsShipDeckUnder ?? ghostSupport.isShipDeckUnder
                }
                rotation={rotation}
                isRaycastable={false}
              />
            </PointerFollower>
          )
        }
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
            {showGhost && isLand && landGhost()}
            {showGhost &&
              piece &&
              isPortAddonPieceID(piece.id) &&
              member.previewBp && (
                <PointerFollower pointerHex={member.pointerHex}>
                  <LaurAddonPreview
                    piece={piece}
                    coords={member.previewBp.pieceCoords}
                    altitude={member.previewBp.altitude}
                    rotation={member.previewBp.rotation}
                    unsupported={member.unsupported && member.status === 'ok'}
                    isRaycastable={false}
                  />
                </PointerFollower>
              )}
            {showGhost &&
              !isLand &&
              !(piece && isPortAddonPieceID(piece.id)) &&
              originalBp &&
              member.previewBp && (
                <PointerFollower pointerHex={member.pointerHex}>
                  <OperationPiecePreviewItem
                    originalBp={originalBp}
                    previewBp={member.previewBp}
                    isRaycastable={false}
                  />
                </PointerFollower>
              )}
          </group>
        )
      })}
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
    const center = getBoardHex3DCoords(pointerHex)
    ref.current.position.set(
      pointer.x - center.x,
      getDragPointerLift(),
      pointer.z - center.z,
    )
  })
  return <group ref={ref}>{children}</group>
}

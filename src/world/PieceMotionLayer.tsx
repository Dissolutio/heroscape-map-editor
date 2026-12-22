import { useFrame } from '@react-three/fiber'
import {
  type MutableRefObject,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { Matrix4, type Group } from 'three'
import {
  type PieceMotion,
  createPieceMotions,
  getPieceMotionPose,
  getPieceMotionProgress,
} from '../data/pieceMotion'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import type { BoardHex, BoardPiece } from '../types'
import { HexTerrain } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEXGRID_HEX_HEIGHT } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import { LandPieceGhost } from './LandPieceGhost'
import {
  getLandPieceGhostAltitudeIncrement,
  getLandPieceGhostSupport,
} from './landPieceGhostSupport'
import { OperationPiecePreviewItem } from './OperationPiecePreviews'

type ActiveMotion = PieceMotion & {
  underHexes: (BoardHex | undefined)[]
  isShipDeckUnder: boolean
  fromAltitudeIncrement: number
  toAltitudeIncrement: number
}

const activeMotions = new Map<string, ActiveMotion>()
const emptyMotions: ActiveMotion[] = []
let motionSnapshot: ActiveMotion[] = emptyMotions
const motionListeners = new Set<() => void>()

function publishMotions() {
  motionSnapshot = [...activeMotions.values()]
  for (const listener of motionListeners) listener()
}

function subscribeToMotions(listener: () => void) {
  motionListeners.add(listener)
  return () => motionListeners.delete(listener)
}

function getMotionSnapshot() {
  return motionSnapshot
}

export function usePieceMotionUIDs() {
  const motions = useSyncExternalStore(
    subscribeToMotions,
    getMotionSnapshot,
    getMotionSnapshot,
  )
  return useMemo(() => new Set(motions.map(({ uid }) => uid)), [motions])
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function getSupportData(
  piece: BoardPiece,
  boardPieces: BoardPiece[],
  boardHexes: ReturnType<typeof useBoundStore.getState>['boardHexes'],
) {
  const definition = piecesSoFar[piece.inventoryID]
  if (
    !definition ||
    (!isSolidTerrainHex(definition.terrain) &&
      !isFluidTerrainHex(definition.terrain))
  ) {
    return { underHexes: [], isShipDeckUnder: false }
  }
  return getLandPieceGhostSupport({
    boardHexes,
    boardPieces,
    piece: definition,
    pieceCoords: piece.pieceCoords,
    altitude: piece.altitude,
    rotation: piece.rotation,
  })
}

function getMotionMatrix(motion: ActiveMotion, time: number) {
  const pose = getPieceMotionPose(motion, time)
  const progress = getPieceMotionProgress(motion, time)
  const start = getBoardHex3DCoords({
    ...motion.from.pieceCoords,
    altitude: motion.from.altitude + 1,
  })
  const current = getBoardHex3DCoords({
    ...pose.pieceCoords,
    altitude: pose.altitude + 1,
  })
  const altitudeCorrection =
    (motion.toAltitudeIncrement - motion.fromAltitudeIncrement) *
    HEXGRID_HEX_HEIGHT *
    progress
  const rotation = -(((pose.rotation - motion.from.rotation) * Math.PI) / 3)
  return new Matrix4()
    .makeTranslation(current.x, current.y + altitudeCorrection, current.z)
    .multiply(new Matrix4().makeRotationY(rotation))
    .multiply(new Matrix4().makeTranslation(-start.x, -start.y, -start.z))
}

export function PieceMotionLayer() {
  const refs = useRef(new Map<string, Group>())
  const motions = useSyncExternalStore(
    subscribeToMotions,
    getMotionSnapshot,
    getMotionSnapshot,
  )

  useEffect(
    () =>
      useBoundStore.subscribe((state, previous) => {
        if (state.boardPieces === previous.boardPieces) return
        if (prefersReducedMotion()) {
          if (activeMotions.size) {
            activeMotions.clear()
            publishMotions()
          }
          return
        }

        const now = performance.now()
        const nextMotions = createPieceMotions(
          previous.boardPieces,
          state.boardPieces,
          now,
        )
        const nextUIDs = new Set(state.boardPieces.map(({ uid }) => uid))
        let changed = false
        for (const uid of activeMotions.keys()) {
          if (!nextUIDs.has(uid)) {
            activeMotions.delete(uid)
            changed = true
          }
        }
        for (const motion of nextMotions) {
          const previousMotion = activeMotions.get(motion.uid)
          const from = previousMotion
            ? getPieceMotionPose(previousMotion, now)
            : motion.from
          const support = previousMotion
            ? {
                underHexes: previousMotion.underHexes,
                isShipDeckUnder: previousMotion.isShipDeckUnder,
              }
            : getSupportData(from, previous.boardPieces, previous.boardHexes)
          const definition = piecesSoFar[motion.from.inventoryID]
          const destinationSupport = getSupportData(
            motion.to,
            state.boardPieces,
            state.boardHexes,
          )
          const fromAltitudeIncrement = previousMotion
            ? previousMotion.fromAltitudeIncrement
            : definition
              ? getLandPieceGhostAltitudeIncrement({
                  pieceTerrain: definition.terrain,
                  placementAltitude: from.altitude,
                  underHexes: support.underHexes,
                  isShipDeckUnder: support.isShipDeckUnder,
                })
              : 0
          const toAltitudeIncrement = definition
            ? getLandPieceGhostAltitudeIncrement({
                pieceTerrain: definition.terrain,
                placementAltitude: motion.to.altitude,
                underHexes: destinationSupport.underHexes,
                isShipDeckUnder: destinationSupport.isShipDeckUnder,
              })
            : 0
          activeMotions.set(motion.uid, {
            ...motion,
            from,
            ...support,
            fromAltitudeIncrement,
            toAltitudeIncrement,
          })
          changed = true
        }
        if (changed) publishMotions()
      }),
    [],
  )

  return motions.length ? (
    <PieceMotionFrame motions={motions} refs={refs} />
  ) : null
}

function PieceMotionFrame({
  motions,
  refs,
}: {
  motions: ActiveMotion[]
  refs: MutableRefObject<Map<string, Group>>
}) {
  useFrame(({ invalidate }) => {
    if (!motionSnapshot.length) return
    const now = performance.now()
    let completed = false
    for (const motion of motionSnapshot) {
      const group = refs.current.get(motion.uid)
      if (group) {
        group.matrix.copy(getMotionMatrix(motion, now))
        group.matrixWorldNeedsUpdate = true
      }
      if (getPieceMotionProgress(motion, now) >= 1) {
        activeMotions.delete(motion.uid)
        refs.current.delete(motion.uid)
        completed = true
      }
    }
    if (completed) publishMotions()
    if (motionSnapshot.length) invalidate()
  })

  return (
    <>
      {motions.map((motion) => (
        <group
          key={motion.uid}
          ref={(group) => {
            if (group) refs.current.set(motion.uid, group)
            else refs.current.delete(motion.uid)
          }}
          matrixAutoUpdate={false}
          userData={{ pieceMotionUID: motion.uid }}
        >
          <MotionPieceVisual motion={motion} />
        </group>
      ))}
    </>
  )
}

function MotionPieceVisual({ motion }: { motion: ActiveMotion }) {
  const piece = piecesSoFar[motion.from.inventoryID]
  if (!piece) return null
  const isLand =
    isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)

  return isLand ? (
    <LandPieceGhost
      piece={piece}
      supportHex={{
        ...motion.from.pieceCoords,
        altitude: motion.from.altitude,
        terrain: HexTerrain.empty,
      }}
      underHexes={motion.underHexes}
      isShipDeckUnder={motion.isShipDeckUnder}
      rotation={motion.from.rotation}
      isRaycastable={false}
    />
  ) : (
    <OperationPiecePreviewItem
      originalBp={motion.from}
      previewBp={motion.from}
      isRaycastable={false}
      showArrow={false}
      opacity={1}
    />
  )
}

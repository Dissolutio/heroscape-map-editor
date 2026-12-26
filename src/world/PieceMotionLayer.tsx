import {
  commitPendingTurn,
  isCommittingTurn,
  onTurnCancelled,
} from '../controls/pendingTurn'
import {
  subscribeToRotationPresentation,
  subscribeToRotationSettled,
} from '../controls/rotationPresentation'
import { useFrame, useThree } from '@react-three/fiber'
import { InspectionObjectiveMarker } from './models/ObjectiveMarkers3D'
import { getSurfaceAltitudeByPieceUID } from '../utils/map-utils'
import {
  Suspense,
  type MutableRefObject,
  useEffect,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { Matrix4, type Group, type Mesh, type Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import {
  type PieceMotion,
  createPieceMotions,
  getPieceMotionPose,
  getPieceMotionProgress,
  getRetargetedRotationTarget,
} from '../data/pieceMotion'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import { HexTerrain } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEXGRID_HEX_HEIGHT } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  getLandPieceGhostAltitudeIncrement,
  getLandPieceGhostSupport,
} from './landPieceGhostSupport'
import { MapBoardPiece3D } from './MapBoardPiece3D'
import { getInstanceBoardHexes } from './instanceBoardHexes'
import SolidCaps from './maphex/instance/SolidCaps'
import FluidCaps from './maphex/instance/FluidCap'
import { MapHex3D } from './maphex/MapHex3D'
import LandHexInstanced from './models/LandHexInstanced'
import LandSubterrainInstanced, {
  getLandSubterrainInstanceData,
} from './models/LandSubterrainInstanced'
import { getLandHexInstanceIDs } from './models/landHexInstances'
import type { GenericTerrainColorSettings } from './maphex/genericTerrainColors'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import { BirdsEyeAppearance } from './birdsEyeAppearance'
import { lazyWithRetry } from '../utils/lazyWithRetry'
import {
  notifyShadowUpdateRequested,
  shouldRefreshShadowAfterMotion,
} from './shadowInvalidation'
import { publishPieceMotionTransforms } from './pieceMotionTransforms'

import { useConflictInspection } from './conflictInspection'
import {
  ConflictInspectionContext,
  InspectionPieceVisual,
} from './ConflictInspectionVisual'

const ignoreRaycast = () => undefined
const FlatBirdsEyeGeometry = lazyWithRetry(() =>
  import('./FlatBirdsEyeGeometry').then((module) => ({
    default: module.FlatBirdsEyeGeometry,
  })),
)

type ActiveMotion = PieceMotion & {
  /** Keep source geometry stable while a quick turn is retargeted. */
  visualFrom: BoardPiece
  sourceBoardHexes: BoardHexes
  underHexes: (BoardHex | undefined)[]
  isShipDeckUnder: boolean
  fromAltitudeIncrement: number
  toAltitudeIncrement: number
  useExistingVisuals?: boolean
  /** The clock starts on the first frame that can draw the moving piece. */
  pendingTurn?: boolean
  holding?: boolean
  hasStarted?: boolean
}

const activeMotions = new Map<string, ActiveMotion>()
const emptyMotions: ActiveMotion[] = []
let motionSnapshot: ActiveMotion[] = emptyMotions
let hiddenMotionUIDs = new Set<string>()
const motionListeners = new Set<() => void>()

function publishMotions() {
  motionSnapshot = [...activeMotions.values()]
  const hidden = new Set(
    motionSnapshot
      .filter((motion) => !motion.useExistingVisuals && !motion.holding)
      .map((motion) => motion.uid),
  )
  if (
    hidden.size !== hiddenMotionUIDs.size ||
    [...hidden].some((uid) => !hiddenMotionUIDs.has(uid))
  )
    hiddenMotionUIDs = hidden
  for (const listener of motionListeners) listener()
}

function subscribeToMotions(listener: () => void) {
  motionListeners.add(listener)
  return () => motionListeners.delete(listener)
}

function getMotionSnapshot() {
  return motionSnapshot
}

function samePose(first: BoardPiece, second: BoardPiece) {
  return (
    first.altitude === second.altitude &&
    first.rotation === second.rotation &&
    first.pieceCoords.q === second.pieceCoords.q &&
    first.pieceCoords.r === second.pieceCoords.r &&
    first.pieceCoords.s === second.pieceCoords.s
  )
}

export function usePieceMotionUIDs() {
  return useSyncExternalStore(
    subscribeToMotions,
    () => hiddenMotionUIDs,
    () => hiddenMotionUIDs,
  )
}

const motionSurfaces = new WeakMap<BoardHexes, ReadonlyMap<string, number>>()

export function getOutlineMotion(uid: string) {
  const motion = activeMotions.get(uid)
  if (!motion) return undefined
  return {
    piece: motion.visualFrom,
    get surfaces() {
      let surfaces = motionSurfaces.get(motion.sourceBoardHexes)
      if (!surfaces) {
        surfaces = getSurfaceAltitudeByPieceUID(motion.sourceBoardHexes)
        motionSurfaces.set(motion.sourceBoardHexes, surfaces)
      }
      return surfaces
    },
  }
}

type MotionFrameListener = (
  getMatrix: (uid: string) => Matrix4 | undefined,
) => void
const motionFrameListeners = new Set<MotionFrameListener>()

/**
 * Calls back once per motion frame, the final pose included, with the matrices
 * the pieces are drawn with. Anything that follows a moving piece uses this,
 * not a clock of its own, or it drifts from the piece on slow frames.
 */
export function subscribeToMotionFrames(listener: MotionFrameListener) {
  motionFrameListeners.add(listener)
  return () => {
    motionFrameListeners.delete(listener)
  }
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
  const visualFrom = motion.visualFrom
  const start = getBoardHex3DCoords({
    ...visualFrom.pieceCoords,
    altitude: visualFrom.altitude + 1,
  })
  const current = getBoardHex3DCoords({
    ...pose.pieceCoords,
    altitude: pose.altitude + 1,
  })
  const altitudeCorrection =
    (motion.toAltitudeIncrement - motion.fromAltitudeIncrement) *
    HEXGRID_HEX_HEIGHT *
    progress
  const rotation = -(((pose.rotation - visualFrom.rotation) * Math.PI) / 3)
  if (motion.rotationPivot) {
    const { x, z } = motion.rotationPivot
    return new Matrix4()
      .makeTranslation(x, current.y + altitudeCorrection, z)
      .multiply(new Matrix4().makeRotationY(rotation))
      .multiply(new Matrix4().makeTranslation(-x, -start.y, -z))
  }
  return new Matrix4()
    .makeTranslation(current.x, current.y + altitudeCorrection, current.z)
    .multiply(new Matrix4().makeRotationY(rotation))
    .multiply(new Matrix4().makeTranslation(-start.x, -start.y, -start.z))
}

function getMotionCorrectionMatrix(motion: ActiveMotion, time: number) {
  const current = getMotionMatrix(motion, time)
  if (motion.pendingTurn) return current
  const target = getMotionMatrix(motion, motion.startedAt + motion.duration)
  return current.multiply(target.invert())
}

function hasSameTransform(first: Matrix4, second: Matrix4) {
  return first.elements.every(
    (value, index) => Math.abs(value - second.elements[index]) < 1e-4,
  )
}

type PieceMotionLayerProps = {
  isBirdsEye: boolean
  isFlatBirdsEye: boolean
  isPerHexLand: boolean
  viewingLevel: number
  genericColors: GenericTerrainColorSettings
  visibilityByUID?: ReadonlyMap<string, BirdsEyeVisibility>
  isShowStartZones: boolean
  isShowGlyphs: boolean
  onPointerUpPaintPiece: (
    event: ThreeEvent<PointerEvent>,
    hex: BoardHex,
  ) => void
}

export function PieceMotionLayer(props: PieceMotionLayerProps) {
  const refs = useRef(new Map<string, Group>())
  const inspection = useConflictInspection()
  const previousMotionCount = useRef(0)
  const motions = useSyncExternalStore(
    subscribeToMotions,
    getMotionSnapshot,
    getMotionSnapshot,
  )
  const isFlatBirdsEyeRef = useRef(props.isFlatBirdsEye)
  isFlatBirdsEyeRef.current = props.isFlatBirdsEye

  useEffect(() => {
    if (
      shouldRefreshShadowAfterMotion(
        previousMotionCount.current,
        motions.length,
      )
    ) {
      notifyShadowUpdateRequested('motion-settled')
    }
    previousMotionCount.current = motions.length
  }, [motions.length])

  useEffect(() => {
    const animate = (
      state: ReturnType<typeof useBoundStore.getState>,
      previous: ReturnType<typeof useBoundStore.getState>,
      pendingTurn = false,
    ) => {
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
      // A full cycle still needs a return animation even though the target
      // equals the committed source and createPieceMotions omits that pose.
      if (pendingTurn) {
        for (const active of activeMotions.values()) {
          const target = state.boardPieces.find(
            (piece) => piece.uid === active.uid,
          )
          if (
            active.pendingTurn &&
            target &&
            !nextMotions.some((motion) => motion.uid === active.uid)
          ) {
            nextMotions.push({ ...active, to: target, startedAt: now })
          }
        }
      }
      const selectedUIDs = new Set(state.selectedPieceIDs)
      const useExistingVisuals =
        !isFlatBirdsEyeRef.current &&
        (pendingTurn ||
          (nextMotions.length > 64 &&
            nextMotions.every(({ uid }) => selectedUIDs.has(uid))))
      const nextPiecesByUID = new Map(
        state.boardPieces.map((piece) => [piece.uid, piece]),
      )
      const nextUIDs = new Set(nextMotions.map(({ uid }) => uid))
      let changed = false
      for (const uid of activeMotions.keys()) {
        const active = activeMotions.get(uid)
        const current = nextPiecesByUID.get(uid)
        if (
          !current ||
          (active && !nextUIDs.has(uid) && !samePose(active.to, current))
        ) {
          activeMotions.delete(uid)
          refs.current.delete(uid)
          changed = true
        }
      }
      for (const motion of nextMotions) {
        const previousMotion = activeMotions.get(motion.uid)
        const from = previousMotion
          ? getPieceMotionPose(
              previousMotion,
              previousMotion.hasStarted || previousMotion.useExistingVisuals
                ? now
                : previousMotion.startedAt,
            )
          : motion.from
        const rotationTarget = previousMotion
          ? getRetargetedRotationTarget(previousMotion, motion)
          : motion.rotationTarget
        const support = previousMotion
          ? {
              underHexes: previousMotion.underHexes,
              isShipDeckUnder: previousMotion.isShipDeckUnder,
            }
          : pendingTurn && useExistingVisuals
            ? { underHexes: [], isShipDeckUnder: false }
            : getSupportData(from, previous.boardPieces, previous.boardHexes)
        const definition = piecesSoFar[motion.from.inventoryID]
        const destinationSupport =
          pendingTurn && useExistingVisuals
            ? support
            : getSupportData(motion.to, state.boardPieces, state.boardHexes)
        const fromAltitudeIncrement =
          pendingTurn && useExistingVisuals
            ? 0
            : previousMotion
              ? previousMotion.fromAltitudeIncrement
              : definition
                ? getLandPieceGhostAltitudeIncrement({
                    pieceTerrain: definition.terrain,
                    placementAltitude: from.altitude,
                    underHexes: support.underHexes,
                    isShipDeckUnder: support.isShipDeckUnder,
                  })
                : 0
        const toAltitudeIncrement =
          pendingTurn && useExistingVisuals
            ? 0
            : definition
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
          visualFrom: previousMotion?.visualFrom ?? motion.from,
          sourceBoardHexes:
            previousMotion?.sourceBoardHexes ?? previous.boardHexes,
          rotationTarget,
          rotationPivot: previousMotion?.rotationPivot ?? motion.rotationPivot,
          ...support,
          fromAltitudeIncrement,
          toAltitudeIncrement,
          useExistingVisuals,
          pendingTurn,
        })
        changed = true
      }
      if (changed) publishMotions()
    }
    const unsubscribe = useBoundStore.subscribe((state, previous) => {
      if (!isCommittingTurn()) animate(state, previous)
    })
    const unpresent = subscribeToRotationPresentation(
      ({ source, target, boardHexes }) => {
        const state = useBoundStore.getState()
        animate(
          { ...state, boardPieces: target },
          { ...state, boardPieces: source, boardHexes },
          true,
        )
      },
    )
    const unsettle = subscribeToRotationSettled((success) => {
      if (!success) {
        const state = useBoundStore.getState()
        const target = state.boardPieces.map(
          (piece) => activeMotions.get(piece.uid)?.to ?? piece,
        )
        animate(state, { ...state, boardPieces: target })
        return
      }
      for (const motion of activeMotions.values()) {
        if (!motion.pendingTurn) continue
        motion.pendingTurn = false
        motion.holding = true
        motion.startedAt = performance.now() - motion.duration
        motion.hasStarted = true
      }
      publishMotions()
    })
    const uncancel = onTurnCancelled(() => {
      activeMotions.clear()
      publishMotions()
    })
    return () => {
      unsubscribe()
      unpresent()
      unsettle()
      uncancel()
    }
  }, [])

  // Holding motions no longer hide the normal pieces. Their final source copies
  // survive the React commit that restores those pieces, then leave together.
  useLayoutEffect(() => {
    const held = motions.filter((motion) => motion.holding)
    if (!held.length) return
    const frame = requestAnimationFrame(() => {
      for (const motion of held) {
        if (activeMotions.get(motion.uid) === motion)
          activeMotions.delete(motion.uid)
      }
      publishMotions()
    })
    return () => cancelAnimationFrame(frame)
  }, [motions])

  return (
    <>
      {motions.length > 0 && (
        <PieceMotionFrame
          motions={motions.filter(
            ({ uid }) =>
              !inspection?.pieces.some(({ piece }) => piece.uid === uid),
          )}
          refs={refs}
          props={props}
        />
      )}
      {inspection && (
        <>
          <ConflictInspectionContext
            items={inspection.pieces}
            closing={inspection.closing}
          />
          {inspection.pieces.map((item) => (
            <InspectionPieceVisual
              key={item.piece.uid}
              item={item}
              flat={props.isFlatBirdsEye}
              closing={inspection.closing}
            >
              <Suspense fallback={null}>
                {item.marker ? (
                  <InspectionObjectiveMarker marker={item.marker} />
                ) : (
                  <MotionPieceVisual
                    motion={{
                      uid: item.piece.uid,
                      visualFrom: item.piece,
                      sourceBoardHexes: item.boardHexes,
                    }}
                    props={{ ...props, viewingLevel: Infinity }}
                  />
                )}
              </Suspense>
            </InspectionPieceVisual>
          ))}
        </>
      )}
    </>
  )
}

function PieceMotionFrame({
  motions,
  refs,
  props,
}: {
  motions: ActiveMotion[]
  refs: MutableRefObject<Map<string, Group>>
  props: PieceMotionLayerProps
}) {
  const scene = useThree((state) => state.scene)
  const existingNodes = useRef(new Map<string, Object3D[]>())
  const existingBaseMatrices = useRef(
    new Map<Object3D, { matrix: Matrix4; matrixAutoUpdate: boolean }>(),
  )
  const existingSignature = useRef('')
  const existingSourceBoard = useRef(useBoundStore.getState().boardHexes)
  const existingUsesSharedTransform = useRef(false)
  const motionTransforms = useRef(new Map<string, Matrix4>())

  const restoreExistingNodes = useCallback(() => {
    for (const nodes of existingNodes.current.values()) {
      for (const node of nodes) {
        const base = existingBaseMatrices.current.get(node)
        if (base) {
          const boardChanged =
            existingSourceBoard.current !== useBoundStore.getState().boardHexes
          node.matrix.copy(base.matrix)
          node.matrixAutoUpdate = base.matrixAutoUpdate
          if (boardChanged) {
            node.updateMatrix()
          } else if (base.matrixAutoUpdate) {
            base.matrix.decompose(node.position, node.quaternion, node.scale)
          }
          node.matrixWorldNeedsUpdate = true
        }
        delete node.userData.pieceMotionUID
      }
    }
    existingNodes.current.clear()
    existingBaseMatrices.current.clear()
    motionTransforms.current.clear()
    existingUsesSharedTransform.current = false
    publishPieceMotionTransforms(motionTransforms.current)
  }, [])

  useFrame(({ invalidate }) => {
    if (!motionSnapshot.length) return
    notifyShadowUpdateRequested('motion')
    const now = performance.now()
    let completed = false
    const existingMotions = motionSnapshot.filter(
      ({ useExistingVisuals }) => useExistingVisuals,
    )
    const signature = existingMotions
      .map(({ uid, startedAt }) => `${uid}:${startedAt}`)
      .join('|')
    if (signature !== existingSignature.current) {
      restoreExistingNodes()
      existingSourceBoard.current = useBoundStore.getState().boardHexes
      const byUID = new Set(existingMotions.map(({ uid }) => uid))
      for (const uid of byUID) existingNodes.current.set(uid, [])
      scene.traverse((node) => {
        const uid =
          node.userData.pieceMotionInstanceUID ?? node.userData.boardPieceUID
        if (typeof uid !== 'string' || !byUID.has(uid)) return
        const nodes = existingNodes.current.get(uid)
        if (!nodes) return
        node.updateMatrix()
        nodes.push(node)
        existingBaseMatrices.current.set(node, {
          matrix: node.matrix.clone(),
          matrixAutoUpdate: node.matrixAutoUpdate,
        })
        node.userData.pieceMotionUID = uid
      })
      for (const motion of existingMotions) {
        if (!motion.holding)
          motion.startedAt = now - (motion.pendingTurn ? 8 : 0)
      }
      existingSignature.current = existingMotions
        .map(({ uid, startedAt }) => `${uid}:${startedAt}`)
        .join('|')
      const first = existingMotions[0]
      if (first) {
        const firstStart = getMotionCorrectionMatrix(first, first.startedAt)
        const halfTime = first.startedAt + first.duration / 2
        const firstHalf = getMotionCorrectionMatrix(first, halfTime)
        existingUsesSharedTransform.current = existingMotions.every(
          (motion) =>
            hasSameTransform(
              firstStart,
              getMotionCorrectionMatrix(motion, motion.startedAt),
            ) &&
            hasSameTransform(
              firstHalf,
              getMotionCorrectionMatrix(motion, halfTime),
            ),
        )
      }
    }

    const transforms = new Map<string, Matrix4>()
    const firstExistingMotion = existingMotions[0]
    if (existingUsesSharedTransform.current && firstExistingMotion) {
      const transform = getMotionCorrectionMatrix(firstExistingMotion, now)
      for (const motion of existingMotions) {
        transforms.set(motion.uid, transform)
      }
    } else {
      for (const motion of existingMotions) {
        transforms.set(motion.uid, getMotionCorrectionMatrix(motion, now))
      }
    }
    motionTransforms.current = transforms
    publishPieceMotionTransforms(transforms)

    for (const motion of motionSnapshot) {
      if (motion.useExistingVisuals || motion.hasStarted) continue
      // Building the moving copy can outlast the whole turn.
      motion.startedAt = now - (motion.pendingTurn ? 8 : 0)
      motion.hasStarted = true
    }
    if (motionFrameListeners.size) {
      const frameMotions = new Map(
        motionSnapshot.map((motion) => [motion.uid, motion]),
      )
      for (const listener of motionFrameListeners) {
        listener((uid) => {
          const motion = frameMotions.get(uid)
          return motion && getMotionMatrix(motion, now)
        })
      }
    }

    for (const motion of motionSnapshot) {
      if (motion.useExistingVisuals) continue
      const group = refs.current.get(motion.uid)
      if (group) {
        group.matrix.copy(getMotionMatrix(motion, now))
        group.matrixWorldNeedsUpdate = true
      }
      if (
        !motion.pendingTurn &&
        !motion.holding &&
        getPieceMotionProgress(motion, now) >= 1
      ) {
        activeMotions.delete(motion.uid)
        refs.current.delete(motion.uid)
        completed = true
      }
    }
    for (const motion of existingMotions) {
      const progress = getPieceMotionProgress(motion, now)
      const transform = transforms.get(motion.uid)
      for (const node of existingNodes.current.get(motion.uid) ?? []) {
        const base = existingBaseMatrices.current.get(node)
        if (!base || !transform) continue
        node.matrix.multiplyMatrices(transform, base.matrix)
        if (node.userData.pieceMotionInstanceUID === motion.uid) {
          node.matrix.decompose(node.position, node.quaternion, node.scale)
          node.matrixAutoUpdate = true
        } else {
          node.matrixAutoUpdate = false
        }
        node.matrixWorldNeedsUpdate = true
      }
      if (!motion.pendingTurn && !motion.holding && progress >= 1) {
        activeMotions.delete(motion.uid)
        completed = true
      }
    }
    if (
      existingMotions.length &&
      existingMotions.every(
        (motion) =>
          !motion.pendingTurn &&
          !motion.holding &&
          getPieceMotionProgress(motion, now) >= 1,
      )
    ) {
      restoreExistingNodes()
      existingSignature.current = ''
    }
    if (
      motionSnapshot.some((motion) => motion.pendingTurn) &&
      motionSnapshot
        .filter((motion) => motion.pendingTurn)
        .every((motion) => getPieceMotionProgress(motion, now) >= 1)
    ) {
      // Finish after this frame is drawn. Updating React's instance data in
      // the middle of a frame could apply the source transform to target data.
      queueMicrotask(commitPendingTurn)
    }
    if (completed) publishMotions()
    if (motionSnapshot.length) invalidate()
  }, -1)

  useLayoutEffect(() => () => restoreExistingNodes(), [restoreExistingNodes])

  const cloneMotions = motions.filter(
    ({ useExistingVisuals }) => !useExistingVisuals,
  )
  return (
    <>
      {cloneMotions.map((motion) => (
        <group
          key={motion.uid}
          ref={(group) => {
            if (group) refs.current.set(motion.uid, group)
            else refs.current.delete(motion.uid)
          }}
          matrixAutoUpdate={false}
          userData={{ pieceMotionUID: motion.uid }}
        >
          {/* A newly encountered model must not suspend the canvas and remount
              the camera controls while a placed piece is in flight. */}
          <Suspense fallback={null}>
            <MotionPieceVisual motion={motion} props={props} />
          </Suspense>
        </group>
      ))}
    </>
  )
}

function MotionPieceVisual({
  motion,
  props,
}: {
  motion: Pick<ActiveMotion, 'uid' | 'visualFrom' | 'sourceBoardHexes'>
  props: PieceMotionLayerProps
}) {
  const piece = piecesSoFar[motion.visualFrom.inventoryID]
  if (!piece) return null
  const isLand =
    isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)

  const pieceVisibility = props.visibilityByUID?.get(motion.uid)
  const visibility =
    pieceVisibility && pieceVisibility !== 'hidden'
      ? pieceVisibility
      : 'current'
  const visual = isLand ? (
    props.isFlatBirdsEye ? (
      <FlatMotionPiece motion={motion} props={props} visibility={visibility} />
    ) : (
      <LandMotionPiece motion={motion} props={props} />
    )
  ) : props.isFlatBirdsEye ? (
    <FlatMotionPiece motion={motion} props={props} visibility={visibility} />
  ) : (
    <PresentationPiece motion={motion} props={props} />
  )
  return props.isBirdsEye && !props.isFlatBirdsEye ? (
    <BirdsEyeAppearance visibility={visibility}>{visual}</BirdsEyeAppearance>
  ) : (
    visual
  )
}

function LandMotionPiece({
  motion,
  props,
}: {
  motion: Pick<ActiveMotion, 'uid' | 'visualFrom' | 'sourceBoardHexes'>
  props: PieceMotionLayerProps
}) {
  // Keep the normal land renderer path during motion: instanced caps and
  // subterrain/per-hex land retain their selection styling and shadow setup.
  const piece = motion.visualFrom
  const boardHexesArr = Object.values(motion.sourceBoardHexes)
    .filter((hex) => hex.boardPieceUID === piece.uid)
    .sort((a, b) => a.altitude - b.altitude)
  const pieces = [piece]
  const level = props.isBirdsEye ? Number.POSITIVE_INFINITY : props.viewingLevel
  const sourcePieceHexes = Object.fromEntries(
    boardHexesArr.map((hex) => [hex.id, hex]),
  )
  const landHexIDs = props.isPerHexLand
    ? new Set(getLandHexInstanceIDs(motion.sourceBoardHexes, pieces, level))
    : new Set<string>()
  const caps = getInstanceBoardHexes(
    sourcePieceHexes,
    boardHexesArr,
    false,
    level,
    landHexIDs,
  )
  const noop = useMemo(
    () => (_event: ThreeEvent<PointerEvent>, _hex: BoardHex) => undefined,
    [],
  )
  return (
    <>
      <SolidCaps
        boardHexArr={caps.solidHexCaps}
        limit={caps.solidHexCaps.length}
        onPointerUp={noop}
        showAll={props.isBirdsEye}
      />
      <FluidCaps
        boardHexArr={caps.fluidHexCaps}
        limit={caps.fluidHexCaps.length}
        onPointerUp={noop}
        showAll={props.isBirdsEye}
      />
      {props.isPerHexLand ? (
        <LandHexInstanced
          boardHexes={motion.sourceBoardHexes}
          boardPieces={pieces}
          viewingLevel={level}
          genericColors={props.genericColors}
          onPointerUpPaintPiece={noop}
        />
      ) : (
        <LandSubterrainInstanced
          data={getLandSubterrainInstanceData(
            pieces,
            motion.sourceBoardHexes,
            level,
          )}
          limit={1}
        />
      )}
      {boardHexesArr.map((hex) => (
        <MapHex3D
          key={hex.id}
          boardHex={hex}
          forceVisible={props.isBirdsEye}
          onPointerUpPaintPiece={noop}
        />
      ))}
    </>
  )
}

function FlatMotionPiece({
  motion,
  props,
  visibility,
}: {
  motion: Pick<ActiveMotion, 'uid' | 'visualFrom' | 'sourceBoardHexes'>
  props: PieceMotionLayerProps
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
}) {
  // Rebuild only this moving piece through the production flat chunk renderer.
  // That retains its per-piece style colors, borders, decorations, and labels;
  // it is intentionally not rendered through the translucent drag ghost.
  return (
    <Suspense fallback={null}>
      <FlatBirdsEyeGeometry
        boardHexes={motion.sourceBoardHexes}
        pieces={[motion.visualFrom]}
        visibility={visibility}
        hiddenPieceUIDs={new Set()}
        isShowStartZones={props.isShowStartZones}
        isShowGlyphs={props.isShowGlyphs}
        onPointerUpPaintPiece={props.onPointerUpPaintPiece}
      />
      <MapBoardPiece3D
        bp={motion.visualFrom}
        forceVisible
        hitTestOnly
        presentationOnly
        onPointerUpPaintPiece={props.onPointerUpPaintPiece}
      />
    </Suspense>
  )
}

function PresentationPiece({
  motion,
  props,
}: {
  motion: Pick<ActiveMotion, 'uid' | 'visualFrom' | 'sourceBoardHexes'>
  props: PieceMotionLayerProps
}) {
  // Castle bases, walls, and arches are owned MapHex3D visuals. Keep those
  // cells alongside the placed model so rigid motion carries their full
  // renderer output around the same pivot.
  const piece = motion.visualFrom
  const ref = useRef<Group>(null)
  const noop: (event: ThreeEvent<PointerEvent>, hex: BoardHex) => void =
    useMemo(() => () => undefined, [])
  useFrame(() => {
    ref.current?.traverse((child) => {
      const mesh = child as Mesh
      if (mesh.isMesh && mesh.raycast !== ignoreRaycast) {
        mesh.raycast = ignoreRaycast
      }
    })
  })
  return (
    <group ref={ref}>
      <MapBoardPiece3D
        bp={piece}
        forceVisible={props.isBirdsEye}
        presentationOnly
        onPointerUpPaintPiece={noop}
      />
      {Object.values(motion.sourceBoardHexes)
        .filter((hex) => hex.boardPieceUID === piece.uid)
        .map((hex) => (
          <MapHex3D
            key={hex.id}
            boardHex={hex}
            forceVisible={props.isBirdsEye}
            onPointerUpPaintPiece={noop}
          />
        ))}
    </group>
  )
}

import type { BoardPiece } from '../types'
import { getBoardHex3DCoords } from '../utils/map-utils'

/** Presentation-only rotation/move transition duration. */
export const PIECE_MOTION_DURATION_MS = 150

export type PieceMotion = {
  uid: string
  from: BoardPiece
  to: BoardPiece
  startedAt: number
  duration: number
  /** Unwrapped destination angle, preserving the direction of quick turns. */
  rotationTarget?: number
  /** Shared world-space pivot for a rigid selection turn. */
  rotationPivot?: { x: number; z: number }
}

export function getShortestRotationDelta(from: number, to: number) {
  const delta = ((((to - from + 3) % 6) + 6) % 6) - 3
  return delta === -3 && to - from > 0 ? 3 : delta
}

function getDirectedRotationDelta(from: number, to: number) {
  const raw = to - from
  // A one-step canonical change carries the user's direction, including 5→0
  // and 0→5. Larger jumps use the deterministic shortest path.
  return Math.abs(raw) === 1 ? raw : getShortestRotationDelta(from, to)
}

export function getPieceMotionProgress(motion: PieceMotion, time: number) {
  if (motion.duration <= 0) return 1
  const linear = Math.max(
    0,
    Math.min(1, (time - motion.startedAt) / motion.duration),
  )
  return linear * linear * (3 - 2 * linear)
}

export function getPieceMotionPose(motion: PieceMotion, time: number) {
  const progress = getPieceMotionProgress(motion, time)
  const lerp = (from: number, to: number) => from + (to - from) * progress
  const rotationTarget =
    motion.rotationTarget ??
    motion.from.rotation +
      getShortestRotationDelta(motion.from.rotation, motion.to.rotation)

  return {
    ...motion.to,
    altitude: lerp(motion.from.altitude, motion.to.altitude),
    rotation:
      progress >= 1
        ? motion.to.rotation
        : lerp(motion.from.rotation, rotationTarget),
    pieceCoords: {
      q: lerp(motion.from.pieceCoords.q, motion.to.pieceCoords.q),
      r: lerp(motion.from.pieceCoords.r, motion.to.pieceCoords.r),
      s: lerp(motion.from.pieceCoords.s, motion.to.pieceCoords.s),
    },
  }
}

/**
 * The motion a new one should continue from. A finished motion can wait a frame
 * to be cleared, and its unwrapped target would add a full spin.
 */
export function getRunningMotion<T extends PieceMotion>(
  motion: T | undefined,
  time: number,
) {
  return motion && getPieceMotionProgress(motion, time) < 1 ? motion : undefined
}

export function getRetargetedRotationTarget(
  active: PieceMotion,
  next: PieceMotion,
) {
  const canonicalStep = next.to.rotation - active.to.rotation
  const direction =
    Math.abs(canonicalStep) === 1
      ? canonicalStep
      : getDirectedRotationDelta(active.to.rotation, next.to.rotation)
  const activeTarget =
    active.rotationTarget ??
    active.from.rotation +
      getShortestRotationDelta(active.from.rotation, active.to.rotation)
  return activeTarget + direction
}

function hasDifferentPose(first: BoardPiece, second: BoardPiece) {
  return (
    first.altitude !== second.altitude ||
    first.rotation !== second.rotation ||
    first.pieceCoords.q !== second.pieceCoords.q ||
    first.pieceCoords.r !== second.pieceCoords.r ||
    first.pieceCoords.s !== second.pieceCoords.s
  )
}

function getRotationPivot(
  from: BoardPiece,
  to: BoardPiece,
  rotationDelta: number,
) {
  const start = getBoardHex3DCoords({ ...from.pieceCoords, altitude: 0 })
  const end = getBoardHex3DCoords({ ...to.pieceCoords, altitude: 0 })
  const angle = (-rotationDelta * Math.PI) / 3
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)
  const denominator = 2 * (1 - cosine)
  if (denominator < 1e-8) return undefined
  const rotatedX = cosine * start.x + sine * start.z
  const rotatedZ = -sine * start.x + cosine * start.z
  const dx = end.x - rotatedX
  const dz = end.z - rotatedZ
  return {
    x: ((1 - cosine) * dx + sine * dz) / denominator,
    z: (-sine * dx + (1 - cosine) * dz) / denominator,
  }
}

export function createPieceMotions(
  previous: readonly BoardPiece[],
  next: readonly BoardPiece[],
  startedAt: number,
  prefersReducedMotion = false,
): PieceMotion[] {
  if (prefersReducedMotion) return []
  const previousByUID = new Map(previous.map((piece) => [piece.uid, piece]))
  const motions: PieceMotion[] = []

  for (const piece of next) {
    const oldPiece = previousByUID.get(piece.uid)
    if (!oldPiece || !hasDifferentPose(oldPiece, piece)) continue
    const rotationDelta = getDirectedRotationDelta(
      oldPiece.rotation,
      piece.rotation,
    )
    motions.push({
      uid: piece.uid,
      from: oldPiece,
      to: piece,
      startedAt,
      duration: PIECE_MOTION_DURATION_MS,
      rotationTarget: oldPiece.rotation + rotationDelta,
    })
  }
  // If all moved origins describe the same rigid turn, use their shared pivot
  // for an arc instead of interpolating each member along a chord.
  const rotating = motions.filter(
    (motion) =>
      motion.rotationTarget !== undefined &&
      motion.rotationTarget !== motion.from.rotation &&
      (motion.from.pieceCoords.q !== motion.to.pieceCoords.q ||
        motion.from.pieceCoords.r !== motion.to.pieceCoords.r ||
        motion.from.pieceCoords.s !== motion.to.pieceCoords.s),
  )
  if (rotating.length === 1) {
    const motion = rotating[0]
    const rotationDelta =
      motion.rotationTarget === undefined
        ? 0
        : motion.rotationTarget - motion.from.rotation
    motion.rotationPivot = getRotationPivot(
      motion.from,
      motion.to,
      rotationDelta,
    )
  } else if (rotating.length > 1) {
    const first = rotating[0]
    const delta =
      first.rotationTarget === undefined
        ? 0
        : first.rotationTarget - first.from.rotation
    const candidates = rotating
      .filter((motion) => {
        const rotationDelta =
          motion.rotationTarget === undefined
            ? 0
            : motion.rotationTarget - motion.from.rotation
        return rotationDelta === delta
      })
      .map((motion) => getRotationPivot(motion.from, motion.to, delta))
    const firstCandidate = candidates[0]
    if (
      candidates.length === rotating.length &&
      firstCandidate &&
      candidates.every(
        (candidate) =>
          candidate &&
          Math.hypot(
            candidate.x - firstCandidate.x,
            candidate.z - firstCandidate.z,
          ) < 1e-4,
      )
    ) {
      const rotationPivot = firstCandidate
      for (const motion of rotating) motion.rotationPivot = rotationPivot
    }
  }

  return motions
}

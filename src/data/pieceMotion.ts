import type { BoardPiece } from '../types'

export const PIECE_MOTION_DURATION_MS = 125

export type PieceMotion = {
  uid: string
  from: BoardPiece
  to: BoardPiece
  startedAt: number
  duration: number
}

export function getShortestRotationDelta(from: number, to: number) {
  const delta = ((((to - from + 3) % 6) + 6) % 6) - 3
  return delta === -3 && to - from > 0 ? 3 : delta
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
  const rotationDelta = getShortestRotationDelta(
    motion.from.rotation,
    motion.to.rotation,
  )

  return {
    ...motion.to,
    altitude: lerp(motion.from.altitude, motion.to.altitude),
    rotation: motion.from.rotation + rotationDelta * progress,
    pieceCoords: {
      q: lerp(motion.from.pieceCoords.q, motion.to.pieceCoords.q),
      r: lerp(motion.from.pieceCoords.r, motion.to.pieceCoords.r),
      s: lerp(motion.from.pieceCoords.s, motion.to.pieceCoords.s),
    },
  }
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
    motions.push({
      uid: piece.uid,
      from: oldPiece,
      to: piece,
      startedAt,
      duration: PIECE_MOTION_DURATION_MS,
    })
  }

  return motions
}

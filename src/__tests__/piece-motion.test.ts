import { describe, expect, it } from 'vitest'
import {
  PIECE_MOTION_DURATION_MS,
  createPieceMotions,
  getPieceMotionPose,
  getPieceMotionProgress,
  getShortestRotationDelta,
} from '../data/pieceMotion'
import type { BoardPiece } from '../types'

const piece = (overrides: Partial<BoardPiece> = {}): BoardPiece => ({
  uid: 'piece-1',
  inventoryID: 'g1',
  altitude: 0,
  rotation: 0,
  pieceCoords: { q: 0, r: 0, s: 0 },
  ...overrides,
})

describe('piece motion', () => {
  it('eases a changed pose without changing the saved endpoints', () => {
    const from = piece()
    const to = piece({
      altitude: 2,
      rotation: 1,
      pieceCoords: { q: 2, r: -1, s: -1 },
    })
    const motion = createPieceMotions([from], [to], 100)[0]
    if (!motion) throw new Error('Expected a piece motion')

    expect(motion.duration).toBe(PIECE_MOTION_DURATION_MS)
    expect(getPieceMotionProgress(motion, 100)).toBe(0)
    expect(getPieceMotionPose(motion, 100)).toMatchObject(from)
    expect(getPieceMotionProgress(motion, 225)).toBe(1)
    expect(getPieceMotionPose(motion, 225)).toMatchObject(to)
    expect(from.pieceCoords.q).toBe(0)
    expect(to.pieceCoords.q).toBe(2)
  })

  it('takes the shortest rotation path across the wraparound', () => {
    expect(getShortestRotationDelta(5, 0)).toBe(1)
    expect(getShortestRotationDelta(0, 5)).toBe(-1)
    expect(getShortestRotationDelta(0, 3)).toBe(3)

    const motion = createPieceMotions(
      [piece({ rotation: 5 })],
      [piece({ rotation: 0 })],
      0,
    )[0]
    if (!motion) throw new Error('Expected a piece motion')
    expect(getPieceMotionPose(motion, 62.5).rotation).toBe(5.5)
  })

  it('only creates motions for existing pieces whose poses changed', () => {
    const existing = piece()
    const moved = piece({
      pieceCoords: { q: 1, r: -1, s: 0 },
    })
    const added = piece({ uid: 'new-piece' })

    expect(
      createPieceMotions([existing], [existing, moved, added], 0).map(
        ({ uid }) => uid,
      ),
    ).toEqual(['piece-1'])
    expect(createPieceMotions([existing], [moved], 0, true)).toEqual([])
  })
})

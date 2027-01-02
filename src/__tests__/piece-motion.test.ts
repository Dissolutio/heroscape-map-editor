import { describe, expect, it } from 'vitest'
import {
  PIECE_MOTION_DURATION_MS,
  createPieceMotions,
  getPieceMotionPose,
  getPieceMotionProgress,
  getRetargetedRotationTarget,
  getRunningMotion,
  getShortestRotationDelta,
} from '../data/pieceMotion'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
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
    expect(getPieceMotionProgress(motion, 250)).toBe(1)
    expect(getPieceMotionPose(motion, 250)).toMatchObject(to)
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
    expect(getPieceMotionPose(motion, 75).rotation).toBe(5.5)
  })

  it('keeps rapid wheel turns moving forward across wrap and beyond half a turn', () => {
    const from = piece({ rotation: 5 })
    const first = createPieceMotions([from], [piece({ rotation: 0 })], 0)[0]
    const second = createPieceMotions(
      [piece({ rotation: 0 })],
      [piece({ rotation: 1 })],
      20,
    )[0]
    if (!first || !second) throw new Error('Expected motions')

    expect(first.rotationTarget).toBe(6)
    expect(getRetargetedRotationTarget(first, second)).toBe(7)
    expect(getPieceMotionPose(first, 20).rotation).toBeGreaterThan(5)
  })

  it('blends a reversed quick turn back toward the canonical destination', () => {
    const first = createPieceMotions(
      [piece({ rotation: 5 })],
      [piece({ rotation: 0 })],
      0,
    )[0]
    const reverse = createPieceMotions(
      [piece({ rotation: 0 })],
      [piece({ rotation: 5 })],
      20,
    )[0]
    if (!first || !reverse) throw new Error('Expected motions')
    expect(getRetargetedRotationTarget(first, reverse)).toBe(5)
  })

  it('does not carry a finished turn into the next one', () => {
    const [first] = createPieceMotions(
      [piece({ rotation: 5 })],
      [piece({ rotation: 0 })],
      0,
    )
    expect(getRunningMotion(first, PIECE_MOTION_DURATION_MS - 1)).toBe(first)
    // Its pose is back at 0 while its target is 6: continuing adds a full spin
    expect(getRunningMotion(first, PIECE_MOTION_DURATION_MS)).toBeUndefined()
  })

  it('uses one shared pivot for every member of a rigid group turn', () => {
    const pieces = [
      piece({ uid: 'a', pieceCoords: { q: 2, r: -1, s: -1 } }),
      piece({ uid: 'b', pieceCoords: { q: 1, r: 0, s: -1 } }),
    ]
    const moves = rotateGroupAroundPivot(pieces, { q: 0, r: 0, s: 0 }, 1)
    const next = pieces.map((source) => {
      const move = moves.find(({ uid }) => uid === source.uid)
      if (!move) throw new Error('Expected group move')
      return {
        ...source,
        pieceCoords: move.newPieceCoords,
        rotation: move.newRotation ?? source.rotation,
      }
    })
    const motions = createPieceMotions(pieces, next, 0)

    expect(motions).toHaveLength(2)
    expect(motions[0].rotationPivot).toBeDefined()
    expect(motions[0].rotationPivot).toEqual(motions[1].rotationPivot)
    expect(motions[0].rotationPivot?.x).toBeCloseTo(0)
    expect(motions[0].rotationPivot?.z).toBeCloseTo(0)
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

  it.each([1, 2, 64, 65, 500])(
    'creates motions for all %i changed pieces',
    (count) => {
      const previous = Array.from({ length: count }, (_, i) =>
        piece({
          uid: `piece-${i}`,
          pieceCoords: { q: i, r: -i, s: 0 },
        }),
      )
      const next = previous.map((item) => ({ ...item, rotation: 1 }))

      expect(createPieceMotions(previous, next, 0)).toHaveLength(count)
    },
  )
})

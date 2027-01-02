import { expect, it } from 'vitest'
import { getConflictOffsets } from '../data/conflictOffsets'

it('separates overlapping footprints deterministically and lifts a nested piece', () => {
  const focus = { uid: 'rock', x: 0, z: 0, radius: 1.8, bottom: 0, top: 1 }
  const peers = [
    { uid: 'wall', x: 0.5, z: 0, radius: 0.75, bottom: 0, top: 2 },
    { uid: 'grass', x: 0.8, z: 0.2, radius: 1, bottom: 0, top: 1 },
    { uid: 'road', x: 0.3, z: 0.2, radius: 1, bottom: 0, top: 1 },
  ]
  const offsets = getConflictOffsets(focus, peers)
  expect(offsets).toEqual(getConflictOffsets(focus, [...peers].reverse()))
  expect(offsets.get('wall')?.y).toBeGreaterThanOrEqual(1)
  const presented = [focus, ...peers].map((piece) => {
    const offset = offsets.get(piece.uid)
    if (!offset) throw new Error('Missing presentation offset')
    return { ...piece, x: piece.x + offset.x, z: piece.z + offset.z }
  })
  for (const [index, first] of presented.entries()) {
    for (const second of presented.slice(index + 1)) {
      expect(
        Math.hypot(first.x - second.x, first.z - second.z),
      ).toBeGreaterThan(first.radius + second.radius)
    }
  }
})

it('lifts a piece clear of the table', () => {
  const focus = { uid: 'ladder', x: 1, z: 2, radius: 1, bottom: -0.5, top: 1 }
  expect(getConflictOffsets(focus, [], true).get('ladder')?.y).toBeGreaterThan(
    0.5,
  )
})

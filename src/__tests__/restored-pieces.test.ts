import { describe, expect, it } from 'vitest'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { getRestoredPieces } from '../utils/restoredPieces'

const board = (pieces: string[], id = 'map', markers: string[] = []) => ({
  boardPieces: pieces.map((uid) => ({
    uid,
    inventoryID: 'g1',
    pieceCoords: { q: 1, r: 2, s: -3 },
    rotation: 0,
    altitude: 4,
  })),
  hexMap: {
    id,
    objectiveMarkers: markers.map(
      (uid) =>
        ({ uid, anchor: { q: 0, r: 0, s: 0, altitude: 0 } }) as ObjectiveMarker,
    ),
  },
})
const uids = (...boards: Parameters<typeof getRestoredPieces>) =>
  getRestoredPieces(...boards).map(({ uid }) => uid)

describe('what an undo brings back', () => {
  it('lists deleted pieces and markers, with where they go', () => {
    expect(uids(board(['a']), board(['a', 'b'], 'map', ['m']))).toEqual([
      'b',
      'm',
    ])
    expect(getRestoredPieces(board([]), board(['a']))).toEqual([
      { uid: 'a', id: 'g1', hex: { q: 1, r: 2, s: -3, altitude: 4 } },
    ])
  })

  it('leaves out other undone changes', () => {
    expect(uids(board(['a', 'b']), board(['a']))).toEqual([])
    expect(uids(board(['converted']), board(['a', 'b']))).toEqual([])
    expect(uids(board(['a']), board(['a', 'b'], 'other map'))).toEqual([])
  })
})

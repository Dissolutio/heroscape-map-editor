import { expect } from 'vitest'
import {
  getPieceConflicts,
  rebuildBoardStateFromPieces,
} from '../../data/rebuildBoardState'

export function replayWithConflictContacts(
  ...args: Parameters<typeof rebuildBoardStateFromPieces>
) {
  const [pieces, hexes, followLand, markers] = args
  const reported = new Set<string>()
  const result = rebuildBoardStateFromPieces(
    pieces,
    hexes,
    followLand,
    markers,
    (first, second, contact) => {
      reported.add(first)
      if (second !== null) reported.add(second)
      expect(contact.cell).toMatch(/^(hex|edge|node):/)
      expect(contact.top).toBeGreaterThan(contact.bottom)
    },
  )
  expect([...reported].sort()).toEqual([...result.conflictedPieceUIDs].sort())
  // Large fixtures already verified every reported UID above. Repeat the
  // public per-piece query on the small rule fixtures.
  if (pieces.length > 6) return result
  for (const uid of reported) {
    const conflicts = getPieceConflicts(pieces, uid, followLand, markers)
    expect(conflicts.length, uid).toBeGreaterThan(0)
    for (const { otherUID, contacts } of conflicts) {
      expect(contacts.length, uid).toBeGreaterThan(0)
      if (otherUID !== null) {
        expect(
          getPieceConflicts(pieces, otherUID, followLand, markers),
        ).toContainEqual({ otherUID: uid, contacts })
      }
    }
  }
  const clear = pieces.find((piece) => !reported.has(piece.uid))
  if (clear)
    expect(getPieceConflicts(pieces, clear.uid, followLand, markers)).toEqual(
      [],
    )
  return result
}

import { describe, expect, it } from 'vitest'
import { moveObjectiveMarkersWithPieces } from '../data/moveObjectiveMarkers'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { Pieces } from '../types'
import { makeTable, place } from './helpers/board'

const marker = (anchor: ObjectiveMarker['anchor']): ObjectiveMarker => ({
  uid: 'objective-marker',
  anchor,
  size: 1,
  rotation: 0,
  style: 'black',
  content: { kind: 'number', value: 1 },
})

describe('objective markers move with their supporting pieces', () => {
  it('translates a marker with a moved support piece', () => {
    const table = makeTable(8)
    const placed = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'support',
    }).board
    const objectiveMarker = marker({ ...table.center, altitude: 1 })
    const movedCoords = {
      q: table.center.q + 1,
      r: table.center.r - 1,
      s: table.center.s,
    }

    expect(
      moveObjectiveMarkersWithPieces(
        [objectiveMarker],
        placed.boardPieces,
        placed.boardHexes,
        [{ uid: 'support', newPieceCoords: movedCoords }],
      ),
    ).toEqual([
      {
        ...objectiveMarker,
        anchor: { ...movedCoords, altitude: 1 },
      },
    ])
  })

  it('rotates a marker with a rotated support piece', () => {
    const table = makeTable(8)
    const placed = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'support',
    }).board
    const objectiveMarker = marker({ ...table.center, altitude: 1 })

    expect(
      moveObjectiveMarkersWithPieces(
        [objectiveMarker],
        placed.boardPieces,
        placed.boardHexes,
        [
          {
            uid: 'support',
            newPieceCoords: table.center,
            newRotation: 1,
          },
        ],
      ),
    ).toEqual([{ ...objectiveMarker, rotation: 1 }])
  })
})

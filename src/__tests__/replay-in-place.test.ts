import { describe, expect, it } from 'vitest'
import { addPiece } from '../data/addPiece'
import type { ReportConflict } from '../data/conflictContact'
import { piecesSoFar } from '../data/pieces'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import {
  type BoardHexes,
  type BoardPiece,
  type BoardPieces,
  Pieces,
} from '../types'
import { makeTable } from './helpers/board'

// The replay writes land and fluid into its own grid instead of copying it for
// each piece. That must give the same board as copying.

const bp = (
  uid: string,
  inventoryID: string,
  q: number,
  r: number,
  altitude = 0,
  rotation = 0,
): BoardPiece => ({
  uid,
  inventoryID,
  altitude,
  rotation,
  pieceCoords: { q, r, s: -q - r },
})

function replayWithCopies(boardPieces: BoardPiece[], table: BoardHexes) {
  let hexes = table
  let pieces: BoardPieces = []
  for (const piece of boardPieces) {
    const result = addPiece({
      piece: piecesSoFar[piece.inventoryID],
      boardHexes: hexes,
      boardPieces: pieces,
      pieceCoords: piece.pieceCoords,
      placementAltitude: piece.altitude,
      rotation: piece.rotation,
      isVsTile: false,
      uid: piece.uid,
      permissive: true,
      allowDuplicate: true,
    })
    hexes = result.newBoardHexes
    pieces = result.newBoardPieces
  }
  return { boardHexes: hexes, boardPieces: pieces }
}

const layouts: Record<string, BoardPiece[]> = {
  'land that overlaps and stacks': [
    bp('a', 'g7', 3, 3),
    bp('b', 'g3', 3, 3),
    bp('c', 's2', 4, 3, 1),
    bp('d', 'r1', 3, 3, 3),
  ],
  'water under and beside land': [
    bp('a', 'w1', 2, 2),
    bp('b', 'w1', 2, 2, 1),
    bp('c', 'g3', 3, 2),
    bp('d', 'w3', 3, 2),
  ],
  'water seated after a ladder': [
    bp('a', 'g1', 3, 3),
    bp('b', Pieces.ladder, 3, 3, 1),
    bp('c', 'w1', 4, 3),
    bp('d', 'w3', 3, 4),
    bp('e', 'g3', 3, 3, 1),
  ],
  'an obstacle between two tiles': [
    bp('a', 'g3', 3, 3),
    bp('b', Pieces.tree415, 3, 3, 1),
    bp('c', 'w1', 3, 3, 1),
    bp('d', 'g1', 4, 3, 1),
  ],
}

describe('replay writing into its own grid', () => {
  it('checks a road wall against its fluid seat before replacing the seat with land', () => {
    const layout = [
      bp('water', Pieces.water1, 3, 3),
      bp('wall', Pieces.roadWall, 3, 3, 1),
      bp('replacement', Pieces.grass1, 3, 3),
      bp('beside', Pieces.grass1, 4, 3),
    ]
    const contacts: Parameters<ReportConflict>[] = []
    const replayed = rebuildBoardStateFromPieces(
      layout,
      {},
      true,
      [],
      (...args) => contacts.push(args),
    )

    expect(replayed.conflictedPieceUIDs).toEqual([
      'water',
      'replacement',
      'wall',
    ])
    expect(contacts).toEqual([
      ['replacement', 'water', { cell: 'hex:3,3,-6', bottom: 0, top: 1 }],
      ['replacement', 'wall', { cell: 'hex:3,3,-6', bottom: 0.5, top: 1 }],
    ])
    expect(rebuildBoardStateFromPieces(layout).conflictedPieceUIDs).toEqual(
      replayed.conflictedPieceUIDs,
    )
  })

  it('uses a newly added fluid seat for each hex of a later land tile', () => {
    const layout = [
      bp('wall', Pieces.roadWall, 3, 3, 1),
      bp('dryEnd', Pieces.grass1, 2, 3),
      bp('water', Pieces.water1, 3, 3),
      bp('land', Pieces.grass2, 4, 3),
    ]
    const contacts: Parameters<ReportConflict>[] = []
    const replayed = rebuildBoardStateFromPieces(
      layout,
      {},
      true,
      [],
      (...args) => contacts.push(args),
    )

    expect(replayed.conflictedPieceUIDs).toEqual(['wall', 'land'])
    expect(contacts).toEqual([
      ['land', 'wall', { cell: 'hex:4,3,-7', bottom: 0.5, top: 1 }],
      ['land', 'wall', { cell: 'hex:5,3,-8', bottom: 0.5, top: 1 }],
    ])
  })

  it.each(Object.entries(layouts))('matches copying: %s', (_, layout) => {
    const table = makeTable(10).boardHexes
    const before = structuredClone(table)
    const replayed = rebuildBoardStateFromPieces(layout, table)
    const copied = replayWithCopies(layout, structuredClone(before))
    expect(replayed.boardPieces).toEqual(copied.boardPieces)
    // the replay marks empty table hexes as caps before it starts
    for (const [id, hex] of Object.entries(copied.boardHexes)) {
      if (hex.boardPieceUID) expect(replayed.boardHexes[id]).toEqual(hex)
    }
    expect(Object.keys(replayed.boardHexes).sort()).toEqual(
      Object.keys(copied.boardHexes).sort(),
    )
    // the caller's grid is left alone
    expect(table).toEqual(before)
  })
})

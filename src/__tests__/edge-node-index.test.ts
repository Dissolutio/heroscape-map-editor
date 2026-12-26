import { describe, expect, it } from 'vitest'
import type { ReportConflict } from '../data/conflictContact'
import {
  findBlockedHexConflicts,
  findCellConflicts,
  getPieceFootprintCells,
  shareEdgeNodeIndex,
} from '../data/hexGrid/pieceCells'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { Pieces, type BoardHexes, type BoardPiece } from '../types'

const piece = (
  uid: string,
  inventoryID: string,
  q = 0,
  altitude = 1,
): BoardPiece => ({
  uid,
  inventoryID,
  pieceCoords: { q, r: 0, s: -q },
  rotation: 0,
  altitude,
})

function probe(
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  candidate: BoardPiece,
  writtenHexes: BoardHexes = {},
) {
  const contacts: Parameters<ReportConflict>[] = []
  const reportConflict: ReportConflict = (...args) => contacts.push(args)
  const input = {
    piece: candidate,
    uid: candidate.uid,
    boardPieces,
    boardHexes,
    writtenHexes: Object.values(writtenHexes),
    reportConflict,
  }
  return {
    blocked: findBlockedHexConflicts(input),
    cells: findCellConflicts(input),
    contacts,
  }
}

describe('edge and node index contract', () => {
  it('matches cold probes at each append and preserves older snapshots', () => {
    const additions = [
      piece('first', Pieces.fortifiedWall),
      piece('land', Pieces.grass1, 4, 0),
      piece('center', Pieces.cannon),
      piece('second', Pieces.fortifiedWall),
      piece('addon', Pieces.laurWallShort),
      piece('ladder', Pieces.ladder),
    ]
    const candidates = additions.map((p) => ({ ...p, uid: 'probe' }))
    const queries = (pieces: BoardPiece[], grid: BoardHexes) =>
      candidates.map((candidate) => probe(pieces, grid, candidate))
    let prefix: BoardPiece[] = []
    const grid: BoardHexes = {}
    const snapshots = []
    for (const added of additions) {
      const next = [...prefix, added]
      shareEdgeNodeIndex(prefix, next, added.inventoryID)
      prefix = next
      const actual = queries(prefix, grid)
      expect(actual, added.uid).toEqual(queries(structuredClone(prefix), {}))
      snapshots.push({ prefix, actual })
    }
    expect(probe(prefix, grid, candidates[0]).cells).toEqual(
      expect.arrayContaining(['first', 'second']),
    )
    expect(probe(prefix, grid, candidates[5]).blocked).toContain('ladder')
    for (const snapshot of snapshots) {
      expect(queries(snapshot.prefix, grid)).toEqual(snapshot.actual)
    }
  })

  it('updates blocked contacts when a placement probe changes road wall seating', () => {
    const wall = piece('wall', Pieces.roadWall)
    const water = [0, 1, 2, 3].map((q) =>
      piece(`water${q}`, Pieces.water1, q, 0),
    )
    const wet = rebuildBoardStateFromPieces(water).boardHexes
    const dry: BoardHexes = {}
    const land = piece('probe', Pieces.grass1, 0, 0)
    const written = rebuildBoardStateFromPieces([land]).boardHexes
    const prefix = [wall]
    expect(getPieceFootprintCells(wall)[0].bottom).toBe(1)
    for (const grid of [dry, wet, dry]) {
      const result = probe(prefix, grid, land, written)
      expect(result).toEqual(
        probe(structuredClone(prefix), structuredClone(grid), land, written),
      )
      expect(result.blocked).toEqual(grid === wet ? ['wall'] : [])
      expect(result.contacts).toHaveLength(grid === wet ? 1 : 0)
    }
    // The full list also supplies support when a probe has only a partial grid.
    let next = prefix
    for (const tile of water) {
      const previous = next
      next = [...previous, tile]
      shareEdgeNodeIndex(previous, next, tile.inventoryID)
      expect(probe(next, dry, land, written)).toEqual(
        probe(structuredClone(next), {}, land, written),
      )
    }
    expect(probe(next, dry, land, written).blocked).toEqual(['wall'])
    expect(probe(prefix, dry, land, written).blocked).toEqual([])
  })
})

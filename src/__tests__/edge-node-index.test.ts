import { freeze, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import type { ReportConflict } from '../data/conflictContact'
import {
  findBlockedHexConflicts,
  findCellConflicts,
  getPieceFootprintCells,
  shareEdgeNodeIndex,
} from '../data/hexGrid/pieceCells'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { HexTerrain, Pieces, type BoardHexes, type BoardPiece } from '../types'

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
  it('reuses static cells across grids after an unindexed append', () => {
    const wall = piece('wall', Pieces.fortifiedWall)
    const candidate = { ...wall, uid: 'probe' }
    const prefix = [wall]
    const expected = probe(prefix, {}, candidate)
    expect(expected.cells).toEqual(['wall'])

    let prefixReads = 0
    const land = piece('land', Pieces.grass1, 4, 0)
    const next = new Proxy([...prefix, land], {
      get(target, key, receiver) {
        if (key === '0') prefixReads++
        return Reflect.get(target, key, receiver)
      },
    })
    shareEdgeNodeIndex(prefix, next, land.inventoryID)
    const grid = rebuildBoardStateFromPieces([land]).boardHexes
    expect(probe(next, grid, candidate)).toEqual(expected)
    expect(prefixReads).toBe(0)
  })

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

  it('reads changed support from the same drafted grid', () => {
    const wall = piece('wall', Pieces.roadWall)
    const water = [0, 1, 2, 3].map((q) =>
      piece(`water${q}`, Pieces.water1, q, 0),
    )
    const wet = rebuildBoardStateFromPieces(water).boardHexes
    const land = piece('probe', Pieces.grass1, 0, 0)
    const written = rebuildBoardStateFromPieces([land]).boardHexes
    const grid: BoardHexes = {}
    const prefix = [wall]

    produce(grid, (draft) => {
      expect(probe(prefix, draft, land, written).blocked).toEqual([])
      Object.assign(draft, wet)
      expect(probe(prefix, draft, land, written).blocked).toEqual(['wall'])
      for (const id of Object.keys(wet)) delete draft[id]
      expect(probe(prefix, draft, land, written).blocked).toEqual([])
    })
    expect(probe(prefix, grid, land, written).blocked).toEqual([])
  })

  it('reuses blocked cells only for immutable inputs', () => {
    const wall = piece('wall', Pieces.roadWall)
    const water = [0, 1, 2, 3].map((q) =>
      piece(`water${q}`, Pieces.water1, q, 0),
    )
    const land = piece('probe', Pieces.grass1, 0, 0)
    const written = rebuildBoardStateFromPieces([land]).boardHexes
    const wet = rebuildBoardStateFromPieces(water).boardHexes
    const shallowGrid = Object.freeze(structuredClone(wet))
    const prefix = freeze([wall], true)

    expect(probe(prefix, shallowGrid, land, written).blocked).toEqual(['wall'])
    for (const hex of Object.values(shallowGrid)) hex.terrain = HexTerrain.grass
    expect(probe(prefix, shallowGrid, land, written).blocked).toEqual([])

    let reads = 0
    const frozenGrid = new Proxy(freeze(wet, true), {
      get(target, key, receiver) {
        reads++
        return Reflect.get(target, key, receiver)
      },
    })
    const result = probe(prefix, frozenGrid, land, written)
    expect(result.blocked).toEqual(['wall'])
    expect(reads).toBeGreaterThan(0)
    reads = 0
    expect(probe(prefix, frozenGrid, land, written)).toEqual(result)
    expect(reads).toBe(0)

    produce(wall.pieceCoords, (draft) => {
      const draftPrefix = [Object.freeze({ ...wall, pieceCoords: draft })]
      Object.freeze(draftPrefix)
      expect(probe(draftPrefix, frozenGrid, land, written)).toEqual(result)
      draft.q += 10
      draft.s -= 10
      expect(probe(draftPrefix, frozenGrid, land, written).blocked).toEqual([])
    })
  })
})

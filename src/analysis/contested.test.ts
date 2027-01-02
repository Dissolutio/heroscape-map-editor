import { describe, expect, it } from 'vitest'
import { HexTerrain, type BoardHexes, type BoardPiece } from '../types'
import { surfaces, type Board } from './movement'
import { analyze } from './report'
import { cellResult, computeContest } from './contested'

function fixture(
  tiles: [number, HexTerrain?][],
  pieces: [number, string, number?][],
) {
  const hexes: BoardHexes = {}
  for (const [q, terrain = HexTerrain.grass] of tiles) {
    const id = String(q)
    hexes[id] = {
      id,
      q,
      r: 0,
      s: -q,
      altitude: 1,
      terrain,
      pieceID: id,
      inventoryID: 'g1',
      pieceRotation: 0,
    }
  }
  const board = surfaces(hexes, [], 5)
  const markers: BoardPiece[] = pieces.map(
    ([q, inventoryID, altitude = 1], i) => ({
      uid: String(i),
      inventoryID,
      altitude,
      rotation: 0,
      pieceCoords: { q, r: 0, s: -q },
    }),
  )
  return { board, report: analyze(markers, hexes) }
}
function space(b: Board, q: number) {
  const s = b.board.get(`${q},0@1`)
  if (!s) throw Error('fixture space missing')
  return s
}
const walk = { move: 2, height: 5, flying: false }
describe('contested ground', () => {
  it('shows winners, ties, starting spaces and the chosen arrival paths', () => {
    const { board, report } = fixture(
      [[0], [1], [2], [3], [4]],
      [
        [0, 'z1'],
        [4, 'z3'],
      ],
    )
    const result = computeContest(board, report.zones, walk, 1)
    expect(cellResult(result, space(board, 0)).turn).toBe(0)
    expect(
      cellResult(result, space(board, 1)).winners.map((z) => z.id),
    ).toEqual(['z1'])
    const middle = cellResult(result, space(board, 2))
    expect(middle.winners.map((z) => z.id)).toEqual(['z1', 'z3'])
    expect(middle.arrivals.map((a) => a.route?.turns)).toEqual([1, 1])
    expect(middle.arrivals.map((a) => a.route?.points)).toEqual([2, 2])
  })
  it('starts from the best of several spaces and respects the turn horizon', () => {
    const { board, report } = fixture(
      [[0], [1], [2], [3], [4], [5], [6]],
      [
        [0, 'z1'],
        [3, 'z1'],
        [6, 'z3'],
      ],
    )
    const result = computeContest(board, report.zones, { ...walk, move: 1 }, 1)
    expect(
      cellResult(result, space(board, 2)).winners.map((z) => z.id),
    ).toEqual(['z1'])
    expect(
      cellResult(result, space(board, 4)).winners.map((z) => z.id),
    ).toEqual(['z1'])
    expect(
      cellResult(result, space(board, 1)).arrivals[1].route,
    ).toBeUndefined()
  })
  it('respects water stops and handles more than two players', () => {
    const { board, report } = fixture(
      [[0], [1, HexTerrain.water], [2], [3], [4]],
      [
        [0, 'z1'],
        [4, 'z2'],
        [3, 'z3'],
      ],
    )
    const result = computeContest(board, report.zones, { ...walk, move: 5 }, 2)
    const middle = cellResult(result, space(board, 2))
    expect(middle.arrivals.map((a) => a.route?.turns)).toEqual([2, 1, 1])
    expect(middle.winners.map((z) => z.id)).toEqual(['z2', 'z3'])
  })
  it('does not infer arrival across an island for walkers but flyers can reach it', () => {
    const { board, report } = fixture(
      [[0], [3], [4]],
      [
        [0, 'z1'],
        [4, 'z3'],
      ],
    )
    const walking = computeContest(board, report.zones, walk, 2)
    expect(
      cellResult(walking, space(board, 3)).winners.map((z) => z.id),
    ).toEqual(['z3'])
    const flying = computeContest(
      board,
      report.zones,
      { ...walk, move: 3, flying: true },
      2,
    )
    expect(cellResult(flying, space(board, 3)).arrivals[0].route?.turns).toBe(1)
  })
  it('flags missing starts and handles an empty selection', () => {
    const { board, report } = fixture(
      [[0], [1]],
      [
        [0, 'z1'],
        [1, 'z3', 5],
      ],
    )
    const result = computeContest(board, report.zones, walk, 1)
    expect(result.complete).toBe(false)
    expect(result.arrivals.map((a) => a.missing)).toEqual([0, 1])
    expect(computeContest(board, [], walk, 1).arrivals).toEqual([])
  })
})

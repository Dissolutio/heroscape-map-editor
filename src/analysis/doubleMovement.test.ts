import { describe, it, expect } from 'vitest'
import { HexTerrain, type BoardHexes } from '../types'
import { surfaces, standard } from './movement'
import { adjacent, baseKey, doubleTurn, startingBases } from './doubleMovement'

function make(entries: [number, number, number?, HexTerrain?][], height = 5) {
  const hexes: BoardHexes = {}
  for (const [q, r, z = 1, terrain = HexTerrain.grass] of entries) {
    const id = `${q},${r}@${z}`
    hexes[id] = {
      id,
      q,
      r,
      s: -q - r,
      altitude: z,
      terrain,
      inventoryID: terrain,
      pieceID: id,
      pieceRotation: 0,
    }
  }
  return surfaces(hexes, [], height)
}
function base(board: ReturnType<typeof make>, a: string, b: string) {
  const head = board.board.get(a),
    tail = board.board.get(b)
  if (!head || !tail) throw new Error('bad fixture')
  return { head, tail }
}
describe('double-space movement', () => {
  it('crosses one water space, stops on two, and flips for free', () => {
    const b = make([
      [0, 0],
      [1, 0],
      [2, 0, 1, HexTerrain.water],
      [3, 0, 1, HexTerrain.water],
      [4, 0],
    ])
    const start = base(b, '1,0@1', '0,0@1')
    const r = doubleTurn(b, start, { ...standard, move: 6 })
    expect(r.has(baseKey(base(b, '3,0@1', '2,0@1')))).toBe(true)
    expect(r.has(baseKey(base(b, '4,0@1', '3,0@1')))).toBe(false)
    expect(r.get(baseKey(base(b, '0,0@1', '1,0@1')))?.cost).toBe(0)
  })
  it('rejects narrow and uneven landing and respects clearance', () => {
    const b = make([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0, 2],
      [4, 0, 1],
      [4, 0, 4],
    ])
    const r = doubleTurn(b, base(b, '1,0@1', '0,0@1'), standard)
    expect(r.has(baseKey(base(b, '2,0@1', '1,0@1')))).toBe(true)
    expect(r.has(baseKey(base(b, '3,0@2', '2,0@1')))).toBe(false)
    expect(b.board.has('4,0@1')).toBe(false)
  })
  it('flying lands only on a level adjacent pair and can cross a gap', () => {
    const b = make([
      [0, 0],
      [1, 0],
      [4, 0],
      [5, 0],
      [6, 0, 2],
    ])
    const r = doubleTurn(b, base(b, '1,0@1', '0,0@1'), {
      ...standard,
      flying: true,
    })
    expect(r.get(baseKey(base(b, '5,0@1', '4,0@1')))?.cost).toBe(4)
    expect(r.has(baseKey(base(b, '6,0@2', '5,0@1')))).toBe(false)
    expect(startingBases(b, new Set(['0,0@1']), 5)).toHaveLength(0)
  })
  it('cannot evade a glyph stop by flipping', () => {
    const board = make([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ])
    const glyph = board.board.get('2,0@1')
    if (!glyph) throw new Error('bad fixture')
    glyph.stop = 'Glyph'
    const result = doubleTurn(board, base(board, '1,0@1', '0,0@1'), standard)
    expect(result.has(baseKey(base(board, '2,0@1', '1,0@1')))).toBe(true)
    expect(result.has(baseKey(base(board, '1,0@1', '2,0@1')))).toBe(true)
    expect(result.has(baseKey(base(board, '3,0@1', '2,0@1')))).toBe(false)
  })
  it('tests both figure heights for adjacency', () => {
    const b = make([
      [0, 0],
      [1, 0, 5],
      [2, 0, 6],
    ])
    expect(
      adjacent(
        base(b, '0,0@1', '1,0@5').head,
        5,
        base(b, '0,0@1', '1,0@5').tail,
        5,
      ),
    ).toBe(true)
    expect(
      adjacent(
        base(b, '0,0@1', '1,0@5').tail,
        1,
        base(b, '1,0@5', '2,0@6').tail,
        5,
      ),
    ).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { type BoardHexes, HexTerrain as T, type BoardPiece } from '../types'
import { analyze, glyphRows } from './report'
import {
  glyphRoutes,
  itinerary,
  planner,
  standard,
  surfaces,
  type Board,
} from './movement'
import { threat } from './threat'

function terrain(...tiles: [number, number, T?, number?][]) {
  const hexes: BoardHexes = {}
  for (const [q, altitude, terrain = T.grass, r = 0] of tiles) {
    const id = `${q},${r}@${altitude}`
    hexes[id] = {
      id,
      q,
      r,
      s: -q - r,
      altitude,
      terrain,
      pieceRotation: 0,
      pieceID: id,
      inventoryID: terrain,
    }
  }
  return hexes
}
function marker(q: number, inventoryID: string, altitude = 1): BoardPiece {
  return {
    pieceCoords: { q, r: 0, s: -q },
    rotation: 0,
    altitude,
    uid: inventoryID + q,
    inventoryID,
  }
}
function at(board: Board, q: number, altitude = 1) {
  const p = board.board.get(`${q},0@${altitude}`)
  if (!p) throw Error('missing test surface')
  return p
}
function path(board: Board, profile = standard) {
  const routes = planner(board, profile, 'turns')(at(board, 0))
  return (q: number, level = 1) => routes.get(at(board, q, level))
}
describe('single-space movement', () => {
  it('pays for climbs, rejects ledges at height and cannot split a step across turns', () => {
    const board = surfaces(terrain([0, 1], [1, 3], [2, 8]), [], 5)
    expect(path(board)(1, 3)?.points).toBe(3)
    expect(path(board)(2, 8)).toBeUndefined()
    expect(path(board, { ...standard, move: 2 })(1, 3)).toBeUndefined()
    expect(
      planner(board, standard, 'turns')(at(board, 2, 8)).get(at(board, 1, 3))
        ?.points,
    ).toBe(1)
  })
  it('spends the rest of a turn in water and charges for climbing back out', () => {
    const b = surfaces(terrain([0, 1], [1, 1, T.water], [2, 1], [3, 1]), [], 5)
    expect(path(b)(3)).toMatchObject({ turns: 2, points: 4 })
    expect(path(b, { ...standard, flying: true })(3)).toMatchObject({
      turns: 1,
      points: 3,
    })
  })
  it('only grants the bonus for an entire road activation and allows an early stop', () => {
    const h = terrain(
      ...Array.from({ length: 10 }, (_, q): [number, number, T] => [
        q,
        1,
        q === 0 ? T.grass : T.road,
      ]),
    )
    const b = surfaces(h, [], 5)
    const route = path(b)(9)
    expect(route?.turns).toBe(2)
    expect(route && itinerary(route).map((l) => l.cost)).toEqual([1, 8])
    expect(path(b)(6)?.turns).toBe(2)
    expect(planner(b, standard, 'turns')(at(b, 1)).get(at(b, 9))?.turns).toBe(1)
  })
  it('distinguishes a cheap forced stop from a longer one-turn detour', () => {
    const g = marker(1, 'y0')
    const b = surfaces(
      terrain([0, 1], [1, 1], [2, 1], [0, 1, T.grass, 1], [1, 1, T.grass, 1]),
      [g],
      5,
    )
    expect(path(b)(2)).toMatchObject({ turns: 1, points: 3 })
    expect(
      planner(b, standard, 'points')(at(b, 0)).get(at(b, 2)),
    ).toMatchObject({ turns: 2, points: 2 })
  })
  it('keeps the deck separate from the floor below and checks headroom and blocked columns', () => {
    const h = terrain(
      [0, 1],
      [1, 1],
      [1, 7, T.road],
      [2, 1],
      [3, 1],
      [3, 2, T.tree],
    )
    const b = surfaces(h, [], 5)
    expect(b.stacks.get('1,0')).toHaveLength(2)
    expect(path(b)(2)?.points).toBe(2)
    expect(path(b)(1, 7)).toBeUndefined()
    expect(b.stacks.has('3,0')).toBe(false)
    expect(
      path(surfaces(h, [], 6), { ...standard, height: 6 })(2),
    ).toBeUndefined()
  })
  it('distinguishes a missing glyph surface from an island and suppresses misleading spreads', () => {
    const h = terrain([0, 1], [3, 1], [4, 1])
    const a = marker(0, 'z1'),
      b = marker(4, 'z3'),
      g = marker(3, 'y0')
    const report = analyze([a, b, g], h)
    const board = surfaces(h, [g], 5)
    const race = glyphRoutes(board, standard, 'turns', [a, b], [g])
    expect(race.measure(a, g)).toBe(Infinity)
    expect(race.measure(b, g)).toBe(1)
    expect(race.supported(marker(3, 'y0', 2))).toBe(false)
    expect(
      glyphRows(report.glyphs, report.zones, race.measure)[0].advantage,
    ).toBeNull()
    expect(path(board, { ...standard, flying: true })(3)?.turns).toBe(1)
  })
  it('filters Krav firing positions by terrain while allowing a flight across the gap', () => {
    const h = terrain([0, 1], [3, 1], [4, 1])
    const r = analyze([marker(0, 'z1'), marker(4, 'z3')], h)
    const board = surfaces(h, [], 5)
    expect(threat(r, 'Ranged threat', { range: 1 }, board).coverage.size).toBe(
      0,
    )
    expect(
      threat(r, 'Zelrig', { range: 1 }, board).coverage.get('4,0'),
    ).toEqual(['3,0'])
  })
})

describe('audited terrain and glyph stops', () => {
  it('passes treasure glyphs but stops on power glyphs', () => {
    const h = terrain([0, 1], [1, 1], [2, 1])
    const treasure = surfaces(h, [marker(1, 'y1')], 5)
    const power = surfaces(h, [marker(1, 'y0')], 5)
    expect(path(treasure)(2)?.turns).toBe(1)
    expect(path(power)(2)?.turns).toBe(2)
  })

  it('stops on molten lava and assumes survival for subsequent turns', () => {
    const b = surfaces(terrain([0, 1], [1, 1, T.lava], [2, 1]), [], 5)
    const route = path(b)(2)
    expect(route?.turns).toBe(2)
    expect(route && itinerary(route)[0].steps[0].space.stop).toBe('Molten lava')
  })
})

it('uses Zelrig height 11 when filtering landing clearance', () => {
  const h = terrain([0, 1], [1, 1], [1, 9, T.road], [2, 1])
  const r = analyze([marker(0, 'z1'), marker(2, 'z3')], h)
  const board = surfaces(h, [], 11)
  expect(board.board.has('1,0@1')).toBe(false)
  expect(threat(r, 'Zelrig', {}, board).landings.has('1,0')).toBe(true)
  expect(board.board.has('1,0@9')).toBe(true)
})

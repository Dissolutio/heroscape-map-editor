import { describe, expect, it } from 'vitest'
import { type BoardHexes, type BoardPiece, HexTerrain } from '../types'
import { analyze } from './report'
import { surfaces } from './movement'
import { sightScene } from './sight'
import { threat } from './threat'
import { evaluateSight, sightKey, threatSightPairs } from './threatSight'

function fixture() {
  const hexes: BoardHexes = {}
  for (let q = 0; q <= 5; q++)
    for (let altitude = 1; altitude <= (q === 2 ? 12 : 1); altitude++) {
      const id = `${q},0@${altitude}`
      hexes[id] = {
        id,
        q,
        r: 0,
        s: -q,
        altitude,
        pieceID: id,
        inventoryID: 'g1',
        terrain: HexTerrain.grass,
        pieceRotation: 0,
      }
    }
  const marker = (q: number, inventoryID: string): BoardPiece => ({
    uid: inventoryID + q,
    inventoryID,
    rotation: 0,
    altitude: 1,
    pieceCoords: { q, r: 0, s: -q },
  })
  const pieces = [marker(0, 'z1'), marker(4, 'z3'), marker(5, 'z3')]
  return {
    hexes,
    pieces,
    board: surfaces(hexes, [], 1),
    report: analyze(pieces, hexes),
    scene: sightScene(hexes, pieces),
  }
}
describe('sight-filtered threats', () => {
  it('filters a cliff-blocked Krav shot but allows it when the target is tall enough', () => {
    const f = fixture()
    const base = threat(
      f.report,
      'Ranged threat',
      { move: 0 },
      undefined,
      f.board,
    )
    const pair = threatSightPairs(base, f.board).find(
      (p) => p.firing === '0,0' && p.target === '4,0',
    )
    if (!pair) throw Error('missing pair')
    expect(evaluateSight(f.scene, pair.sources, pair.targets, 5, 5).kind).toBe(
      'blocked',
    )
    expect(evaluateSight(f.scene, pair.sources, pair.targets, 5, 30).kind).toBe(
      'visible',
    )
    const filtered = threat(
      f.report,
      'Ranged threat',
      { move: 0 },
      undefined,
      f.board,
      (a, b) => a !== pair.firing || b !== pair.target,
    )
    expect(filtered.coverage.has('4,0')).toBe(false)
    expect(base.coverage.has('4,0')).toBe(true)
  })
  it('tests every surface behind a firing column and distinguishes unknown from blocked', () => {
    const f = fixture()
    const source = f.board.board.get('0,0@1'),
      target = f.board.board.get('4,0@1'),
      higher = f.board.board.get('2,0@12')
    if (!source || !target || !higher) throw Error('missing fixture')
    expect(
      evaluateSight(
        f.scene,
        [{ ...source, ceiling: source.level + 4 }],
        [target],
        5,
        5,
      ).kind,
    ).toBe('unavailable')
    expect(evaluateSight(f.scene, [], [target], 5, 5).kind).toBe('unavailable')
    expect(evaluateSight(f.scene, [source], [target], 5, 5).kind).toBe(
      'blocked',
    )
    const result = evaluateSight(f.scene, [source, higher], [target], 5, 5)
    expect(result.kind).toBe('visible')
    expect(result.source?.level).toBe(12)
    expect(sightKey('0,0', '4,0')).toBe('0,0|4,0')
  })
  it('still includes a hidden adjacent figure in Zelrig splash', () => {
    const f = fixture()
    const result = threat(
      f.report,
      'Zelrig',
      { move: 0 },
      undefined,
      f.board,
      (_shot, hit) => hit === '4,0',
    )
    expect(result.coverage.has('5,0')).toBe(false)
    expect(result.blasts.get('4,0')).toEqual(
      expect.arrayContaining(['4,0', '5,0']),
    )
    expect(result.blastCounts.get('4,0')).toBe(2)
  })
  it('checks direct targets before splash, including the second half of a double-space target', () => {
    const f = fixture()
    const options = { move: 0, targetHead: '4,0', targetTail: '5,0' }
    const base = threat(f.report, 'Zelrig', options, undefined, f.board)
    const filtered = threat(
      f.report,
      'Zelrig',
      options,
      undefined,
      f.board,
      (_shot, hit) => hit === '5,0',
    )
    expect(base.rawCoverage.get('4,0')).toEqual(['0,0'])
    expect(filtered.coverage.get('4,0')).toEqual(['0,0'])
    expect(filtered.coverage.has('5,0')).toBe(false)
    expect(filtered.blastCounts.get('4,0')).toBe(1)
    expect([...filtered.exposed].sort()).toEqual(['4,0', '5,0'])
  })
})

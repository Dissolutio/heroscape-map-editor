import { describe, it, expect } from 'vitest'
import { inflateBoardPiecesFromIds } from '../utils/map-utils'
import { analyze } from './report'
import { threat } from './threat'

function board(...ids: string[]) {
  return analyze(inflateBoardPiecesFromIds(ids.map((id) => `1~${id}`)), {})
}
describe('range-only previews', () => {
  it('counts shared firing spaces once and links them back to all origins', () => {
    const map = board(
      '0~0~0~z1',
      '1~0~0~z1',
      '6~0~0~z3',
      '13~0~0~z3',
      '14~0~0~z3',
    )
    const t = threat(map, 'Ranged threat', { target: '13,0' })
    expect(t.coverage.get('13,0')).toEqual(['6,0'])
    expect(t.origins).toEqual(new Set(['0,0', '1,0']))
    expect(t.coverage.has('14,0')).toBe(false)
    expect(
      threat(map, 'Ranged threat', { start: '0,0', move: 5 }).coverage.has(
        '13,0',
      ),
    ).toBe(false)
    expect(
      threat(map, 'Ranged threat', { firing: '0,0' }).coverage.has('0,0'),
    ).toBe(false)
  })
  it('keeps edge splash even beyond direct range and separates the union from one attack', () => {
    const map = board(
      '0~0~0~z1',
      '7~0~0~z2',
      '8~0~0~z2',
      '0~-7~0~z2',
      '0~-8~0~z2',
    )
    const t = threat(map, 'Zelrig', {})
    expect(t.coverage.size).toBe(2)
    expect(t.exposed.size).toBe(4)
    expect(t.blasts.get('7,0')).toEqual(['7,0', '8,0'])
    expect(t.blasts.get(t.worst ?? '')).toHaveLength(2)
    expect(t.landings.size).toBe(1)
  })
  it('counts seven in a filled cluster and counts distinct primary targets across landings', () => {
    const map = board(
      '0~0~0~z1',
      '1~0~0~z1',
      '5~0~0~z2',
      '4~0~0~z2',
      '6~0~0~z2',
      '5~-1~0~z2',
      '5~1~0~z2',
      '4~1~0~z2',
      '6~-1~0~z2',
    )
    const t = threat(map, 'Zelrig', {})
    expect(t.worst).toBe('5,0')
    expect(t.blasts.get('5,0')).toHaveLength(7)
    expect(t.coverage.get('5,0')).toHaveLength(2)
    expect(t.fivePlus).toBe(1)
    expect(
      threat(map, 'Zelrig', { firing: '0,0', range: 4 }).coverage.size,
    ).toBe(1)
  })
  it('handles missing zones, deleted selections and unreachable targets', () => {
    expect(threat(board(), 'Zelrig', {}).worst).toBeUndefined()
    const t = threat(board('0~0~0~z1', '20~0~0~z3'), 'Zelrig', {
      target: '1,0',
      firing: '2,0',
      start: '3,0',
    })
    expect([t.start, t.target, t.firing, t.worst]).toEqual(
      Array(4).fill(undefined),
    )
    expect(t.exposed.size).toBe(0)
  })
})

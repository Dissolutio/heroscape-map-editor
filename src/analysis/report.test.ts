import { describe, expect, it } from 'vitest'
import { inflateBoardPiecesFromIds } from '../utils/map-utils'
import { buildupJsonFileMap } from '../data/buildupMap'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from '../../e2e/fixture-map'
import { analyze, glyphRows } from './report'

function report(...ids: string[]) {
  const r = analyze(inflateBoardPiecesFromIds(ids), {})
  return { ...r, rows: glyphRows(r.glyphs, r.zones) }
}
describe('horizontal map analysis', () => {
  it('allows unfinished maps and distinguishes zero from no comparison', () => {
    expect(report().pairs).toEqual([])
    expect(report('1~1~0~0~y0').rows[0].cells).toEqual([])
    const r = report('1~1~0~0~y0', '3~1~0~0~z1')
    expect(r.rows[0].advantage).toBeNull()
    expect(r.rows[0].cells[0].distance).toBe(0)
  })
  it('keeps each random glyph and every tied start, independent of level', () => {
    const r = report(
      '1~-1~0~0~z1',
      '1~0~-1~0~z1',
      '1~4~2~0~z3',
      '4~0~0~0~y0',
      '1~1~1~0~y0',
    )
    expect(r.rows.map((row) => row.glyph.label)).toEqual(['A', 'B'])
    expect(r.rows[0].cells[0].ids.size).toBe(3)
    expect(r.rows[0].advantage).toBe('Player 1 by 5')
    expect(r.rows[1].advantage).toBe('Player 1 by 1')
    expect(r.pairs[0].distance).toBe(7)
    expect(r.pairs[0].ids.size).toBe(3)
  })
  it('compares every pair and recalculates the spread for filtered groups', () => {
    const r = report(
      '1~-2~2~0~z1',
      '1~0~2~0~z2',
      '1~4~0~0~z3',
      '1~3~3~0~z4',
      '2~0~0~0~y1',
    )
    expect(r.pairs).toHaveLength(6)
    expect(r.rows[0].advantage).toBe('4')
    expect(glyphRows(r.glyphs, r.zones.slice(0, 2))[0].advantage).toBe('Equal')
  })
  it('uses the built footprint and only the top hex in a stack', () => {
    const map = buildupJsonFileMap(
      inflateBoardPiecesFromIds(FIXTURE_PIECE_IDS),
      FIXTURE_HEX_MAP,
    )
    const r = analyze(map.boardPieces, map.boardHexes)
    expect(r.land).toBe(4)
    expect([r.low, r.high]).toEqual([1, 2])
    expect(r.footprint?.width).toBeCloseTo(5.25)
  })
})

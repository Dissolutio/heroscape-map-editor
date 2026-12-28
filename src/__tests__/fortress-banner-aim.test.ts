import { describe, expect, it } from 'vitest'
import { resolvePlacement } from '../data/placement'
import {
  aimFortressBanner,
  getFortressBannerFits,
  getHexEdgeMidpoint,
  turnFortressBannerAim,
} from '../data/fortressBannerAim'
import { piecesSoFar } from '../data/pieces'
import { Pieces } from '../types'
import { hexAt, makeTable, place, withGrassFloor } from './helpers/board'

// Battlements on the edges of one grass hex, named by the rotation that a
// banner needs to mount on them.
function boardWithBattlements(rotations: number[]) {
  let board = withGrassFloor(makeTable(9))
  const hex = hexAt(board, board.center, 1)
  if (!hex) throw new Error('no floor hex')
  for (const rotation of rotations) {
    const at = resolvePlacement(
      piecesSoFar[Pieces.battlement],
      hex,
      rotation,
      board,
    )
    if ('blocked' in at) throw new Error(at.blocked)
    board = {
      ...board,
      ...place({
        board,
        pieceID: Pieces.battlement,
        at: at.coords,
        altitude: at.altitude,
        rotation: at.rotation,
        uid: `bt${rotation}`,
        permissive: true,
      }).board,
    }
  }
  return { board, hex }
}

describe('aiming a dragged Fortress Banner', () => {
  it('finds the edges of the hex that have a battlement', () => {
    const { board, hex } = boardWithBattlements([3])

    expect(getFortressBannerFits(hex, board)).toEqual([3])
  })

  it('takes the only battlement, wherever the pointer is on the hex', () => {
    const { hex } = boardWithBattlements([])
    for (let edge = 0; edge < 6; edge += 1) {
      const aim = aimFortressBanner(
        null,
        hex,
        getHexEdgeMidpoint(hex, edge),
        [3],
        0,
      )
      expect(aim?.rotation).toBe(3)
    }
    expect(
      aimFortressBanner(null, hex, getHexEdgeMidpoint(hex, 0), [], 0),
    ).toBeNull()
  })

  it('takes the battlement nearest the pointer', () => {
    const { hex } = boardWithBattlements([])
    const first = aimFortressBanner(
      null,
      hex,
      getHexEdgeMidpoint(hex, 1),
      [0, 3],
      3,
    )
    const second = aimFortressBanner(
      first,
      hex,
      getHexEdgeMidpoint(hex, 4),
      [0, 3],
      0,
    )

    expect(first?.rotation).toBe(0)
    expect(second?.rotation).toBe(3)
  })

  it('keeps a hand turn until the pointer picks another battlement', () => {
    const { hex } = boardWithBattlements([])
    const near0 = getHexEdgeMidpoint(hex, 0)
    const aim = aimFortressBanner(null, hex, near0, [0, 3], 0)
    if (!aim) throw new Error('no aim')
    const turned = turnFortressBannerAim(aim, 1)

    expect(turned?.rotation).toBe(3)
    expect(aimFortressBanner(turned, hex, near0, [0, 3], 3)?.rotation).toBe(3)
    const moved = aimFortressBanner(
      turned,
      hex,
      getHexEdgeMidpoint(hex, 3),
      [0, 3],
      3,
    )
    expect(aimFortressBanner(moved, hex, near0, [0, 3], 3)?.rotation).toBe(0)
    expect(turnFortressBannerAim({ ...aim, fits: [0] }, 1)).toBeNull()
  })
})

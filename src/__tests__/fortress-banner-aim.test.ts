import { describe, expect, it } from 'vitest'
import { resolvePlacement } from '../data/placement'
import { getHexEdgeMidpoint } from '../data/edgeAim'
import {
  getBattlementAim,
  getFortressBannerEdge,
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

describe('aiming a Fortress Banner', () => {
  it('takes a battlement at the edge pointed at', () => {
    const { board, hex } = boardWithBattlements([0, 3])
    for (const edge of [0, 3])
      expect(
        getFortressBannerEdge(hex, getHexEdgeMidpoint(hex, edge), 5, board),
      ).toBe(edge)
  })

  it('keeps its rotation away from a battlement', () => {
    const { board, hex } = boardWithBattlements([3])
    const center = getHexEdgeMidpoint(hex, 0)
    const opposite = getHexEdgeMidpoint(hex, 3)
    const middle = {
      x: (center.x + opposite.x) / 2,
      z: (center.z + opposite.z) / 2,
    }
    for (const point of [undefined, middle, getHexEdgeMidpoint(hex, 1)])
      expect(getFortressBannerEdge(hex, point, 5, board)).toBe(5)
  })

  it('only takes a battlement at the level shown in 2D', () => {
    const { board, hex } = boardWithBattlements([3])
    const point = getHexEdgeMidpoint(hex, 3)
    const at = (displayedLevel: number) =>
      getFortressBannerEdge(hex, point, 5, board, {
        mode: 'exact',
        displayedLevel,
      })
    expect(at(1)).toBe(3)
    expect(at(2)).toBe(5)
  })

  it('mounts on the battlement itself when its model is pointed at', () => {
    for (const edge of [0, 1, 2, 3, 4, 5]) {
      const { board } = boardWithBattlements([edge])
      const battlement = board.boardPieces.find(
        ({ uid }) => uid === `bt${edge}`,
      )
      const aim = battlement && getBattlementAim(battlement, board.boardHexes)
      if (!aim) throw new Error('no aim')
      const rotation = getFortressBannerEdge(aim.hex, aim.point, 0, board)
      expect(
        resolvePlacement(
          piecesSoFar[Pieces.fortressBanner],
          aim.hex,
          rotation,
          board,
        ),
      ).toMatchObject({
        coords: battlement?.pieceCoords,
        altitude: battlement?.altitude,
        rotation: battlement?.rotation,
      })
    }
  })
})

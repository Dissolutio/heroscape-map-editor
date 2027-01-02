import { describe, expect, it } from 'vitest'
import type { BoardHexes, BoardPiece } from '../types'
import { HexTerrain, Pieces } from '../types'
import { surfaces } from './movement'
import { lineOfSight, sightScene, type Blocker } from './sight'
function scene() {
  const hexes: BoardHexes = {}
  for (let q = 0; q <= 4; q++) {
    const id = `${q},0`
    hexes[id] = {
      id,
      q,
      r: 0,
      s: -q,
      altitude: 1,
      pieceID: id,
      inventoryID: 'g1',
      terrain: HexTerrain.grass,
      pieceRotation: 0,
    }
  }
  const board = surfaces(hexes, [], 1)
  const a = board.board.get('0,0@1'),
    b = board.board.get('4,0@1')
  if (!a || !b) throw Error('invalid fixture')
  return { hexes, a, b }
}
describe('line of sight', () => {
  it('is deterministic and clear over flat terrain and gaps', () => {
    const { hexes, a, b } = scene()
    const blockers = sightScene(hexes, [])
    expect(lineOfSight(blockers, a, b, 5, 5).visible).toBe(true)
    delete hexes['2,0']
    expect(lineOfSight(sightScene(hexes, []), a, b, 5, 5).visible).toBe(true)
    expect(lineOfSight(blockers, a, b, 5, 5)).toEqual(
      lineOfSight(blockers, a, b, 5, 5),
    )
  })
  it('finds the blocking cliff and allows a taller target to be seen', () => {
    const { hexes, a, b } = scene()
    for (let altitude = 2; altitude <= 6; altitude++) {
      const id = `2,0@${altitude}`
      hexes[id] = { ...hexes['2,0'], id, altitude }
    }
    const blockers = sightScene(hexes, [])
    expect(lineOfSight(blockers, a, b, 5, 5).visible).toBe(false)
    const blocked = lineOfSight(blockers, a, b, 5, 5)
    expect(blocked.blocker?.name).toMatch(/level/)
    expect(blocked.ray.to.x).toBeLessThan(4)

    expect(lineOfSight(blockers, a, b, 5, 12).visible).toBe(true)
  })
  it('uses the full height of a blocker and allows sight under an overhang', () => {
    const { hexes, a, b } = scene()
    const p = (x: number, y: number) => ({ x, y })
    const blocker: Blocker = {
      name: 'overhang',
      shape: [p(2, -2), p(4, -2), p(4, 2), p(2, 2)],
      bottom: 7,
      top: 8,
      approximate: true,
    }
    expect(
      lineOfSight([...sightScene(hexes, []), blocker], a, b, 5, 5).visible,
    ).toBe(true)
    expect(
      lineOfSight(
        [...sightScene(hexes, []), { ...blocker, bottom: 0 }],
        a,
        b,
        5,
        5,
      ).visible,
    ).toBe(false)
  })
  it('approximates an obstacle with a named occupied footprint', () => {
    const { hexes, a, b } = scene()
    const id = 'tree'
    const piece: BoardPiece = {
      uid: id,
      inventoryID: 'tr10',
      altitude: 1,
      rotation: 0,
      pieceCoords: { q: 2, r: 0, s: -2 },
    }
    hexes.tree = {
      ...hexes['2,0'],
      id: 'tree',
      altitude: 2,
      terrain: HexTerrain.tree,
      inventoryID: piece.inventoryID,
      boardPieceUID: id,
      isObstacleOrigin: true,
    }
    const blockers = sightScene(hexes, [piece])
    expect(blockers.some((b) => b.approximate)).toBe(true)
    expect(lineOfSight(blockers, a, b, 5, 5).visible).toBe(false)
  })
  it('includes the rotated edge and node footprint of a ruin', () => {
    const { hexes, a, b } = scene()
    const ruin: BoardPiece = {
      uid: 'ruin',
      inventoryID: Pieces.ruins2,
      altitude: 1,
      rotation: 0,
      pieceCoords: { q: 2, r: 0, s: -2 },
    }
    const blockers = sightScene(hexes, [ruin])
    const result = lineOfSight(blockers, a, b, 5, 5)
    expect(result.visible).toBe(false)
    expect(result.blocker?.name).toMatch(/Ruins/)
    expect(blockers.filter((b) => b.approximate).length).toBeGreaterThan(1)
    const turned = sightScene(hexes, [{ ...ruin, rotation: 1 }])
    expect(turned.filter((b) => b.approximate).map((b) => b.shape)).not.toEqual(
      blockers.filter((b) => b.approximate).map((b) => b.shape),
    )
  })
  it('keeps translated wall edge polygons near their piece', () => {
    const { hexes } = scene()
    const ruin: BoardPiece = {
      uid: 'ruin',
      inventoryID: Pieces.ruins2,
      altitude: 1,
      rotation: 0,
      pieceCoords: { q: 20, r: 0, s: -20 },
    }
    const edges = sightScene(hexes, [ruin]).filter((b) => b.approximate)
    expect(edges.length).toBeGreaterThan(0)
    for (const edge of edges)
      for (const point of edge.shape) expect(point.x).toBeGreaterThan(25)
  })
})

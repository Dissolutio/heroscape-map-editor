import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Box3, Euler, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { getPieceEdgeId } from '../data/hexGrid/pieceFeatures'
import { resolvePlacement } from '../data/placement'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { piecesSoFar } from '../data/pieces'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { Pieces } from '../types'
import { FORTRESS_BANNER_ON_EDGE } from '../world/models/FortressBanner'
import { getFortressBannerStripePolygons } from '../pdf-svg-shared/hexPolygonPoints'
import { hexAt, makeTable, place, withGrassFloor } from './helpers/board'

describe('Fortress Banner placement', () => {
  it('takes the battlement on its edge and prevents a second banner', () => {
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const table = withGrassFloor(makeTable(9))
      const pointerHex = hexAt(table, table.center, 1)
      expect(pointerHex).toBeDefined()
      if (!pointerHex) continue
      const placement = resolvePlacement(
        piecesSoFar[Pieces.battlement],
        pointerHex,
        rotation,
        table,
      )
      expect('blocked' in placement).toBe(false)
      if ('blocked' in placement) continue

      const battlementResult = place({
        board: table,
        pieceID: Pieces.battlement,
        at: placement.coords,
        altitude: placement.altitude,
        rotation: placement.rotation,
        uid: 'battlement',
        permissive: true,
      })
      expect(battlementResult.error).toBeUndefined()
      const withBattlement = battlementResult.board
      const placedBattlement = withBattlement.boardPieces.find(
        (piece) => piece.uid === 'battlement',
      )
      expect(placedBattlement).toBeDefined()
      if (!placedBattlement) continue
      expect(getPieceEdgeId(placedBattlement)).toBe(placement.edgeId)
      const bannerPlacement = resolvePlacement(
        piecesSoFar[Pieces.fortressBanner],
        pointerHex,
        rotation,
        withBattlement,
      )
      expect(bannerPlacement).toMatchObject({
        coords: placement.coords,
        altitude: placement.altitude,
        rotation: placement.rotation,
        rule: 'fortressBanner',
      })
      if ('blocked' in bannerPlacement) continue

      const bannerResult = place({
        board: withBattlement,
        pieceID: Pieces.fortressBanner,
        at: bannerPlacement.coords,
        altitude: bannerPlacement.altitude,
        rotation: bannerPlacement.rotation,
        uid: 'banner',
        permissive: true,
      })
      expect(bannerResult.error).toBeUndefined()
      expect(
        resolvePlacement(
          piecesSoFar[Pieces.fortressBanner],
          pointerHex,
          rotation,
          bannerResult.board,
        ),
      ).toEqual({ blocked: 'fortressBannerAlreadyPlaced' })
    }
  })

  it('stands on any hex at the rotation it has, unsupported', () => {
    const table = withGrassFloor(makeTable(9))
    const pointerHex = hexAt(table, table.center, 1)
    if (!pointerHex) throw new Error('no floor hex')
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const placement = resolvePlacement(
        piecesSoFar[Pieces.fortressBanner],
        pointerHex,
        rotation,
        table,
      )
      if ('blocked' in placement) throw new Error(placement.blocked)
      const { q, r, s } = table.center
      expect(placement).toMatchObject({
        coords: { q, r, s },
        altitude: 1,
        rotation,
      })
      const { board } = place({
        board: table,
        pieceID: Pieces.fortressBanner,
        at: placement.coords,
        altitude: placement.altitude,
        rotation: placement.rotation,
        uid: 'banner',
        permissive: true,
      })
      expect(getUnsupportedPieceUIDs(board)).toEqual(['banner'])
      expect(computeConflictedPieceUIDs(board.boardPieces)).toEqual([])
    }
  })
})

describe('Fortress Banner export geometry', () => {
  it('leaves battlement showing between three stripes', () => {
    const stripes = getFortressBannerStripePolygons(10)
    expect(stripes).toHaveLength(3)
    for (const stripe of stripes) expect(stripe).toHaveLength(4)
    // Along the long outer side, each stripe ends before the next one starts.
    for (const index of [0, 1]) {
      expect(stripes[index][2].y).toBeLessThan(stripes[index + 1][1].y)
    }
  })
})

/** Bounds over every mesh, read from the GLB's own position accessors. */
function glbCenter(file: string) {
  const data = readFileSync(resolve(process.cwd(), 'public', file))
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  const box = new Box3()
  for (const accessor of json.accessors) {
    if (accessor.type !== 'VEC3' || !accessor.min) continue
    box.expandByPoint(new Vector3(...accessor.min))
    box.expandByPoint(new Vector3(...accessor.max))
  }
  return box.getCenter(new Vector3())
}

describe('Fortress Banner model', () => {
  it('stands on the same edge as its battlement', () => {
    const { position, rotation } = FORTRESS_BANNER_ON_EDGE
    const banner = glbCenter('vs-fortress-banner.glb')
      .applyEuler(new Euler(...rotation))
      .add(new Vector3(...position))
    const battlement = glbCenter('vs-fortress-battlement.glb')
    expect(Math.abs(banner.x - battlement.x)).toBeLessThan(0.15)
    expect(Math.abs(banner.z - battlement.z)).toBeLessThan(0.05)
  })
})

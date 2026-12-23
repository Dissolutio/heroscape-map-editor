import { describe, expect, it } from 'vitest'
import { getPieceEdgeId } from '../data/hexGrid/pieceFeatures'
import {
  getFortressBannerPair,
  includeFortressBannerPairs,
} from '../data/fortressBanner'
import { resolvePlacement } from '../data/placement'
import { rotateGroupAroundPivot } from '../data/rotateGroup'
import { piecesSoFar } from '../data/pieces'
import { Pieces } from '../types'
import { getFortressBannerStripePolygons } from '../pdf-svg-shared/hexPolygonPoints'
import { hexAt, makeTable, place, withGrassFloor } from './helpers/board'

describe('Fortress Banner placement', () => {
  it('only resolves on the battlement edge and prevents a second banner', () => {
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

  it('pairs only a banner on the same battlement pose', () => {
    const battlement = {
      uid: 'battlement',
      inventoryID: Pieces.battlement,
      altitude: 2,
      rotation: 4,
      pieceCoords: { q: -2, r: 5, s: -3 },
    }
    const banner = {
      ...battlement,
      uid: 'banner',
      inventoryID: Pieces.fortressBanner,
    }
    expect(getFortressBannerPair(banner, [battlement, banner])).toEqual([
      banner,
      battlement,
    ])
    expect(
      getFortressBannerPair({ ...banner, rotation: 3 }, [
        battlement,
        { ...banner, rotation: 3 },
      ]),
    ).toHaveLength(1)
    const pair = includeFortressBannerPairs([battlement], [battlement, banner])
    expect(pair).toEqual([battlement, banner])
    expect(rotateGroupAroundPivot(pair, battlement.uid, 1)).toMatchObject([
      { uid: 'battlement', newRotation: 5 },
      { uid: 'banner', newRotation: 5 },
    ])
  })
})

describe('Fortress Banner export geometry', () => {
  it('creates six bands within the battlement silhouette', () => {
    const bands = getFortressBannerStripePolygons(10)
    expect(bands).toHaveLength(6)
    for (const band of bands) expect(band).toHaveLength(4)
    expect(bands[0][0].y).toBeLessThan(bands[5][3].y)
  })
})

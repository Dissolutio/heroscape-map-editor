import { describe, expect, it } from 'vitest'
import { getFortifiedWallTopSupporters } from '../data/pieceSupport'
import { piecesSoFar } from '../data/pieces'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { Pieces } from '../types'
import {
  getLandPieceGhostAltitudeIncrement,
  getLandPieceGhostSupport,
} from '../world/landPieceGhostSupport'
import { makeTable, place } from './helpers/board'

describe('land piece ghost support', () => {
  it('uses the half-level increment over fluid and empty footprint hexes', () => {
    const table = makeTable()
    const piece = piecesSoFar.w3
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      template: piece.template,
      rotation: 0,
      isVsTile: false,
    })
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 0,
    })
    const support = getLandPieceGhostSupport({
      boardHexes: bottom.board.boardHexes,
      boardPieces: bottom.board.boardPieces,
      piece,
      pieceCoords: table.center,
      altitude: 1,
      rotation: 0,
    })

    expect(support.isShipDeckUnder).toBe(false)
    expect(
      getLandPieceGhostAltitudeIncrement({
        pieceTerrain: piece.terrain,
        placementAltitude: 1,
        ...support,
      }),
    ).toBe(0.5)
  })

  it('uses the whole-level increment when solid support is present', () => {
    const table = makeTable()
    const piece = piecesSoFar.w3
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      template: piece.template,
      rotation: 0,
      isVsTile: false,
    })
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 0,
    })
    const solid = place({
      board: bottom.board,
      pieceID: 'g1',
      at: footprint[1],
      altitude: 0,
    })
    const support = getLandPieceGhostSupport({
      boardHexes: solid.board.boardHexes,
      boardPieces: solid.board.boardPieces,
      piece,
      pieceCoords: table.center,
      altitude: 1,
      rotation: 0,
    })

    expect(
      getLandPieceGhostAltitudeIncrement({
        pieceTerrain: piece.terrain,
        placementAltitude: 1,
        ...support,
      }),
    ).toBe(1)
  })

  it('only enables land preview on a Fortified Wall top edge', () => {
    const table = makeTable()
    const wall = {
      uid: 'wall',
      inventoryID: Pieces.fortifiedWall,
      altitude: 1,
      rotation: 0,
      pieceCoords: table.center,
    }
    const topEdge = getPieceFootprintCells(wall).find(
      ({ cell, top }) => cell.startsWith('edge:') && top === 8,
    )
    if (!topEdge) throw new Error('test setup: missing Fortified Wall top edge')
    const touchingHex = topEdge.hexes.find(
      ({ q, r, s }) =>
        q !== table.center.q ||
        r !== table.center.r ||
        s !== table.center.s,
    )
    if (!touchingHex) throw new Error('test setup: missing adjacent hex')
    const footprint = getPieceTemplateCoords({
      clickedHex: touchingHex,
      template: piecesSoFar.g1.template,
      rotation: 0,
      isVsTile: false,
    })

    expect(
      getFortifiedWallTopSupporters([wall], footprint, 8),
    ).toEqual([wall])
    expect(getFortifiedWallTopSupporters([wall], footprint, 7)).toEqual([])
    expect(getFortifiedWallTopSupporters([wall], footprint, 9)).toEqual([])
    expect(
      getFortifiedWallTopSupporters([wall], footprint, 8, () => false),
    ).toEqual([])
  })
})

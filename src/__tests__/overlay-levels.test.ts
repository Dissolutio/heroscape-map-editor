import { describe, expect, it } from 'vitest'
import { Pieces } from '../types'
import {
  getOverlayAltitudeForLevel,
  getOverlayLevel,
} from '../data/overlayLevels'
import { getBoardPiecesMaxLevel, getTopViewLevel } from '../utils/map-utils'
import { makeTable, place } from './helpers/board'

describe('overlay levels', () => {
  it('puts an overlay one level above its surface, always a whole level', () => {
    const table = makeTable(9)
    const at = table.center
    let board = place({
      board: table,
      pieceID: Pieces.water1,
      at,
      altitude: 0,
      uid: 'low',
    }).board
    expect(getOverlayLevel(1)).toBe(2)
    expect(getOverlayAltitudeForLevel(2, at, board.boardHexes)).toBe(1)
    // Water on water rises half a level
    board = place({
      board,
      pieceID: Pieces.water1,
      at,
      altitude: 1,
      uid: 'high',
    }).board
    expect(getOverlayLevel(1.5)).toBe(2)
    expect(getOverlayAltitudeForLevel(2, at, board.boardHexes)).toBe(1.5)
    expect(getOverlayAltitudeForLevel(0, at, board.boardHexes)).toBeNull()
  })

  it('counts a marker in the top level on screen, not in the exports', () => {
    const table = makeTable(9)
    const { boardHexes, boardPieces } = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
    }).board
    const markers = [{ anchor: { ...table.center, altitude: 1 } }]
    expect(getBoardPiecesMaxLevel(boardPieces, boardHexes)).toBe(1)
    expect(getTopViewLevel(boardPieces, boardHexes, markers)).toBe(2)
  })
})

import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getViewingLevelAfterPlacing } from '../store/map-slice'
import type { BoardPiece, HexMap } from '../types'
import {
  getFluidRunLengthAt,
  getFluidStackWarning,
  getTallestFluidStack,
} from '../utils/fluidStacks'
import {
  encodeBoardPiecesToIds,
  inflateBoardPiecesFromIds,
  getBoardPiecesMaxLevel,
  getCycleableLevels,
} from '../utils/map-utils'
import { type Board, remove, hexAt, makeTable, place } from './helpers/board'

const hexMap: HexMap = {
  id: 'fluid-stacking-audit',
  name: 'Fluid stacking audit',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 15,
  length: 15,
}

const waterStack = (count: number) => {
  const table = makeTable()
  let board: Board = table
  let altitude = 0
  for (let index = 0; index < count; index += 1) {
    const result = place({
      board,
      pieceID: 'w1',
      at: table.center,
      altitude,
      uid: `water-${index}`,
    })
    expect(result.error).toBeUndefined()
    board = result.board
    altitude += index === 0 ? 1 : 0.5
  }
  return { board, top: altitude, coords: table.center }
}

const savedWaterStack = (count: number, altitudeStep: number) =>
  Array.from(
    { length: count },
    (_, index): BoardPiece => ({
      uid: `saved-water-${index}`,
      inventoryID: 'w1',
      altitude: index * altitudeStep,
      rotation: 0,
      pieceCoords: { q: 7, r: 7, s: -14 },
    }),
  )

describe('fluid stacking audit', () => {
  it('uses half-level fluid increments and requires a half-level cap for solids', () => {
    const table = makeTable()
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: table.center,
      altitude: 0,
      uid: 'bottom',
    })
    expect(hexAt(bottom.board, table.center, 1)?.isCap).toBe(true)

    const solidOnOne = place({
      board: bottom.board,
      pieceID: 'g1',
      at: table.center,
      altitude: 1,
    })
    expect(solidOnOne.error?.message).toBe('Land tile is not supported there')

    const upper = place({
      board: bottom.board,
      pieceID: 'w1',
      at: table.center,
      altitude: 1,
      uid: 'upper',
    })
    expect(hexAt(upper.board, table.center, 1.5)).toMatchObject({
      terrain: 'water',
      isCap: true,
    })
    expect(hexAt(upper.board, table.center, 1)?.isCap).toBe(false)

    const solidOnTwo = place({
      board: upper.board,
      pieceID: 'g1',
      at: table.center,
      altitude: 1.5,
    })
    expect(solidOnTwo.error).toBeUndefined()
    expect(hexAt(solidOnTwo.board, table.center, 2)?.terrain).toBe('grass')
  })

  it.each([2, 3, 8, 9])(
    'measures a current %i-tile fluid run and warns only past 8',
    (count) => {
      const stack = waterStack(count)
      const tallest = getTallestFluidStack(stack.board.boardHexes)

      expect(tallest).toBe(count)
      expect(
        getFluidRunLengthAt(stack.board.boardHexes, stack.coords, stack.top),
      ).toBe(count)
      expect(getFluidStackWarning(tallest) !== null).toBe(count > 8)
    },
  )

  it('uses every support hex to choose the increment for mixed 3-hex fluid', () => {
    const table = makeTable()
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      rotation: 0,
      template: piecesSoFar.w3.template,
      isVsTile: false,
    })
    let board: Board = table
    for (const [index, coords] of footprint.entries()) {
      const base = place({
        board,
        pieceID: index === 0 ? 'w1' : 'g1',
        at: coords,
        altitude: 0,
      })
      expect(base.error).toBeUndefined()
      board = base.board
    }

    const mixedFluid = place({
      board,
      pieceID: 'w3',
      at: table.center,
      altitude: 1,
    })
    expect(mixedFluid.error).toBeUndefined()
    for (const coords of footprint) {
      expect(hexAt(mixedFluid.board, coords, 2)?.terrain).toBe('water')
      expect(hexAt(mixedFluid.board, coords, 1.5)).toBeUndefined()
    }
  })

  it('restores a half-level cap when the middle fluid tile is removed', () => {
    const stack = waterStack(3)
    const removed = remove(stack.board, 'water-1')

    expect(removed.error).toBeUndefined()
    expect(hexAt(removed.board, stack.coords, 1)?.isCap).toBe(true)
    expect(hexAt(removed.board, stack.coords, 1.5)).toBeUndefined()
    expect(hexAt(removed.board, stack.coords, 2)?.isCap).toBe(true)
  })

  it('replays fluid-to-solid and back conversions inside a stack', () => {
    const stack = waterStack(4)
    const toSolid = buildupJsonFileMap(
      stack.board.boardPieces.map((piece) =>
        piece.uid === 'water-2' ? { ...piece, inventoryID: 'g1' } : piece,
      ),
      hexMap,
    )

    expect(hexAt(toSolid, stack.coords, 1.5)?.terrain).toBe('water')
    expect(hexAt(toSolid, stack.coords, 2)?.terrain).toBe('grass')
    expect(hexAt(toSolid, stack.coords, 3)?.terrain).toBe('water')

    const backToFluid = buildupJsonFileMap(
      toSolid.boardPieces.map((piece) =>
        piece.uid === 'water-2' ? { ...piece, inventoryID: 'w1' } : piece,
      ),
      hexMap,
    )
    expect(hexAt(backToFluid, stack.coords, 2)?.terrain).toBe('water')
    expect(hexAt(backToFluid, stack.coords, 2.5)?.terrain).toBe('water')
    expect(getTallestFluidStack(backToFluid.boardHexes)).toBe(4)
  })

  it('counts half-level viewing steps and the actual fluid surface maximum', () => {
    const stack = waterStack(3)

    expect(
      getBoardPiecesMaxLevel(stack.board.boardPieces, stack.board.boardHexes),
    ).toBe(2)
    expect(
      getCycleableLevels(stack.board.boardPieces, stack.board.boardHexes),
    ).toEqual([0, 1, 1.5, 2, 3])
  })

  it('round-trips current half-level pieces through IDs and JSON map replay', () => {
    const stack = waterStack(3)
    const ids = encodeBoardPiecesToIds(stack.board.boardPieces)
    const inflated = inflateBoardPiecesFromIds(ids)
    const loaded = buildupJsonFileMap(inflated, hexMap)

    expect(inflated.map((piece) => piece.altitude)).toEqual([0, 1, 1.5])
    expect(getTallestFluidStack(loaded.boardHexes)).toBe(3)
    expect(
      getFluidRunLengthAt(loaded.boardHexes, stack.coords, stack.top),
    ).toBe(3)
  })

  it.fails('KNOWN GAP: loading a legacy 9-tile stack loses its run length and warning', () => {
    // Older maps stored each fluid piece one whole level above the previous
    // one. They should replay as one current half-level stack; no migration
    // currently compacts the saved support altitudes.
    const loaded = buildupJsonFileMap(savedWaterStack(9, 1), hexMap)
    const tallest = getTallestFluidStack(loaded.boardHexes)

    expect(tallest).toBe(9)
    expect(getFluidStackWarning(tallest)).not.toBeNull()
  })

  it.fails('KNOWN GAP: placing fluid on fluid selects its support plus a whole level', () => {
    // A fluid piece placed at support altitude 1 has a real surface at 1.5.
    // The store helper does not know the piece kind and always adds one.
    expect(getViewingLevelAfterPlacing(0, 1)).toBe(1.5)
  })
})

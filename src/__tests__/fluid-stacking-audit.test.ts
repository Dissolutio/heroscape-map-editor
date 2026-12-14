import { describe, expect, it } from 'vitest'
import { addPiece } from '../data/addPiece'
import { buildupJsonFileMap } from '../data/buildupMap'
import { piecesSoFar } from '../data/pieces'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getViewingLevelAfterPlacing } from '../store/map-slice'
import { Pieces } from '../types'
import type { BoardPiece, HexMap } from '../types'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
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
  genBoardHexID,
} from '../utils/map-utils'
import { getShipDeckHexIDs } from '../data/shipDeck'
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

const savedPiece = (
  uid: string,
  inventoryID: string,
  altitude: number,
): BoardPiece => ({
  uid,
  inventoryID,
  altitude,
  rotation: 0,
  pieceCoords: { q: 7, r: 7, s: -14 },
})

const savedWaterStack = (count: number, altitudeStep: number) =>
  Array.from({ length: count }, (_, index) =>
    savedPiece(`saved-water-${index}`, 'w1', index * altitudeStep),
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

  it('settles 3-hex fluid over one water hex and empty hexes at surface 1.5', () => {
    const table = makeTable()
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      rotation: 0,
      template: piecesSoFar.w3.template,
      isVsTile: false,
    })
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 0,
    })
    expect(bottom.error).toBeUndefined()

    const upper = place({
      board: bottom.board,
      pieceID: 'w3',
      at: table.center,
      altitude: 1,
    })
    expect(upper.error).toBeUndefined()
    for (const coords of footprint) {
      expect(hexAt(upper.board, coords, 1.5)?.terrain).toBe('water')
      expect(hexAt(upper.board, coords, 2)).toBeUndefined()
    }
  })

  it('settles a solid on one half-level water hex and empty hexes at level 2', () => {
    const table = makeTable()
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      rotation: 0,
      template: piecesSoFar.g3.template,
      isVsTile: false,
    })
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 0,
    })
    const halfLevelWater = place({
      board: bottom.board,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 1,
    })
    expect(halfLevelWater.error).toBeUndefined()

    const solid = place({
      board: halfLevelWater.board,
      pieceID: 'g3',
      at: table.center,
      altitude: 1.5,
    })
    expect(solid.error).toBeUndefined()
    for (const coords of footprint) {
      expect(hexAt(solid.board, coords, 2)?.terrain).toBe('grass')
      expect(hexAt(solid.board, coords, 2.5)).toBeUndefined()
    }
  })

  it('keeps mixed fluid and solid support at a whole-level surface', () => {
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

  it('keeps fluid over fluid and an obstacle at a whole-level surface', () => {
    const table = makeTable()
    const footprint = getPieceTemplateCoords({
      clickedHex: table.center,
      rotation: 0,
      template: piecesSoFar.w3.template,
      isVsTile: false,
    })
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: footprint[0],
      altitude: 0,
    })
    expect(bottom.error).toBeUndefined()
    const obstacle = place({
      board: bottom.board,
      pieceID: Pieces.castleBaseEnd,
      at: footprint[1],
      altitude: 0,
    })
    expect(obstacle.error).toBeUndefined()

    const upper = place({
      board: obstacle.board,
      pieceID: 'w3',
      at: table.center,
      altitude: 1,
    })
    expect(upper.error).toBeUndefined()
    for (const coords of footprint) {
      expect(hexAt(upper.board, coords, 2)?.terrain).toBe('water')
      expect(hexAt(upper.board, coords, 1.5)).toBeUndefined()
    }
  })

  it('keeps fluid over fluid and a ship deck at a whole-level surface', () => {
    const table = makeTable()
    const ship = place({
      board: table,
      pieceID: Pieces.shipWall,
      at: table.center,
      altitude: 0,
    })
    expect(ship.error).toBeUndefined()
    const shipDeckHexIDs = getShipDeckHexIDs(ship.board.boardPieces)
    let target:
      | {
          pieceCoords: { q: number; r: number; s: number }
          waterCoords: { q: number; r: number; s: number }
          footprint: { q: number; r: number; s: number }[]
        }
      | undefined

    for (const hex of Object.values(table.boardHexes)) {
      const pieceCoords = { q: hex.q, r: hex.r, s: hex.s }
      const footprint = getPieceTemplateCoords({
        clickedHex: pieceCoords,
        rotation: 0,
        template: piecesSoFar.w3.template,
        isVsTile: false,
      })
      if (
        footprint.some(
          (coords) =>
            ship.board.boardHexes[genBoardHexID({ ...coords, altitude: 7 })],
        )
      ) {
        continue
      }
      if (
        !footprint.some((coords) =>
          shipDeckHexIDs.has(genBoardHexID({ ...coords, altitude: 6 })),
        )
      ) {
        continue
      }
      const waterCoords = footprint.find(
        (coords) =>
          !shipDeckHexIDs.has(genBoardHexID({ ...coords, altitude: 6 })) &&
          [1, 2, 3, 4, 5, 6, 7].every(
            (altitude) =>
              !ship.board.boardHexes[genBoardHexID({ ...coords, altitude })],
          ),
      )
      if (waterCoords) {
        target = { pieceCoords, waterCoords, footprint }
        break
      }
    }

    if (!target)
      throw new Error('no clear fluid footprint across the ship deck')
    let board: Board = ship.board
    for (let altitude = 0; altitude < 5; altitude += 1) {
      const grass = place({
        board,
        pieceID: 'g1',
        at: target.waterCoords,
        altitude,
      })
      expect(grass.error).toBeUndefined()
      board = grass.board
    }
    const water = place({
      board,
      pieceID: 'w1',
      at: target.waterCoords,
      altitude: 5,
    })
    expect(water.error).toBeUndefined()

    const upper = place({
      board: water.board,
      pieceID: 'w3',
      at: target.pieceCoords,
      altitude: 6,
    })
    expect(upper.error).toBeUndefined()
    for (const coords of target.footprint) {
      expect(hexAt(upper.board, coords, 7)?.terrain).toBe('water')
      expect(hexAt(upper.board, coords, 6.5)).toBeUndefined()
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

  it('loads legacy 9-tile stacks at saved altitudes without a long-run warning', () => {
    const savedPieces = savedWaterStack(9, 1)
    const loaded = buildupJsonFileMap(savedPieces, hexMap)
    const surfaceAltitudes = loaded.boardPieces.map((piece) => {
      const surface = Object.values(loaded.boardHexes).find(
        (hex) => hex.boardPieceUID === piece.uid,
      )
      if (!surface) throw new Error(`Missing surface for ${piece.uid}`)
      return surface.altitude
    })
    const tallest = getTallestFluidStack(loaded.boardHexes)

    expect(loaded.boardPieces.map((piece) => piece.altitude)).toEqual(
      savedPieces.map((piece) => piece.altitude),
    )
    expect(surfaceAltitudes).toEqual([1, 1.5, 3, 3.5, 5, 5.5, 7, 7.5, 9])
    expect(tallest).toBe(2)
    expect(getFluidStackWarning(tallest)).toBeNull()
    expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual([])
    // Saved altitudes 0..8 with whole-level steps: 0 sits on the table and
    // 1 settles on the fluid at 1 (surface 1.5). Nothing is at altitude 2,
    // so saved-water-2 floats; every tile above rests only on it or on tiles
    // that rest on it (the even ones float over a gap, the odd ones sit on
    // an amber tile), so all of them cascade amber.
    expect(getUnsupportedPieceUIDs(loaded)).toEqual([
      'saved-water-2',
      'saved-water-3',
      'saved-water-4',
      'saved-water-5',
      'saved-water-6',
      'saved-water-7',
      'saved-water-8',
    ])
  })

  it('flags a fluid tile floating above a gap as unsupported, not conflicted', () => {
    const loaded = buildupJsonFileMap(
      [
        savedPiece('water-bottom', 'w1', 0),
        savedPiece('floating-water', 'w1', 2),
      ],
      hexMap,
    )
    const conflictedUIDs = computeConflictedPieceUIDs(loaded.boardPieces)
    const unsupportedUIDs = getUnsupportedPieceUIDs(loaded)

    expect(conflictedUIDs).not.toContain('floating-water')
    expect(unsupportedUIDs).toEqual(['floating-water'])
  })

  it('flags a fluid tile that collides with land in conflictedPieceUIDs', () => {
    const loaded = buildupJsonFileMap(
      [
        savedPiece('water-bottom', 'w1', 0),
        savedPiece('colliding-land', 'g1', 0.5),
        savedPiece('water-upper', 'w1', 1),
      ],
      hexMap,
    )
    const conflictedUIDs = computeConflictedPieceUIDs(loaded.boardPieces)

    expect(conflictedUIDs).toContain('colliding-land')
    expect(conflictedUIDs).toContain('water-upper')
  })

  it('uses the placed fluid surface for the viewing level', () => {
    const table = makeTable()
    const bottom = place({
      board: table,
      pieceID: 'w1',
      at: table.center,
      altitude: 0,
      uid: 'bottom',
    })
    const placed = addPiece({
      piece: piecesSoFar.w1,
      boardHexes: bottom.board.boardHexes,
      boardPieces: bottom.board.boardPieces,
      pieceCoords: table.center,
      placementAltitude: 1,
      rotation: 0,
      isVsTile: false,
      uid: 'upper',
      permissive: true,
    })

    expect(placed.surfaceAltitude).toBe(1.5)
    expect(getViewingLevelAfterPlacing(0, placed.surfaceAltitude)).toBe(1.5)
  })
})

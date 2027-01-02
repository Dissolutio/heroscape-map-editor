import { replayWithConflictContacts as rebuildBoardStateFromPieces } from './helpers/replayWithConflictContacts'
/**
 * LAUR JUNGLE: BLOCKED CELLS (`blocked-hexes` in data/hexGrid/pieceFeatures.ts)
 *
 * The land a Laur Jungle Tree (13, 14, 15), Laur Underbrush and Swamp
 * Underbrush block, from the owner's physical templates of 2026-12-17. This
 * is the piece's physical size, separate from its name (its in-game height):
 *
 * | piece           | own hex | all six neighbors (the fronds) | land fits at |
 * | --------------- | ------- | ------------------------------ | ------------ |
 * | Palm 13         | B..B+14 | B+11..B+14                     | B+15         |
 * | Palms 14 and 15 | B..B+15 | B+12..B+15                     | B+16         |
 * | Underbrush      | B..B+6  | none                           | B+7          |
 *
 * B is the level the piece stands on: a piece saved at altitude A has B = A + 1,
 * and level N is a tile saved at altitude N - 1. Below, `rel` is a level
 * counted from B (rel 0 is B). Only land is in scope (solid, fluid, wall
 * walk): glyphs, start zones and other obstacles keep the default rules.
 */
import { describe, expect, it, vi } from 'vitest'
import { piecesSoFar } from '../data/pieces'
import type { BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { makeTable } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const C = makeTable().center
const DIRECTIONS = [0, 1, 2, 3, 4, 5]

const saved = (
  uid: string,
  inventoryID: string,
  altitude: number,
  pieceCoords: CubeCoordinate = C,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, altitude, rotation, pieceCoords })

const step = (direction: number): CubeCoordinate => {
  const { q, r, s } = hexUtilsAdd(C, HEX_DIRECTIONS[direction])
  return { q: q + 0, r: r + 0, s: s + 0 }
}

const redOf = (...pieces: BoardPiece[]) =>
  rebuildBoardStateFromPieces(pieces).conflictedPieceUIDs.sort()

/** Whether the pair conflicts; the saved order and a replay never matter. */
const isPair = (first: BoardPiece, second: BoardPiece) => {
  const red = redOf(first, second)
  expect(redOf(second, first)).toEqual(red)
  expect(redOf(first, second)).toEqual(red)
  expect([0, 2]).toContain(red.length)
  return red.length === 2
}

const JUNGLE = [
  // piece, levels it is tall (top is B + levels - 1), first frond level
  // (relative to B), or null when it blocks no neighbor
  [Pieces.laurPalm13, 15, 11],
  [Pieces.laurPalm14, 16, 12],
  [Pieces.laurPalm15, 16, 12],
  [Pieces.laurBrush10, 7, null],
  [Pieces.swampBrush10, 7, null],
] as const

describe.each(JUNGLE)('%s', (pieceID, levels, frondRel) => {
  // The brushes are named for 10 in-game levels but are 7 tall. The hexes a
  // piece writes into boardHexes (its game height) are not touched here, so
  // above 7 they still block land: a KNOWN GAP, pinned below.
  const gameHeight = piecesSoFar[pieceID].height
  const fitsAbove = Math.max(levels, gameHeight)
  // altitude 0 is the table (B is level 1); 4 is a piece up on level 5
  describe.each([0, 4])('standing at altitude %i', (altitude) => {
    const piece = saved('piece', pieceID, altitude)
    /** Whether a 1-hex tile at level B + rel, in `at`, conflicts. */
    const blocks = (tileID: string, at: CubeCoordinate, rel: number) =>
      isPair(piece, saved('tile', tileID, altitude + rel, at))

    it('blocks land in its own hex from B to its top, and fits land above', () => {
      for (let rel = 0; rel < levels; rel++) {
        expect(blocks('g1', C, rel), `own hex, B+${rel}`).toBe(true)
      }
      expect(blocks('g1', C, fitsAbove), `own hex, B+${fitsAbove}`).toBe(false)
    })

    it.runIf(gameHeight > levels).fails(
      "KNOWN GAP: game height 10 vs physical height 7: land should fit just above the brush's physical top (B+7) but its game-height clearance hexes still block it",
      () => {
        expect(blocks('g1', C, levels)).toBe(false)
      },
    )

    it('blocks fluid in its own hex the same way', () => {
      expect(blocks('w1', C, 0)).toBe(true)
      expect(blocks('w1', C, levels - 1)).toBe(true)
      expect(blocks('w1', C, fitsAbove)).toBe(false)
    })

    if (frondRel === null) {
      it('blocks no neighboring hex', () => {
        for (const direction of DIRECTIONS) {
          for (const rel of [0, levels - 1, levels]) {
            expect(
              blocks('g1', step(direction), rel),
              `direction ${direction}, B+${rel}`,
            ).toBe(false)
          }
        }
      })
    } else {
      it('blocks land in all six neighbors from the first frond level to its top', () => {
        for (const direction of DIRECTIONS) {
          const at = step(direction)
          for (let rel = 0; rel < frondRel; rel++) {
            expect(
              blocks('g1', at, rel),
              `direction ${direction}, B+${rel}`,
            ).toBe(false)
          }
          for (let rel = frondRel; rel < levels; rel++) {
            expect(
              blocks('g1', at, rel),
              `direction ${direction}, B+${rel}`,
            ).toBe(true)
          }
          expect(blocks('g1', at, levels)).toBe(false)
        }
      })

      it('blocks fluid under the fronds, not below them', () => {
        for (const direction of DIRECTIONS) {
          expect(blocks('w1', step(direction), frondRel)).toBe(true)
          expect(blocks('w1', step(direction), frondRel - 1)).toBe(false)
        }
      })

      it('does not depend on its rotation', () => {
        for (const rotation of [1, 3, 5]) {
          const turned = saved('piece', pieceID, altitude, C, rotation)
          expect(
            isPair(turned, saved('tile', 'g1', altitude + frondRel, step(2))),
          ).toBe(true)
          expect(
            isPair(
              turned,
              saved('tile', 'g1', altitude + frondRel - 1, step(2)),
            ),
          ).toBe(false)
        }
      })
    }

    it('does not touch hexes two away', () => {
      const far = hexUtilsAdd(step(0), HEX_DIRECTIONS[0])
      expect(blocks('g1', far, levels - 1)).toBe(false)
    })
  })

  describe('everything but land keeps the default rules', () => {
    const piece = saved('piece', pieceID, 0)

    it('still conflicts with a glyph in its own hex, in either order', () => {
      expect(isPair(piece, saved('glyph', Pieces.glyphPower, 0))).toBe(true)
      expect(isPair(piece, saved('glyph', Pieces.glyphTreasure, 0))).toBe(true)
    })

    it('does not conflict with a glyph in a neighboring hex', () => {
      for (const direction of DIRECTIONS) {
        expect(
          isPair(piece, saved('glyph', Pieces.glyphPower, 0, step(direction))),
        ).toBe(false)
      }
    })

    it('still conflicts with another obstacle in its own hex, but not beside it', () => {
      expect(isPair(piece, saved('other', Pieces.brush9, 0))).toBe(true)
      for (const direction of DIRECTIONS) {
        expect(
          isPair(piece, saved('other', Pieces.brush9, 0, step(direction))),
        ).toBe(false)
      }
    })

    it('does not conflict with a neighboring jungle piece under its fronds', () => {
      // Fronds block land only: another palm or brush beside it is fine.
      for (const direction of DIRECTIONS) {
        const beside = step(direction)
        for (const other of [Pieces.laurPalm13, Pieces.laurBrush10]) {
          expect(isPair(piece, saved('other', other, 0, beside))).toBe(false)
        }
      }
    })
  })
})

describe('the same hex twice', () => {
  it('two palms in one hex conflict, as before', () => {
    expect(
      isPair(
        saved('a', Pieces.laurPalm13, 0),
        saved('b', Pieces.laurPalm14, 0),
      ),
    ).toBe(true)
  })
})

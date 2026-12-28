import { describe, expect, it } from 'vitest'
import { Pieces } from '../types'
import {
  getNextPieceInCategory,
  type PieceCategoryOption,
} from './pieceCategoryCycle'

const options = (...ids: string[]): PieceCategoryOption[] =>
  ids.map((id) => ({ id, enabled: true }))

describe('piece category cycling', () => {
  it('wraps between kinds and keeps the current size when available', () => {
    expect(
      getNextPieceInCategory(
        options(Pieces.grass1, Pieces.grass2, Pieces.rock1, Pieces.rock2),
        Pieces.rock2,
        2,
        false,
      ),
    ).toBe(Pieces.grass2)
  })

  it('skips disabled kinds and falls back to that kind’s first available size', () => {
    expect(
      getNextPieceInCategory(
        [
          { id: Pieces.grass1, enabled: true },
          { id: Pieces.rock1, enabled: false },
          { id: Pieces.sand1, enabled: true },
          { id: Pieces.sand2, enabled: false },
        ],
        Pieces.grass1,
        2,
        false,
      ),
    ).toBe(Pieces.sand1)
  })

  it('starts at the first kind when the active piece is elsewhere', () => {
    expect(
      getNextPieceInCategory(
        options(Pieces.grass1, Pieces.rock1, Pieces.sand1),
        Pieces.ice1,
        1,
        false,
      ),
    ).toBe(Pieces.grass1)
  })

  it('does nothing when only one kind is available', () => {
    expect(
      getNextPieceInCategory(
        options(Pieces.grass1, Pieces.grass2),
        Pieces.rock1,
        1,
        false,
      ),
    ).toBeNull()
  })

  it('treats each item in the short list as a kind', () => {
    expect(
      getNextPieceInCategory(
        options(Pieces.grass1, Pieces.rock1, Pieces.sand1),
        Pieces.grass1,
        1,
        false,
      ),
    ).toBe(Pieces.rock1)
  })

  it('cycles through each shown Map marks item, including size variants', () => {
    expect(
      getNextPieceInCategory(
        options(Pieces.startZone1, Pieces.startZone2),
        Pieces.startZone1,
        1,
        true,
      ),
    ).toBe(Pieces.startZone2)
  })
})

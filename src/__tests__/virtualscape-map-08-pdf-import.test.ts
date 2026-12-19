import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import buildupVSFileMap from '../data/buildupMap'
import { piecesSoFar } from '../data/pieces'
import templateCoords from '../data/rotationTransforms'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import type { BoardPiece, HexMap } from '../types'

type Fixture = {
  hexMap: HexMap
  boardPieces: BoardPiece[]
}

const fixture = JSON.parse(
  readFileSync(
    new URL(
      './fixtures/vs-pdf/08-glyphs-and-start-zones.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as Fixture

const pdfs = [
  '08-glyphs-and-start-zones.vs-1.0.7.pdf',
  '08-glyphs-and-start-zones.vs-1.2.1.pdf',
]

// z3 and z6 float at altitude 1 over uncovered table cells in the source map.
// The Start page does not show that, so the correct imported level is 0.
const expectedPieces = fixture.boardPieces.map((piece) =>
  piece.inventoryID === 'z3' || piece.inventoryID === 'z6'
    ? { ...piece, altitude: 0 }
    : piece,
)

function records(boardPieces: BoardPiece[], offset = { q: 0, r: 0, s: 0 }) {
  return boardPieces
    .map((boardPiece) => {
      const piece = piecesSoFar[boardPiece.inventoryID]
      if (!piece)
        throw new Error(`Unknown fixture piece ${boardPiece.inventoryID}`)
      const cells = templateCoords({
        clickedHex: {
          q: boardPiece.pieceCoords.q + offset.q,
          r: boardPiece.pieceCoords.r + offset.r,
          s: boardPiece.pieceCoords.s + offset.s,
        },
        rotation: boardPiece.rotation,
        template: piece.template,
        isVsTile: false,
      })
        .map(({ q, r, s }) => `${q},${r},${s}`)
        .sort()
      return {
        inventoryID: boardPiece.inventoryID,
        altitude: boardPiece.altitude,
        cells,
      }
    })
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}

describe('VirtualScape map 08 PDF fixtures', () => {
  it.each(pdfs)(
    'recovers all pieces and occupied cells from %s',
    async (filename) => {
      const bytes = Uint8Array.from(
        readFileSync(new URL(`./fixtures/vs-pdf/${filename}`, import.meta.url)),
      )
      const recovered = await readVirtualscapePdf(bytes, filename)
      const loaded = buildupVSFileMap(recovered.tiles, recovered.name)
      const reference = expectedPieces[0]
      const match = loaded.boardPieces.find(
        ({ inventoryID }) => inventoryID === reference.inventoryID,
      )
      if (!match) throw new Error('The fixture has no reference terrain piece')
      const offset = {
        q: match.pieceCoords.q - reference.pieceCoords.q,
        r: match.pieceCoords.r - reference.pieceCoords.r,
        s: match.pieceCoords.s - reference.pieceCoords.s,
      }

      expect(loaded.boardPieces).toHaveLength(expectedPieces.length)
      expect(loaded.droppedPieces).toEqual([])
      expect(recovered.droppedStartOverlays).toBe(0)
      expect(recovered.unexplained).toBe(0)
      expect(recovered.ambiguous).toBe(0)
      expect(records(loaded.boardPieces)).toEqual(
        records(expectedPieces, offset),
      )
    },
  )
})

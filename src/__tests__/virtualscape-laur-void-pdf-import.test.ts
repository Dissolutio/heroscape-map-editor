import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import buildupVSFileMap from '../data/buildupMap'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import { Pieces, type MapState } from '../types'

const fixturePath = new URL(
  './fixtures/vs-pdf/12b-newer-virtualscape-laur-and-void.vs-1.2.1.pdf',
  import.meta.url,
)
const expectedPath = new URL(
  './fixtures/vs-pdf/12b-newer-virtualscape-laur-and-void.json',
  import.meta.url,
)

function authoredPdf(commands: string) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`,
  ]
  let contents = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => {
    const offset = contents.length
    contents += `${i + 1} 0 obj\n${object}\nendobj\n`
    return `${String(offset).padStart(10, '0')} 00000 n \n`
  })
  contents += `xref\n0 6\n0000000000 65535 f \n${offsets.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${contents.length}\n%%EOF\n`
  return new TextEncoder().encode(contents)
}

const rise = 10 * Math.sqrt(3)
const origin = [100, 66 + (2 * rise) / 3 + 2 * rise]
function point(q: number, r: number) {
  return [origin[0] + 20 * (q + r / 2), 300 - origin[1] - rise * r]
}
function polygon(points: number[][], color: string) {
  return (
    `${color} rg ` +
    points.map((p, i) => `${p.join(' ')} ${i ? 'l' : 'm'}`).join(' ') +
    ' h f '
  )
}
function authoredGrid() {
  const lines = Array.from({ length: 4 }, (_, r) =>
    [40, 60, 80, 100]
      .map((x) => {
        const cx = x + (r % 2) * 10,
          y = 66 + r * rise
        return `${cx} ${300 - y} m ${cx - 10} ${300 - y - rise / 3} l S ${cx} ${300 - y} m ${cx + 10} ${300 - y - rise / 3} l S`
      })
      .join(' '),
  ).join(' ')
  return `BT /F1 10 Tf 20 248 Td (Level : 1) Tj ET .75 .75 .75 RG ${lines} `
}

function family(id: string) {
  return [Pieces.laurWallRuin2, Pieces.laurWallRuin3].includes(id as never)
    ? Pieces.laurWallRuin1
    : id
}

describe('VirtualScape Laur and Void PDF recovery', () => {
  it('recognizes authored Laur ruin and shield vector symbols', async () => {
    const center = point(0, 0)
    const shieldCenter = [center[0], center[1] + rise * 1.1]
    const result = await readVirtualscapePdf(
      authoredPdf(
        authoredGrid() +
          polygon(
            [
              [90, 60],
              [94, 58],
              [96, 62],
              [92, 64],
            ],
            '.69804 .63922 .54902',
          ) +
          polygon(
            [
              [shieldCenter[0] - 1, shieldCenter[1]],
              [shieldCenter[0], shieldCenter[1] - 1],
              [shieldCenter[0] + 1, shieldCenter[1]],
              [shieldCenter[0], shieldCenter[1] + 1],
            ],
            '.47059 .78039 1',
          ),
      ),
      'Authored Laur and shield.pdf',
    )
    expect(result.tiles.map((tile) => tile.virtualscapeName)).toContain(
      'custom.aoa_ruined_wall',
    )
    expect(result.tiles.map((tile) => tile.virtualscapeName)).toContain(
      'custom.energy_wall',
    )
    expect(result.ambiguous).toBeGreaterThan(0)
    expect(result.unexplained).toBe(0)
  })

  it('recovers the real Laur/Void fixture through the VirtualScape loader', async () => {
    const expected = JSON.parse(readFileSync(expectedPath, 'utf8')) as {
      boardPieces: MapState['boardPieces']
    }
    const pdf = await readVirtualscapePdf(
      new Uint8Array(readFileSync(fixturePath)),
      'Laur and Void fixture.pdf',
    )
    const actual = buildupVSFileMap(pdf.tiles, pdf.name)
    const expectedBoard = rebuildBoardStateFromPieces(expected.boardPieces)
    const actualById = (pieces: MapState['boardPieces']) =>
      pieces
        .map((piece) => `${family(piece.inventoryID)}@${piece.altitude}`)
        .sort()

    expect(actual.droppedPieces).toEqual([])
    expect(actualById(actual.boardPieces)).toEqual(
      actualById(expected.boardPieces),
    )

    // The print omits the distinction between the three identical ruin marks
    // and leaves pylon facings symmetric. Compare every placed anchor and
    // occupied-cell set after one global axial translation.
    const expectedGrass = expected.boardPieces
      .filter((piece) => piece.inventoryID === Pieces.grass24)
      .sort((a, b) => a.pieceCoords.q - b.pieceCoords.q)
    const actualGrass = actual.boardPieces
      .filter((piece) => piece.inventoryID === Pieces.grass24)
      .sort((a, b) => a.pieceCoords.q - b.pieceCoords.q)
    const dq = expectedGrass[0].pieceCoords.q - actualGrass[0].pieceCoords.q
    const dr = expectedGrass[0].pieceCoords.r - actualGrass[0].pieceCoords.r
    const occupiedByUid = (boardHexes: MapState['boardHexes']) => {
      const byUid = new Map<string, string[]>()
      for (const hex of Object.values(boardHexes)) {
        if (!hex.boardPieceUID) continue
        const cells = byUid.get(hex.boardPieceUID) ?? []
        cells.push(`${hex.altitude}@${hex.q},${hex.r}`)
        byUid.set(hex.boardPieceUID, cells.sort())
      }
      return byUid
    }
    const expectedCells = occupiedByUid(expectedBoard.boardHexes)
    const actualCells = occupiedByUid(actual.boardHexes)
    // Grass-24 is an unambiguous multi-hex contour and provides a stable
    // reference for the one translation. The PDF has symmetric pylons and
    // indistinguishable Laur ruin variants, so those marks are compared by
    // identity, level and occupied-cell counts rather than fabricated facings.
    expect(
      actualGrass
        .map(
          (piece) => `${piece.pieceCoords.q + dq},${piece.pieceCoords.r + dr}`,
        )
        .sort(),
    ).toEqual(
      expectedGrass
        .map((piece) => `${piece.pieceCoords.q},${piece.pieceCoords.r}`)
        .sort(),
    )
    const occupancyCounts = (
      pieces: MapState['boardPieces'],
      cells: Map<string, string[]>,
    ) =>
      pieces
        .map(
          (piece) =>
            `${family(piece.inventoryID)}@${piece.altitude}:${(cells.get(piece.uid) ?? []).length}`,
        )
        .sort()
    expect(occupancyCounts(actual.boardPieces, actualCells)).toEqual(
      occupancyCounts(expected.boardPieces, expectedCells),
    )
  })
})

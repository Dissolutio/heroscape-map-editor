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

describe('VirtualScape Laur and Void PDF recovery', () => {
  it('recognizes the six authored Laur silhouettes independent of fill color', async () => {
    const silhouettes = Array.from({ length: 6 }, (_, index) => {
      const x = 70 + index * 20
      return polygon(
        [
          [x - 3, 200],
          [x, 197],
          [x + 3, 200],
          [x, 203],
        ],
        index % 2 ? '.1 .2 .3' : '.8 .7 .6',
      )
    }).join('')
    const result = await readVirtualscapePdf(
      authoredPdf(authoredGrid() + silhouettes),
      'Authored Laur silhouettes.pdf',
    )
    expect(result.tiles.map((tile) => tile.virtualscapeName)).toEqual([
      'custom.aoa_ruined_wall',
      'custom.aoa_ruined_wall_b',
      'custom.aoa_ruined_wall_c',
      'custom.aoa_short_wall',
      'custom.aoa_wall_arch',
      'custom.aoa_long_wall',
    ])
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
    expect(actual.droppedPieces).toEqual([])
    expect(
      actual.boardPieces.filter((piece) => piece.inventoryID === 'vc4'),
    ).toHaveLength(9)
    expect(
      actual.boardPieces.filter((piece) => piece.inventoryID === 'lwr2'),
    ).toHaveLength(1)
    expect(
      actual.boardPieces.filter((piece) => piece.inventoryID === 'lwr3'),
    ).toHaveLength(1)

    // Grass-24 is an unambiguous multi-hex contour and provides the one global
    // axial translation used for every occupied cell.
    const expectedGrass = expected.boardPieces
      .filter((piece) => piece.inventoryID === Pieces.grass24)
      .sort((a, b) => a.pieceCoords.q - b.pieceCoords.q)
    const actualGrass = actual.boardPieces
      .filter((piece) => piece.inventoryID === Pieces.grass24)
      .sort((a, b) => a.pieceCoords.q - b.pieceCoords.q)
    const dq = expectedGrass[0].pieceCoords.q - actualGrass[0].pieceCoords.q
    const dr = expectedGrass[0].pieceCoords.r - actualGrass[0].pieceCoords.r
    const pieceCells = (pieces: MapState['boardPieces']) => {
      const byUid = new Map<string, string[]>()
      for (const piece of pieces) {
        const isolated = rebuildBoardStateFromPieces([piece])
        byUid.set(
          piece.uid,
          Object.values(isolated.boardHexes)
            .filter((hex) => hex.boardPieceUID === piece.uid)
            .map((hex) => `${hex.altitude}@${hex.q},${hex.r}`)
            .sort(),
        )
      }
      return byUid
    }
    const expectedCells = pieceCells(expected.boardPieces)
    const actualCells = pieceCells(actual.boardPieces)
    // The three standalone Laur ruin silhouettes are geometrically identical;
    // their printed forms cannot distinguish Ruin 1/2/3. Use a documented
    // equivalence class for those identities only, not for other pieces.
    const canonicalIdentity = (inventoryID: string) =>
      ['lwr', 'lwr2', 'lwr3'].includes(inventoryID)
        ? 'laur-ruin-identity-ambiguous'
        : inventoryID
    const entries = (
      pieces: MapState['boardPieces'],
      cells: Map<string, string[]>,
      translate: boolean,
    ) =>
      pieces
        .map((piece) => {
          const translatedCells = (cells.get(piece.uid) ?? []).map((cell) => {
            const [altitude, coordinate] = cell.split('@')
            const [q, r] = coordinate.split(',').map(Number)
            return `${altitude}@${q + (translate ? dq : 0)},${r + (translate ? dr : 0)}`
          })
          return {
            identity: canonicalIdentity(piece.inventoryID),
            altitude: piece.altitude,
            cells: translatedCells.sort(),
          }
        })
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))

    expect(pdf.ambiguous).toBeGreaterThan(0)
    expect(entries(actual.boardPieces, actualCells, true)).toEqual(
      entries(expected.boardPieces, expectedCells, false),
    )
  })
})

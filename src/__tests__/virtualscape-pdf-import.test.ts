import { describe, expect, it } from 'vitest'
import buildupVSFileMap, { trimVirtualscapeMap } from '../data/buildupMap'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import { Pieces } from '../types'

// A small authored PDF with the same vector grid, level label and fill ops as
// a native print. This keeps third-party community PDFs out of the test suite.
function pdf(commands: string) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 250 250] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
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

function nativePanel() {
  const rise = 10 * Math.sqrt(3)
  const junction = 66
  const pdfY = (y: number) => 250 - y
  const label = 'BT /F1 10 Tf 20 198 Td (Level : 1) Tj ET'
  const grid = Array.from({ length: 3 }, (_, row) =>
    [40, 60, 80]
      .map((x) => {
        const y = junction + row * rise
        const col = x + (row % 2) * 10
        return `${col} ${pdfY(y)} m ${col - 10} ${pdfY(y + rise / 3)} l S ${col} ${pdfY(y)} m ${col + 10} ${pdfY(y + rise / 3)} l S`
      })
      .join('\n'),
  ).join('\n')
  const centerY = junction + (2 * rise) / 3
  const hex = [
    [60, -2],
    [70, -1],
    [70, 1],
    [60, 2],
    [50, 1],
    [50, -1],
  ]
    .map(
      ([x, offset], i) =>
        `${x} ${pdfY(centerY + (offset * rise) / 3)} ${i ? 'l' : 'm'}`,
    )
    .join(' ')
  return `${label}\n.75 .75 .75 RG\n${grid}\n0 .62745 0 rg\n${hex} h f`
}

describe('VirtualScape vector PDF import', () => {
  it('recovers a centered terrain piece through the regular VirtualScape loader', async () => {
    const result = await readVirtualscapePdf(
      pdf(nativePanel()),
      'Local map.pdf',
    )
    expect(result.name).toBe('Local map')
    expect(result.tiles).toMatchObject([
      { type: 1001, posX: 1, posY: 0, posZ: 0 },
    ])
    expect(result.unexplained).toBe(0)
    const loaded = trimVirtualscapeMap(
      buildupVSFileMap(result.tiles, result.name),
    )
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces.map(({ inventoryID }) => inventoryID)).toEqual([
      Pieces.grass1,
    ])
  })

  it('rejects a PDF without VirtualScape panels', async () => {
    await expect(
      readVirtualscapePdf(
        pdf('BT /F1 12 Tf 20 190 Td (Hexoscape map) Tj ET'),
        'Hexoscape.pdf',
      ),
    ).rejects.toThrow('No VirtualScape vector build instructions')
  })

  it('rejects a lookalike level heading without a compatible grid', async () => {
    await expect(
      readVirtualscapePdf(
        pdf('BT /F1 12 Tf 20 190 Td (Level : 1) Tj ET'),
        'Scanned map.pdf',
      ),
    ).rejects.toThrow('Could not read the hex grid')
  })
})

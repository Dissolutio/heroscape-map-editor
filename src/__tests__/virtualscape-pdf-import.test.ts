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

// Join the outside edges of adjacent authored hexes into one piece contour.
// The staggered 3+4 and 4+5 rows are distinct from grass seven-hex clusters.
function castleWalkPanel(size: number, rotation: number) {
  const rise = 10 * Math.sqrt(3)
  const cells = Array.from({ length: size }, (_, i) => [
    Math.floor(i / 2),
    i % 2,
  ])
  for (let turn = 0; turn < rotation; turn++) {
    for (const cell of cells) [cell[0], cell[1]] = [-cell[1], cell[0] + cell[1]]
  }
  const first = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  const origin = [...first]
  for (const cell of cells) {
    cell[0] -= origin[0]
    cell[1] -= origin[1]
  }
  const edges = new Map<string, [number[], number[]]>()
  const key = (p: number[]) => p.join(',')
  for (const [q, r] of cells) {
    const x = q * 2 + r
    const y = r * 3
    const points = [
      [x, y - 2],
      [x + 1, y - 1],
      [x + 1, y + 1],
      [x, y + 2],
      [x - 1, y + 1],
      [x - 1, y - 1],
    ]
    points.forEach((a, i) => {
      const b = points[(i + 1) % 6]
      const reverse = [key(b), key(a)].join('|')
      if (edges.has(reverse)) edges.delete(reverse)
      else edges.set([key(a), key(b)].join('|'), [a, b])
    })
  }
  const boundary = []
  let point = [...edges.values()][0][0]
  while (edges.size) {
    const next = [...edges.entries()].find(([, [a]]) => key(a) === key(point))
    if (!next) throw new Error('Disconnected test contour')
    boundary.push(point)
    point = next[1][1]
    edges.delete(next[0])
  }
  const polygon = boundary
    .map(
      ([x, y], i) =>
        `${60 + x * 10} ${250 - (66 + (2 * rise) / 3 + (y * rise) / 3)} ${i ? 'l' : 'm'}`,
    )
    .join(' ')
  return (
    nativePanel().split('0 .62745 0 rg')[0] +
    ` .70588 .70588 .70588 rg ${polygon} h f`
  )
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

  it('recovers white snow contours instead of discarding them as background', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        nativePanel().replace(
          '0 .62745 0 rg',
          '0 0 0 rg 48 157 24 29 re f 1 1 1 rg',
        ),
      ),
      'Snow.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 9001, posX: 1, posY: 0, posZ: 0 },
    ])
    expect(result.unexplained).toBe(0)
  })

  it('ignores texture fragments painted inside a recovered terrain contour', async () => {
    const result = await readVirtualscapePdf(
      pdf(`${nativePanel()}\n.1 .3 .7 rg 56 169 3 3 re f`),
      'Texture.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
  })

  it('recovers a standalone black shadow hex without duplicating terrain borders', async () => {
    const result = await readVirtualscapePdf(
      pdf(nativePanel().replace('0 .62745 0 rg', '0 0 0 rg')),
      'Shadow.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 25001 }])
    expect(result.unexplained).toBe(0)
  })

  it('distinguishes dungeon texture from concrete on the same grey base', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        nativePanel().replace('0 .62745 0 rg', '.8627 .8627 .8627 rg') +
          '\n.0392 .0392 .0392 rg 56 169 3 3 re f',
      ),
      'Dungeon.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 26001 }])
    expect(result.unexplained).toBe(0)
  })

  it('ignores white holes in faded terrain without a current black outline', async () => {
    const result = await readVirtualscapePdf(
      pdf(`${nativePanel()}\n1 1 1 rg 90 157 20 25 re f`),
      'Faded.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.tiles[0].type).toBe(1001)
  })

  it('ignores small faded texture marks outside current terrain pieces', async () => {
    const decorations = Array.from(
      { length: 30 },
      (_, i) =>
        ` .89 .94 .99 rg ${100 + (i % 10) * 4} ${170 + Math.floor(i / 10) * 4} 1 1 re f`,
    ).join(' ')
    const result = await readVirtualscapePdf(
      pdf(nativePanel() + decorations),
      'Faded texture.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
  })

  it('recognizes the single castle walk without confusing it with rock', async () => {
    const result = await readVirtualscapePdf(
      pdf(nativePanel().replace('0 .62745 0 rg', '.70588 .70588 .70588 rg')),
      'Castle walk.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 16001 }])
    expect(result.unexplained).toBe(0)
  })

  it.each([7, 9])(
    'preserves the single %i-hex castle walk piece at every rotation',
    async (size) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const result = await readVirtualscapePdf(
          pdf(castleWalkPanel(size, rotation)),
          'Castle walk.pdf',
        )
        expect(result.tiles).toMatchObject([{ type: 16000 + size, rotation }])
        expect(result.unexplained).toBe(0)
        const loaded = buildupVSFileMap(result.tiles, result.name)
        expect(loaded.droppedPieces).toEqual([])
        expect(loaded.boardPieces).toHaveLength(1)
      }
    },
  )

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

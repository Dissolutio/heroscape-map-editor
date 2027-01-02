import { describe, expect, it } from 'vitest'
import buildupVSFileMap, { trimVirtualscapeMap } from '../data/buildupMap'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import { Pieces } from '../types'
import templateCoords from '../data/rotationTransforms'
import { piecesSoFar } from '../data/pieces'

// A small authored PDF with the same vector grid, level label and fill ops as
// a native print. This keeps third-party community PDFs out of the test suite.
function pdf(commands: string, width = 250) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} 250] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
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

function startCircle(q: number, r: number, color: string, xOffset = 140) {
  const rise = 10 * Math.sqrt(3)
  const x = xOffset + 20 * (q + r / 2)
  const y = 66 + (2 * rise) / 3 + rise * r
  const radius = 4
  const control = radius * 1.1
  const pdfY = (value: number) => 250 - value
  return `${color} rg ${x - radius} ${pdfY(y)} m ${x - radius} ${pdfY(y - control)} ${x - control} ${pdfY(y - radius)} ${x} ${pdfY(y - radius)} c ${x + control} ${pdfY(y - radius)} ${x + radius} ${pdfY(y - control)} ${x + radius} ${pdfY(y)} c ${x + radius} ${pdfY(y + control)} ${x + control} ${pdfY(y + radius)} ${x} ${pdfY(y + radius)} c ${x - control} ${pdfY(y + radius)} ${x - radius} ${pdfY(y + control)} ${x - radius} ${pdfY(y)} c h f`
}

function startPanel(overlays: string, xOffset = 140) {
  const rise = 10 * Math.sqrt(3)
  const grid = Array.from({ length: 3 }, (_, r) =>
    [xOffset, xOffset + 20, xOffset + 40]
      .map((x) => {
        const cx = x + (r % 2) * 10
        const y = 66 + r * rise
        return `${cx} ${250 - y} m ${cx - 10} ${250 - y - rise / 3} l S ${cx} ${250 - y} m ${cx + 10} ${250 - y - rise / 3} l S`
      })
      .join(' '),
  ).join(' ')
  const y = 66 + (2 * rise) / 3
  return `BT /F1 10 Tf ${xOffset - 15} 198 Td (Start) Tj ET .75 .75 .75 RG ${grid} ${overlays} BT /F1 8 Tf ${xOffset + 37} ${250 - y} Td (?) Tj ET`
}

// Join the outside edges of adjacent authored hexes into one piece contour.
function piecePanel(
  input: number[][],
  rotation: number,
  color: string,
  label = '',
) {
  const rise = 10 * Math.sqrt(3)
  const cells = input.map((cell) => [...cell])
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
    `${color} rg ${polygon} h f BT /F1 8 Tf 55 170 Td (${label}) Tj ET`
  )
}

// Staggered 3+4 and 4+5 rows differ from grass seven-hex clusters.
function castleWalkPanel(size: number, rotation: number) {
  return piecePanel(
    Array.from({ length: size }, (_, i) => [Math.floor(i / 2), i % 2]),
    rotation,
    '.70588 .70588 .70588',
  )
}

// Authored narrow ruin bands. Rotate them in physical page coordinates,
// then move the top-left support cell back to a fixed HSC anchor (3, 2).
function ruinDrawing(size: number, rotation: number, anchor = [2, 2]) {
  const outer =
    size === 2
      ? [
          [1.5, 1 / 3],
          [1, 2 / 3],
          [0.5, 1 / 3],
          [0, 2 / 3],
          [-0.5, 1 / 3],
          [-0.5, -1 / 3],
        ]
      : [
          [2.5, 1 / 3],
          [2, 2 / 3],
          [1.5, 1 / 3],
          [1, 2 / 3],
          [0.5, 1 / 3],
          [0, 2 / 3],
          [-0.5, 1 / 3],
          [-0.5, -1 / 3],
        ]
  const inner =
    size === 2
      ? [
          [-0.33, -1 / 3],
          [-0.33, 0.23],
          [0, 0.5],
          [0.5, 0.17],
          [1, 0.5],
          [1.42, 0.2],
        ]
      : [
          [-0.33, -1 / 3],
          [-0.33, 0.23],
          [0, 0.5],
          [0.5, 0.17],
          [1, 0.5],
          [1.5, 0.17],
          [2, 0.5],
          [2.42, 0.2],
        ]
  return rotateDrawing([...outer, ...inner], size, rotation, anchor)
}

function rotateDrawing(
  points: number[][],
  size: number,
  rotation: number,
  anchor = [2, 2],
) {
  const rise = 10 * Math.sqrt(3)
  const angle = (rotation * Math.PI) / 3
  const [q, r] = [
    [0, 0],
    [0, 0],
    [0, 0],
    [size - 1, 0],
    [0, size - 1],
    [1 - size, size - 1],
  ][rotation]
  return points.map(([u, v]) => {
    const x = 20 * u * Math.cos(angle) - rise * v * Math.sin(angle)
    const y = 20 * u * Math.sin(angle) + rise * v * Math.cos(angle)
    return [
      40 + 20 * (anchor[0] + anchor[1] / 2 + q + r / 2) + x,
      250 - (66 + (2 * rise) / 3 + rise * (anchor[1] + r) + y),
    ]
  })
}

function stoneWallDrawing(rotation: number, anchor = [2, 2]) {
  return rotateDrawing(
    [
      [-0.5, 0],
      [-0.5, 1 / 3],
      [0, 2 / 3],
      [0.5, 1 / 3],
      [1, 2 / 3],
      [1.5, 1 / 3],
      [2, 2 / 3],
      [2.5, 1 / 3],
      [3, 2 / 3],
      [3.5, 1 / 3],
      [3.5, 0],
    ],
    4,
    rotation,
    anchor,
  )
}

function ruinPath(points: number[][], color = '.63137 0 0') {
  return (
    `${color} rg ` +
    points.map(([x, y], i) => `${x} ${y} ${i ? 'l' : 'm'}`).join(' ') +
    ' h f'
  )
}

describe('VirtualScape vector PDF import', () => {
  it('places a Start zone on an empty table hex at altitude zero', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        `${nativePanel()} ${startPanel(startCircle(3, 1, '1 0 0', 280), 280)}`,
        400,
      ),
      'Table start zone.pdf',
    )
    const zones = buildupVSFileMap(
      result.tiles,
      result.name,
    ).boardPieces.filter(({ inventoryID }) => inventoryID === Pieces.startZone1)
    expect(zones).toMatchObject([{ pieceCoords: { q: 3, r: 1 }, altitude: 0 }])
  })

  it('places Start zones across the full 24-hex footprint at its level', async () => {
    const cells = templateCoords({
      clickedHex: { q: 0, r: 0, s: 0 },
      rotation: 0,
      template: '24',
      isVsTile: false,
    }).map(({ q, r }) => [q + 1, r] as [number, number])
    const startCells = [cells[0], cells[12], cells[cells.length - 1]]
    const colors = ['1 0 0', '0 1 0', '0 0 1']
    const overlays = startCells
      .map(([q, r], index) => startCircle(q, r, colors[index], 280))
      .join(' ')
    const result = await readVirtualscapePdf(
      pdf(
        `${piecePanel(cells, 0, '0 .62745 0')} ${startPanel(overlays, 280)}`,
        400,
      ),
      '24-hex start zones.pdf',
    )
    const zones = buildupVSFileMap(
      result.tiles,
      result.name,
    ).boardPieces.filter(({ inventoryID }) => inventoryID.startsWith('z'))
    expect(zones).toHaveLength(startCells.length)
    expect(
      zones.map(({ pieceCoords, altitude }) => ({
        q: pieceCoords.q,
        r: pieceCoords.r,
        altitude,
      })),
    ).toEqual(
      startCells
        .map(([q, r]) => ({ q, r, altitude: 1 }))
        .sort((a, b) => a.r - b.r || a.q - b.q),
    )
  })

  it('places a Start zone on a two-level land stack at the top surface', async () => {
    const base = piecePanel([[0, 0]], 0, '0 .62745 0')
    const upper = base.replace('Level : 1', 'Level : 2')
    const result = await readVirtualscapePdf(
      pdf(
        `${base} q 1 0 0 1 250 0 cm ${upper} Q ${startPanel(
          startCircle(1, 0, '1 0 0', 540),
          540,
        )}`,
        700,
      ),
      'Stacked land start zone.pdf',
    )
    const zones = buildupVSFileMap(
      result.tiles,
      result.name,
    ).boardPieces.filter(({ inventoryID }) => inventoryID === Pieces.startZone1)
    expect(zones).toMatchObject([{ pieceCoords: { q: 1, r: 0 }, altitude: 2 }])
  })

  it('keeps Start-page glyph marks out and warns when overlays share a hex', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        `${nativePanel()} ${startPanel(
          `${startCircle(1, 0, '1 0 0')} ${startCircle(1, 0, '0 1 0')} ${startCircle(2, 0, '.25098 0 0')} ${startCircle(2, 0, '0 0 0')} BT /F1 8 Tf 177 ${250 - (66 + (2 * 10 * Math.sqrt(3)) / 3)} Td (1) Tj ET`,
        )}`,
      ),
      'Start overlays.pdf',
    )
    expect(result.tiles.filter(({ type }) => type === 15001)).toHaveLength(1)
    expect(
      result.tiles.filter(({ type }) => type >= 14000 && type < 15000),
    ).toHaveLength(0)
    expect(result.tiles.filter(({ type }) => type === 15101)).toHaveLength(1)
    expect(result.droppedStartOverlays).toBe(1)
    const loaded = buildupVSFileMap(result.tiles, result.name)
    expect(
      loaded.boardPieces.map(({ inventoryID, altitude }) => ({
        inventoryID,
        altitude,
      })),
    ).toContainEqual({ inventoryID: Pieces.startZone1, altitude: 1 })
    expect(loaded.hexMap.objectiveMarkers).toMatchObject([
      {
        anchor: { q: 2, r: 0, altitude: 0 },
        content: { kind: 'number', value: 1 },
      },
    ])
  })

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

  it.each([
    ['1 0', 10011],
    ['1 1', 10012],
    ['1 2', 10013],
  ] as const)('reads split evergreen height %s', async (label, type) => {
    const result = await readVirtualscapePdf(
      pdf(piecePanel([[0, 0]], 0, '0 .32941 0', label)),
      'Tree.pdf',
    )
    expect(result.tiles).toMatchObject([{ type, posZ: 0 }])
    expect(result.unexplained).toBe(0)
  })

  it.each([
    ['14', 24014],
    ['15', 24015],
    ['16', 24016],
  ] as const)('distinguishes palm height %s', async (label, type) => {
    const result = await readVirtualscapePdf(
      pdf(piecePanel([[0, 0]], 0, '.47059 1 .47059', label)),
      'Palm.pdf',
    )
    expect(result.tiles).toMatchObject([{ type }])
    expect(result.unexplained).toBe(0)
  })

  it.each([
    [13001, [[0, 0]], '.69804 .69804 1', '7'],
    [
      13003,
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      '.69804 .69804 1',
      '5',
    ],
    [
      13004,
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      '.69804 .69804 1',
      '7',
    ],
    [
      13006,
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ],
      '.69804 .69804 1',
      '9',
    ],
    [
      10004,
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      '.32941 0 0',
      '15',
    ],
    [
      23006,
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ],
      '.74902 .47059 .25098',
      '17',
    ],
    [27001, [[0, 0]], '.69804 .69804 .69804', '7'],
    [24002, [[0, 0]], '1 1 0', '9'],
  ] as const)(
    'recovers object %i footprints in all six rotations',
    async (type, footprint, color, label) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const result = await readVirtualscapePdf(
          pdf(
            piecePanel(
              footprint.map((c) => [...c]),
              rotation,
              color,
              label,
            ),
          ),
          'Objects.pdf',
        )
        expect(result.tiles).toHaveLength(1)
        expect(result.tiles[0]).toMatchObject({ type, posZ: 0 })
        expect(result.unexplained).toBe(0)
        const loaded = buildupVSFileMap(result.tiles, result.name)
        expect(loaded.droppedPieces).toEqual([])
        const piece = loaded.boardPieces[0]
        const actual = templateCoords({
          clickedHex: piece.pieceCoords,
          rotation: piece.rotation,
          template: piecesSoFar[piece.inventoryID].template,
          isVsTile: false,
        }).map(({ q, r }) => [q, r])
        const expected: number[][] = footprint.map((c) => [...c])
        for (let turn = 0; turn < rotation; turn++)
          for (const cell of expected)
            [cell[0], cell[1]] = [-cell[1], cell[0] + cell[1]]
        const normalize = (cells: number[][]) => {
          const q = Math.min(...cells.map((c) => c[0]))
          const r = Math.min(...cells.map((c) => c[1]))
          return cells.map((c) => [c[0] - q, c[1] - r].join(',')).sort()
        }
        expect(normalize(actual)).toEqual(normalize(expected))
      }
    },
  )

  it('keeps unnumbered ice and castle walk distinct from glaciers and outcrops', async () => {
    for (const [color, type] of [
      ['.69804 .69804 1', 5001],
      ['.69804 .69804 .69804', 16001],
    ] as const) {
      const result = await readVirtualscapePdf(
        pdf(piecePanel([[0, 0]], 0, color)),
        'Terrain.pdf',
      )
      expect(result.tiles).toMatchObject([{ type }])
    }
  })

  it('ignores a green trunk circle inside a four-hex tree', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        piecePanel(
          [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
          ],
          0,
          '.32941 0 0',
          '15',
        ) +
          ' 0 .32941 0 rg 66 169 m 66 170.1 65.1 171 64 171 c 62.9 171 62 170.1 62 169 c 62 167.9 62.9 167 64 167 c 65.1 167 66 167.9 66 169 c h f',
      ),
      'Tree.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 10004 }])
    expect(result.unexplained).toBe(0)
  })

  it('uses the build level for elevated objects and ignores faded footprints', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        piecePanel([[0, 0]], 0, '0 .32941 0', '10').replace(
          'Level : 1',
          'Level : 2',
        ) + ' .4 .59765 .4 rg 110 170 m 120 180 l 130 170 l 120 160 l h f',
      ),
      'Elevated tree.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 10011, posZ: 1 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
  })

  it.each(
    [0, 1, 2, 3, 4, 5].flatMap((rotation) =>
      [false, true].map((textured) => ({ rotation, textured })),
    ),
  )(
    'recovers warehouse footprint at facing $rotation with texture=$textured; only a marked (1.2+) print flags the variant',
    async ({ rotation, textured }) => {
      const footprint = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ]
      const texture = textured ? ' .3098 .3098 .3098 rg 56 169 8 8 re f' : ''
      const result = await readVirtualscapePdf(
        pdf(piecePanel(footprint, rotation, '.85882 .85882 .85882') + texture),
        'Unlabelled map.pdf',
      )
      expect(result.tiles).toMatchObject([
        { type: 11006, rotation, posX: 1, posY: 0, posZ: 0 },
      ])
      expect(result.tiles).toHaveLength(1)
      // Old VirtualScape prints its only Marvel ruin (intact) plain; 1.2+
      // marks the print and has four variants with this footprint.
      expect(result.ambiguous).toBe(textured ? 1 : 0)
      expect(result.unexplained).toBe(0)
      if (textured)
        expect(result.notes).toContain(
          'Check the ruin variant and whether a bare concrete base was intended',
        )
      else expect(result.notes).not.toContain('Warehouse ruins')
      const loaded = buildupVSFileMap(result.tiles, result.name)
      expect(loaded.droppedPieces).toEqual([])
      expect(loaded.boardPieces).toHaveLength(2)
      expect(loaded.boardPieces).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            inventoryID: Pieces.concrete6,
            rotation,
            altitude: 0,
          }),
          expect.objectContaining({
            inventoryID: Pieces.marvel,
            rotation,
            altitude: 1,
          }),
        ]),
      )
      const expected = footprint.map((c) => [...c])
      for (let turn = 0; turn < rotation; turn++)
        for (const cell of expected)
          [cell[0], cell[1]] = [-cell[1], cell[0] + cell[1]]
      const normalize = (cells: number[][]) => {
        const q = Math.min(...cells.map((c) => c[0]))
        const r = Math.min(...cells.map((c) => c[1]))
        return cells.map((c) => [c[0] - q, c[1] - r].join(',')).sort()
      }
      for (const piece of loaded.boardPieces) {
        const cells = templateCoords({
          clickedHex: piece.pieceCoords,
          rotation: piece.rotation,
          template: piecesSoFar[piece.inventoryID].template,
          isVsTile: false,
        }).map(({ q, r }) => [q, r])
        expect(normalize(cells)).toEqual(normalize(expected))
      }
    },
  )

  it('keeps elevated warehouse bases and upper ruins one level apart', async () => {
    const panel = piecePanel(
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ],
      0,
      '.85882 .85882 .85882',
    ).replace('Level : 1', 'Level : 3')
    const result = await readVirtualscapePdf(
      pdf(panel),
      'Elevated warehouse.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 11006, posZ: 2 }])
    const loaded = buildupVSFileMap(result.tiles, result.name)
    expect(loaded.boardPieces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ inventoryID: Pieces.concrete6, altitude: 2 }),
        expect.objectContaining({ inventoryID: Pieces.marvel, altitude: 3 }),
      ]),
    )
    expect(loaded.boardPieces).toHaveLength(2)
  })

  it('ignores faded warehouse footprints without adding a variant warning', async () => {
    const faded = piecePanel(
      [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ],
      0,
      '.91765 .91765 .91765',
    ).split(' rg ')[1]
    const result = await readVirtualscapePdf(
      pdf(nativePanel() + ' .91765 .91765 .91765 rg ' + faded),
      'Faded warehouse.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 1001 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.ambiguous).toBe(0)
    expect(result.unexplained).toBe(0)
    expect(result.notes).not.toContain('Warehouse ruins')
  })

  it.each([
    { cells: [[0, 0]], type: 21001 },
    {
      cells: [
        [0, 0],
        [1, 0],
      ],
      type: 21002,
    },
    {
      cells: [
        [0, 0],
        [1, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
        [-1, 2],
        [0, 2],
      ],
      type: 21007,
    },
  ])(
    'keeps ordinary concrete $type distinct from warehouse footprints',
    async ({ cells, type }) => {
      const result = await readVirtualscapePdf(
        pdf(piecePanel(cells, 0, '.85882 .85882 .85882')),
        'Concrete.pdf',
      )
      expect(result.tiles).toMatchObject([{ type }])
      expect(result.tiles).toHaveLength(1)
      expect(result.notes).not.toContain('Warehouse ruins')
    },
  )

  it('rejects an unsupported six-hex concrete shape instead of adding a warehouse ruin', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ]
    await expect(
      readVirtualscapePdf(
        pdf(piecePanel(cells, 0, '.85882 .85882 .85882')),
        'Other six.pdf',
      ),
    ).rejects.toThrow(
      'This PDF does not contain a supported VirtualScape vector map',
    )
  })

  it.each(
    [2, 3].flatMap((size) =>
      Array.from({ length: 6 }, (_, rotation) => [size, rotation]),
    ),
  )(
    'recovers the %i-hex ruin at facing %i from its edge band',
    async (size, rotation) => {
      const result = await readVirtualscapePdf(
        pdf(
          nativePanel().split('0 .62745 0 rg')[0] +
            ruinPath(ruinDrawing(size, rotation)),
        ),
        'Ruins.pdf',
      )
      expect(result.tiles).toMatchObject([
        { type: 11000 + size, rotation, posX: 3, posY: 2, posZ: 0 },
      ])
      expect(result.tiles).toHaveLength(1)
      expect(result.unexplained).toBe(0)
      expect(result.ambiguous).toBe(0)
      const loaded = buildupVSFileMap(result.tiles, result.name)
      expect(loaded.droppedPieces).toEqual([])
      expect(loaded.boardPieces).toHaveLength(1)
      expect(loaded.boardPieces[0]).toMatchObject({
        inventoryID: size === 2 ? Pieces.ruins2 : Pieces.ruins3,
        rotation,
      })
    },
  )

  it.each([2, 3])(
    'keeps %i-hex ruin facings through reversed and cyclic PDF paths',
    async (size) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const original = ruinDrawing(size, rotation)
        const points = [...original.slice(4), ...original.slice(0, 4)].reverse()
        points.push(points[0])
        const result = await readVirtualscapePdf(
          pdf(nativePanel().split('0 .62745 0 rg')[0] + ruinPath(points)),
          'Ruins.pdf',
        )
        expect(result.tiles).toMatchObject([
          { type: 11000 + size, rotation, posX: 3, posY: 2 },
        ])
        expect(result.unexplained).toBe(0)
      }
    },
  )

  it.each([2, 3])(
    'allows the beveled end cap of a %i-hex ruin beyond its outer edge',
    async (size) => {
      const points = ruinDrawing(size, 4)
      const left = Math.min(...points.slice(0, size * 2 + 2).map((p) => p[0]))
      points[points.length - 1][0] = left - 2
      const result = await readVirtualscapePdf(
        pdf(nativePanel().split('0 .62745 0 rg')[0] + ruinPath(points)),
        'Beveled ruin.pdf',
      )
      expect(result.tiles).toMatchObject([
        { type: 11000 + size, rotation: 4, posX: 3, posY: 2 },
      ])
      expect(result.unexplained).toBe(0)
    },
  )

  it('preserves elevated ruins through rounded coordinates and distorted print scaling', async () => {
    const points = ruinDrawing(3, 4).map((p) =>
      p.map((v) => Math.round(v * 10) / 10),
    )
    const panel = nativePanel()
      .split('0 .62745 0 rg')[0]
      .replace('Level : 1', 'Level : 4')
    const result = await readVirtualscapePdf(
      pdf('q 1.1 0 0 .92 5 8 cm ' + panel + ruinPath(points) + ' Q'),
      'Elevated ruin.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 11003, rotation: 4, posX: 3, posY: 2, posZ: 3 },
    ])
    expect(result.unexplained).toBe(0)
  })

  it('ignores faded ruins and reports an unrecognized current ruin-colored shape', async () => {
    const faded = ruinPath(ruinDrawing(2, 0), '.77882 .4 .4')
    const unknown = ruinPath([
      [130, 140],
      [150, 140],
      [150, 145],
      [130, 145],
    ])
    const result = await readVirtualscapePdf(
      pdf(nativePanel() + faded + unknown),
      'Faded ruins.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 1001 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(1)
  })

  it('imports recognized tiles when many shapes are unexplained', async () => {
    const unknownShapes = Array.from({ length: 13 }, (_, index) => {
      const x = 130 + (index % 4) * 25
      const y = 140 + Math.floor(index / 4) * 10
      return ruinPath([
        [x, y],
        [x + 20, y],
        [x + 20, y + 5],
        [x + 10, y + 5],
        [x, y + 5],
      ])
    }).join(' ')
    const result = await readVirtualscapePdf(
      pdf(nativePanel() + unknownShapes),
      'Many unknown shapes.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 1001 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(13)
    expect(result.notes).toContain(
      '13 shapes in the PDF were not recognized and were left out. Check the map against the original. (Levels: 1.)',
    )
  })

  it('reports a ruin-colored polygon with a matching outer edge but no narrow band', async () => {
    const points = ruinDrawing(2, 0)
    for (let i = 6; i < points.length; i++) points[i][1] += 20
    const result = await readVirtualscapePdf(
      pdf(nativePanel() + ruinPath(points)),
      'Unrecognized shape.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 1001 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(1)
  })

  it('preserves separate ruin contours on the same level', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        nativePanel().split('0 .62745 0 rg')[0] +
          ruinPath(ruinDrawing(2, 0)) +
          ruinPath(ruinDrawing(2, 3, [6, 2])),
      ),
      'Two ruins.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 11002, rotation: 0, posX: 3, posY: 2 },
      { type: 11002, rotation: 3, posX: 7, posY: 2 },
    ])
    expect(result.unexplained).toBe(0)
  })

  it.each([0, 1, 2, 3, 4, 5])(
    'recovers stone-wall facing %i instead of asphalt',
    async (rotation) => {
      const result = await readVirtualscapePdf(
        pdf(
          nativePanel().split('0 .62745 0 rg')[0] +
            ruinPath(stoneWallDrawing(rotation), '.47059 .47059 .47059'),
        ),
        'Stone wall.pdf',
      )
      expect(result.tiles).toHaveLength(1)
      expect(result.tiles).toMatchObject([
        { type: 12004, rotation, posX: 3, posY: 2, posZ: 0 },
      ])
      expect(result.unexplained).toBe(0)
      expect(result.ambiguous).toBe(0)
      const loaded = buildupVSFileMap(result.tiles, result.name)
      expect(loaded.droppedPieces).toEqual([])
      expect(loaded.boardPieces).toHaveLength(1)
      expect(loaded.boardPieces[0]).toMatchObject({
        inventoryID: Pieces.roadWall,
        rotation,
      })
    },
  )

  it.each([0, 1, 2, 3, 4, 5])(
    'keeps stone-wall facing %i through reordered and closed PDF paths',
    async (rotation) => {
      const original = stoneWallDrawing(rotation)
      const points = [...original.slice(3), ...original.slice(0, 3)].reverse()
      points.push(points[0])
      const result = await readVirtualscapePdf(
        pdf(
          nativePanel().split('0 .62745 0 rg')[0] +
            ruinPath(points, '.47059 .47059 .47059'),
        ),
        'Stone wall.pdf',
      )
      expect(result.tiles).toMatchObject([
        { type: 12004, rotation, posX: 3, posY: 2 },
      ])
      expect(result.tiles).toHaveLength(1)
      expect(result.unexplained).toBe(0)
    },
  )

  it('preserves elevated stone walls through rounding and stretched printing', async () => {
    const points = stoneWallDrawing(5).map((p) =>
      p.map((v) => Math.round(v * 10) / 10),
    )
    const panel = nativePanel()
      .split('0 .62745 0 rg')[0]
      .replace('Level : 1', 'Level : 3')
    const result = await readVirtualscapePdf(
      pdf(
        'q 1.1 0 0 .92 5 8 cm ' +
          panel +
          ruinPath(points, '.47059 .47059 .47059') +
          ' Q',
      ),
      'Elevated wall.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 12004, rotation: 5, posX: 3, posY: 2, posZ: 2 },
    ])
    expect(result.unexplained).toBe(0)
  })

  it('ignores faded stone walls under current grass', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        nativePanel() + ruinPath(stoneWallDrawing(0), '.68235 .68235 .68235'),
      ),
      'Faded wall.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 1001 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
  })

  it.each([1, 2])(
    'keeps %i-hex asphalt distinct from stone walls',
    async (size) => {
      const cells = Array.from({ length: size }, (_, i) => [i, 0])
      const commands = piecePanel(cells, 0, '.47059 .47059 .47059')
      // Repeating the first vertex gives a two-hex asphalt 11 points too.
      const first = commands.match(/rg ([\d.]+) ([\d.]+) m/)
      expect(first).not.toBeNull()
      const closed = commands.replace(
        ' h f',
        ` ${first?.[1]} ${first?.[2]} l h f`,
      )
      const result = await readVirtualscapePdf(pdf(closed), 'Asphalt.pdf')
      expect(result.tiles).toMatchObject([{ type: 22000 + cells.length }])
      expect(result.tiles).toHaveLength(1)
      expect(result.unexplained).toBe(0)
    },
  )

  it('rejects an incomplete stone-wall silhouette instead of guessing a wall', async () => {
    const points = stoneWallDrawing(0).slice(0, -1)
    await expect(
      readVirtualscapePdf(
        pdf(
          nativePanel().split('0 .62745 0 rg')[0] +
            ruinPath(points, '.47059 .47059 .47059'),
        ),
        'Incomplete wall.pdf',
      ),
    ).rejects.toThrow(
      'This PDF does not contain a supported VirtualScape vector map',
    )
  })

  it('keeps separate stone-wall contours on the same level', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        nativePanel().split('0 .62745 0 rg')[0] +
          ruinPath(stoneWallDrawing(0), '.47059 .47059 .47059') +
          ruinPath(stoneWallDrawing(3, [7, 2]), '.47059 .47059 .47059'),
      ),
      'Two walls.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 12004, rotation: 0, posX: 3, posY: 2 },
      { type: 12004, rotation: 3, posX: 8, posY: 2 },
    ])
    expect(result.tiles).toHaveLength(2)
    expect(result.unexplained).toBe(0)
  })

  it.each([7, 9])(
    'keeps castle roof %i distinct from outcrops despite underlying numbers',
    async (size) => {
      const result = await readVirtualscapePdf(
        pdf(`${castleWalkPanel(size, 0)} BT /F1 8 Tf 57 170 Td (9) Tj ET`),
        'Castle roof.pdf',
      )
      expect(result.tiles).toMatchObject([{ type: 16000 + size }])
      expect(result.tiles).toHaveLength(1)
      expect(result.unexplained).toBe(0)
    },
  )

  it.each([
    { name: 'measured faded lava', shade: 214, types: [1001], unexplained: 0 },
    { name: 'computed faded lava', shade: 217, types: [1001], unexplained: 0 },
    { name: 'current lava', shade: 64, types: [1001, 6001], unexplained: 0 },
    { name: 'an unknown red fill', shade: 200, types: [1001], unexplained: 1 },
  ])(
    'handles $name without losing current terrain',
    async ({ shade, types, unexplained }) => {
      const hex = nativePanel().split('0 .62745 0 rg')[1]
      const commands = `${nativePanel().replace('Level : 1', 'Level : 3')} q 1 0 0 1 40 0 cm 1 ${shade / 255} ${shade / 255} rg ${hex} Q`
      const result = await readVirtualscapePdf(pdf(commands), 'Upper level.pdf')
      expect(result.tiles.map((tile) => tile.type)).toEqual(types)
      expect(result.tiles.every((tile) => tile.posZ === 2)).toBe(true)
      expect(result.unexplained).toBe(unexplained)
    },
  )

  it.each([0, 1, 2, 3, 4, 5])(
    'recovers glacier-three facing %i from its 5/9/7 heights',
    async (rotation) => {
      const heights = [
        [0, 0, 5],
        [1, 0, 9],
        [0, 1, 7],
      ]
      for (let turn = 0; turn < rotation; turn++)
        for (const p of heights) [p[0], p[1]] = [-p[1], p[0] + p[1]]
      const first = [...heights].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
      const q0 = first[0],
        r0 = first[1]
      const labels = heights
        .map(([q, r, height]) => {
          const x = 60 + 20 * (q - q0 + (r - r0) / 2)
          const y =
            66 + (2 * 10 * Math.sqrt(3)) / 3 + 10 * Math.sqrt(3) * (r - r0)
          return `BT /F1 8 Tf ${x - 2} ${250 - y - 2} Td (${height}) Tj ET`
        })
        .join(' ')
      const result = await readVirtualscapePdf(
        pdf(
          piecePanel(
            [
              [0, 0],
              [1, 0],
              [0, 1],
            ],
            rotation,
            '.69804 .69804 1',
          ) + labels,
        ),
        'Glacier heights.pdf',
      )
      expect(result.tiles).toMatchObject([{ type: 13003, rotation }])
      expect(result.tiles).toHaveLength(1)
      expect(result.ambiguous).toBe(0)
      expect(result.unexplained).toBe(0)
    },
  )

  it('retains a flagged footprint inference when glacier heights are incomplete', async () => {
    const panel = piecePanel(
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      3,
      '.69804 .69804 1',
      '5',
    )
    const result = await readVirtualscapePdf(pdf(panel), 'Partial glacier.pdf')
    expect(result.tiles).toMatchObject([{ type: 13003 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.ambiguous).toBe(1)
    expect(result.unexplained).toBe(0)
  })

  it('loads a named water-three print through its stable HSC name', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        piecePanel(
          [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
          0,
          '.12941 .12941 1',
        ),
      ),
      'Water three.pdf',
    )
    expect(result.tiles).toMatchObject([{ virtualscapeName: 'core.water_3' }])
    const loaded = buildupVSFileMap(result.tiles, result.name)
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toHaveLength(1)
    expect(loaded.boardPieces[0].inventoryID).toBe(Pieces.water3)
    expect(result.unexplained).toBe(0)
  })

  it.each([
    {
      name: 'core.snow_3',
      id: Pieces.snow3,
      color: '1 1 1',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.lava_field_3',
      id: Pieces.lavaField3,
      color: '.63137 .12941 .12941',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.asphalt_3',
      id: Pieces.asphalt3,
      color: '.47059 .47059 .47059',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'custom.concrete_3',
      id: Pieces.concrete3,
      color: '.85882 .85882 .85882',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.toxic_land_3',
      id: Pieces.toxic3,
      color: '.38824 .38824 .38824',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'custom.ancient_land_2',
      id: Pieces.ancientTerrain2,
      color: '.58824 .38824 .27059',
      cells: [
        [0, 0],
        [1, 0],
      ],
    },
    {
      name: 'custom.ancient_land_3',
      id: Pieces.ancientTerrain3,
      color: '.58824 .38824 .27059',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.wood_2',
      id: Pieces.wood2,
      color: '.63137 .47059 .3098',
      cells: [
        [0, 0],
        [1, 0],
      ],
    },
    {
      name: 'core.lava_3',
      id: Pieces.lava3,
      color: '1 .25098 .25098',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.swamp_water_3',
      id: Pieces.swampWater3,
      color: '.87059 .81961 .16078',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.swamp_water_6',
      id: Pieces.swampWater6,
      color: '.87059 .81961 .16078',
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ],
    },
    {
      name: 'core.ice_3',
      id: Pieces.ice3,
      color: '.69804 .69804 1',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
    {
      name: 'core.ice_4',
      id: Pieces.ice4,
      color: '.69804 .69804 1',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
    },
    {
      name: 'core.ice_6',
      id: Pieces.ice6,
      color: '.69804 .69804 1',
      cells: [
        [0, 0],
        [1, 0],
        [2, 0],
        [-1, 1],
        [0, 1],
        [1, 1],
      ],
    },
    {
      name: 'core.shadow_3',
      id: Pieces.shadow3,
      color: '0 0 0',
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
    },
  ])(
    'loads named $name in six footprint rotations',
    async ({ name, id, color, cells }) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const backing =
          name === 'core.snow_3' ? '0 0 0 rg 0 0 245 245 re f ' : ''
        const result = await readVirtualscapePdf(
          pdf(backing + piecePanel(cells, rotation, color)),
          'Named terrain.pdf',
        )
        expect(result.tiles).toHaveLength(1)
        expect(result.tiles[0].virtualscapeName).toBe(name)
        expect(result.unexplained).toBe(0)
        const loaded = buildupVSFileMap(result.tiles, result.name)
        expect(loaded.droppedPieces).toEqual([])
        expect(loaded.boardPieces).toHaveLength(1)
        const piece = loaded.boardPieces[0]
        expect(piece.inventoryID).toBe(id)
        const actual = templateCoords({
          clickedHex: piece.pieceCoords,
          rotation: piece.rotation,
          template: piecesSoFar[id].template,
          isVsTile: false,
        }).map(({ q, r }) => [q, r])
        const expected = cells.map((c) => [...c])
        for (let turn = 0; turn < rotation; turn++)
          for (const cell of expected)
            [cell[0], cell[1]] = [-cell[1], cell[0] + cell[1]]
        const normalize = (points: number[][]) => {
          const q = Math.min(...points.map((p) => p[0]))
          const r = Math.min(...points.map((p) => p[1]))
          return points.map((p) => [p[0] - q, p[1] - r].join(',')).sort()
        }
        expect(normalize(actual)).toEqual(normalize(expected))
      }
    },
  )

  it.each([
    {
      name: 'custom.toxic_land_1',
      id: Pieces.toxic1,
      color: '.38824 .38824 .38824',
    },
    {
      name: 'custom.ancient_land_1',
      id: Pieces.ancientTerrain1,
      color: '.58824 .38824 .27059',
    },
    {
      name: 'custom.wellspring_water_1',
      id: Pieces.wellspringWater1,
      color: '.98039 .87059 .90196',
    },
    {
      name: 'custom.toxic_water_1',
      id: Pieces.toxicWater1,
      color: '.34902 .90196 .07843',
    },
  ])(
    'keeps stable identity for $name when a numeric catalog index changes',
    async ({ name, id, color }) => {
      const result = await readVirtualscapePdf(
        pdf(piecePanel([[0, 0]], 0, color)),
        'Single terrain.pdf',
      )
      expect(result.tiles).toHaveLength(1)
      expect(result.tiles[0].virtualscapeName).toBe(name)
      const loaded = buildupVSFileMap(
        result.tiles.map((tile) => ({ ...tile, type: 28999 })),
        result.name,
      )
      expect(loaded.droppedPieces).toEqual([])
      expect(loaded.boardPieces.map((p) => p.inventoryID)).toEqual([id])
    },
  )

  it('recovers a closed shadow-three fill without duplicating black terrain borders', async () => {
    const panel = piecePanel(
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      0,
      '0 0 0',
    )
    const first = panel.match(/rg ([\d.]+) ([\d.]+) m/)
    const closed = panel.replace(' h f', ` ${first?.[1]} ${first?.[2]} l h f`)
    const result = await readVirtualscapePdf(pdf(closed), 'Shadow three.pdf')
    expect(result.tiles).toHaveLength(1)
    expect(result.tiles[0].virtualscapeName).toBe('core.shadow_3')
    expect(result.unexplained).toBe(0)
    const fill = panel.split('0 0 0 rg')[1]
    const yShift = (250 - 66 - 10 * Math.sqrt(3)) * 0.2
    const bordered = await readVirtualscapePdf(
      pdf(`${panel} q .8 0 0 .8 14 ${yShift} cm 1 1 1 rg ${fill} Q`),
      'Snow three.pdf',
    )
    expect(bordered.tiles).toHaveLength(1)
    expect(bordered.tiles[0].virtualscapeName).toBe('core.snow_3')
  })

  it('rejects unsupported toxic-land sizes rather than emitting a private classifier code', async () => {
    await expect(
      readVirtualscapePdf(
        pdf(
          piecePanel(
            [
              [0, 0],
              [1, 0],
            ],
            0,
            '.38824 .38824 .38824',
          ),
        ),
        'Unsupported size.pdf',
      ),
    ).rejects.toThrow(
      'This PDF does not contain a supported VirtualScape vector map',
    )
  })

  it('keeps faded black borders distinct from current toxic land', async () => {
    const faded = piecePanel([[0, 0]], 0, '.4 .4 .4').split('.4 .4 .4 rg')[1]
    const result = await readVirtualscapePdf(
      pdf(`${nativePanel()} q 1 0 0 1 40 0 cm .4 .4 .4 rg ${faded} Q`),
      'Faded border.pdf',
    )
    expect(result.tiles.map((tile) => tile.type)).toEqual([1001])
    expect(result.unexplained).toBe(0)
  })

  it('accepts the unrounded toxic-land color from its native definition', async () => {
    const result = await readVirtualscapePdf(
      pdf(piecePanel([[0, 0]], 0, `${100 / 255} ${100 / 255} ${100 / 255}`)),
      'Toxic land.pdf',
    )
    expect(result.tiles).toMatchObject([
      { virtualscapeName: 'custom.toxic_land_1' },
    ])
    expect(result.tiles).toHaveLength(1)
  })

  it('keeps the named sand-24 identity for a legacy-shaped footprint', async () => {
    const cells = templateCoords({
      clickedHex: { q: 0, r: 0, s: 0 },
      rotation: 0,
      template: '24',
      isVsTile: false,
    }).map(({ q, r }) => [q, r])
    const result = await readVirtualscapePdf(
      pdf(piecePanel(cells, 0, '.8 .67059 .16078')),
      'Sand twenty-four.pdf',
    )
    expect(result.tiles).toMatchObject([{ virtualscapeName: 'core.sand_24' }])
    const loaded = buildupVSFileMap(result.tiles, result.name)
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces.map((p) => p.inventoryID)).toEqual([
      Pieces.sand24,
    ])
  })

  it('rejects a PDF without VirtualScape panels', async () => {
    await expect(
      readVirtualscapePdf(
        pdf('BT /F1 12 Tf 20 190 Td (Hexoscape map) Tj ET'),
        'Hexoscape.pdf',
      ),
    ).rejects.toThrow(
      'No VirtualScape vector build instructions found. Scans and Hexoscape PDFs are unsupported.',
    )
  })

  it('rejects a raster-only PDF with the existing no-panels message', async () => {
    await expect(
      readVirtualscapePdf(
        pdf('q 100 0 0 100 20 20 cm BI /W 1 /H 1 /BPC 8 /CS /RGB ID abc EI Q'),
        'Raster scan.pdf',
      ),
    ).rejects.toThrow(
      'No VirtualScape vector build instructions found. Scans and Hexoscape PDFs are unsupported.',
    )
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

import { describe, expect, it } from 'vitest'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import buildupVSFileMap from '../data/buildupMap'
import { Pieces } from '../types'
// Authored PDFs: literal simplified print symbols, independent of the reader's
// measured-signature data. No community or foundation PDFs are committed.
function pdf(commands: string) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> /ExtGState << /Ghost << /Type /ExtGState /CA .2 >> >> >> /Contents 5 0 R >>',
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
function grid(level = 1) {
  const lines = Array.from({ length: 4 }, (_, r) =>
    [40, 60, 80, 100]
      .map((x) => {
        const cx = x + (r % 2) * 10,
          y = 66 + r * rise
        return `${cx} ${300 - y} m ${cx - 10} ${300 - y - rise / 3} l S ${cx} ${300 - y} m ${cx + 10} ${300 - y - rise / 3} l S`
      })
      .join(' '),
  ).join(' ')
  return `BT /F1 10 Tf 20 248 Td (Level : ${level}) Tj ET .75 .75 .75 RG ${lines} `
}
const origin = [100, 66 + (2 * rise) / 3 + 2 * rise]
function point(q: number, r: number): number[] {
  return [origin[0] + 20 * (q + r / 2), 300 - origin[1] - rise * r]
}
function rotate(q: number, r: number, rotation: number) {
  for (let i = 0; i < rotation; i++) [q, r] = [-r, q + r]
  return [q, r]
}
function marker(
  points: number[][],
  rotation: number,
  three = false,
  color = '.85098 .78039 .8902',
  alpha = false,
) {
  const angle = (rotation * Math.PI) / 3
  const cells = (
    three
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
        ]
      : [[0, 0]]
  ).map(([q, r]) => rotate(q, r, rotation))
  const first = cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  const p = points.map(([u, v]) => {
    const x = 20 * u * Math.cos(angle) - rise * v * Math.sin(angle)
    const y = 20 * u * Math.sin(angle) + rise * v * Math.cos(angle)
    return [
      origin[0] + x - 20 * (first[0] + first[1] / 2),
      300 - origin[1] - y + rise * first[1],
    ]
  })
  // 'alpha' uses a faded marker color; stroke-opacity is exercised separately.
  return `${alpha ? '.96471 .94902 .96863' : color} RG ${p[0].join(' ')} m ${p[1].join(' ')} l S `
}
function polygon(points: number[][], color: string) {
  return (
    `${color} rg ` +
    points.map((p, i) => `${p.join(' ')} ${i ? 'l' : 'm'}`).join(' ') +
    ' h f '
  )
}
function body(three: boolean, rotation: number, color: string) {
  const cells = (
    three
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
        ]
      : [[0, 0]]
  ).map(([q, r]) => rotate(q, r, rotation))
  const first = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  const edges = new Map<string, number[][]>()
  for (const [q, r] of cells) {
    const x = 2 * (q - first[0]) + r - first[1],
      y = 3 * (r - first[1])
    const p = [
      [x, y - 2],
      [x + 1, y - 1],
      [x + 1, y + 1],
      [x, y + 2],
      [x - 1, y + 1],
      [x - 1, y - 1],
    ]
    p.forEach((a, i) => {
      const b = p[(i + 1) % 6],
        reverse = `${b}|${a}`
      if (edges.has(reverse)) edges.delete(reverse)
      else edges.set(`${a}|${b}`, [a, b])
    })
  }
  const boundary: number[][] = []
  let next = [...edges.values()][0][0]
  while (edges.size) {
    const edge = [...edges].find(([, p]) => `${p[0]}` === `${next}`)
    if (!edge) throw Error('Bad authored contour')
    boundary.push(next)
    next = edge[1][1]
    edges.delete(edge[0])
  }
  return polygon(
    boundary.map(([x, y]) => [
      origin[0] + 10 * x,
      300 - origin[1] - (rise * y) / 3,
    ]),
    color,
  )
}
function label(value: number, q = 0, r = 0) {
  const [x, y] = point(q, r)
  return `BT /F1 8 Tf ${x - 2} ${y - 2} Td (${value}) Tj ET `
}
function peakLabels(rotation: number) {
  const points = [
    [0, 0, 5],
    [1, 0, 9],
    [0, 1, 7],
  ].map(([q, r, n]) => [...rotate(q, r, rotation), n])
  const first = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  return points
    .map(([q, r, n]) => label(n, q - first[0], r - first[1]))
    .join(' ')
}
function expectPiece(
  result: Awaited<ReturnType<typeof readVirtualscapePdf>>,
  name: string,
  id: string,
  rotation?: number,
) {
  expect(result.tiles).toHaveLength(1)
  expect(result.tiles[0]).toMatchObject({
    virtualscapeName: name,
    posX: 3,
    posY: 2,
    posZ: 0,
  })
  if (rotation !== undefined) expect(result.tiles[0].rotation).toBe(rotation)
  expect(result.unexplained).toBe(0)
  const loaded = buildupVSFileMap(result.tiles, result.name)
  expect(loaded.droppedPieces).toEqual([])
  expect(loaded.boardPieces.map((p) => p.inventoryID)).toEqual([id])
}

describe('Named VirtualScape obstacle PDF recovery', () => {
  it.each([
    ['core.snow_tree_10', Pieces.snowTree10, '.81961 .90196 .85882', 10],
    ['core.snow_tree_12', Pieces.snowTree12, '.81961 .90196 .85882', 12],
    [
      'custom.young_shroudshroom',
      Pieces.shroudshroom7,
      '.58824 .36863 .67843',
      6,
    ],
    [
      'custom.mature_shroudshroom',
      Pieces.shroudshroom10,
      '.58824 .36863 .67843',
      8,
    ],
    ['core.lava_outcrop_1', Pieces.lavaRockOutcrop1, '.3098 .2 .18039', 7],
    ['core.toxic_outcrop_1', Pieces.toxicOutcrop1, '.5098 .58824 .34902', 7],
  ] as const)(
    'reads %s from its actual printed height',
    async (name, id, color, height) => {
      const result = await readVirtualscapePdf(
        pdf(grid() + body(false, 0, color) + label(height)),
        'Named obstacle.pdf',
      )
      expectPiece(result, name, id)
    },
  )

  it.each([
    ['core.cov_outcrop_3', Pieces.outcrop3, '.69804 .69804 .69804'],
    ['core.lava_outcrop_3', Pieces.lavaRockOutcrop3, '.3098 .2 .18039'],
    ['core.toxic_outcrop_3', Pieces.toxicOutcrop3, '.5098 .58824 .34902'],
  ] as const)(
    'recovers all six %s facings from peak heights',
    async (name, id, color) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const result = await readVirtualscapePdf(
          pdf(grid() + body(true, rotation, color) + peakLabels(rotation)),
          'Peaks.pdf',
        )
        expectPiece(result, name, id, rotation)
        expect(result.ambiguous).toBe(0)
      }
    },
  )

  it('recovers all six ancient shroudshroom facings from the colored direction mark', async () => {
    for (let rotation = 0; rotation < 6; rotation++) {
      const result = await readVirtualscapePdf(
        pdf(
          grid() +
            body(true, rotation, '.58824 .36863 .67843') +
            label(11) +
            marker(
              [
                [0.5, 0.37],
                [0.5, 0.72],
              ],
              rotation,
              true,
            ),
        ),
        'Shroudshroom.pdf',
      )
      expectPiece(
        result,
        'custom.ancient_shroudshroom',
        Pieces.shroudshroom13,
        rotation,
      )
      expect(result.ambiguous).toBe(0)
    }
  })

  it.each([
    ['custom.young_shroudshroom', Pieces.shroudshroom7, 6],
    ['custom.mature_shroudshroom', Pieces.shroudshroom10, 8],
  ] as const)(
    'recovers %s facings from offset direction marks',
    async (name, id, height) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const result = await readVirtualscapePdf(
          pdf(
            grid() +
              body(false, 0, '.58824 .36863 .67843') +
              label(height) +
              marker(
                [
                  [0, 0.3],
                  [0, 0.57],
                ],
                rotation,
              ),
          ),
          'Shroom mark.pdf',
        )
        expectPiece(result, name, id, rotation)
        expect(result.ambiguous).toBe(0)
      }
    },
  )

  it.each([
    ['core.gale_palm_14', Pieces.laurPalm13, 13],
    ['core.gale_palm_15', Pieces.laurPalm14, 14],
    ['core.gale_palm_16', Pieces.laurPalm15, 15],
  ] as const)(
    'distinguishes %s from a same-colored legacy palm',
    async (name, id, height) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const result = await readVirtualscapePdf(
          pdf(
            grid() +
              body(false, 0, '.47059 1 .47059') +
              label(height) +
              marker(
                [
                  [0, 0],
                  [0.5, 0],
                ],
                rotation,
                false,
                '.16078 .34902 .16078',
              ),
          ),
          'GaLE palm.pdf',
        )
        expectPiece(result, name, id, rotation)
        expect(result.ambiguous).toBe(0)
      }
    },
  )

  it('keeps a black-marked legacy palm distinct from GaLE palms', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        grid() +
          body(false, 0, '.47059 1 .47059') +
          label(14) +
          marker(
            [
              [0, 0],
              [0.5, 0],
            ],
            0,
            false,
            '0 0 0',
          ),
      ),
      'Legacy palm.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.tiles[0]).toMatchObject({ type: 24014, virtualscapeName: '' })
  })

  it('reads GaLE brush height ten and all six direction marks', async () => {
    for (let rotation = 0; rotation < 6; rotation++) {
      const result = await readVirtualscapePdf(
        pdf(
          grid() +
            body(false, 0, '1 1 0') +
            label(10) +
            marker(
              [
                [0, 0],
                [0.5, 0],
              ],
              rotation,
              false,
              '.34902 .34902 0',
            ),
        ),
        'GaLE brush.pdf',
      )
      expectPiece(result, 'core.gale_bush', Pieces.laurBrush10, rotation)
    }
  })

  it('reads the named treasure glyph at its build level', async () => {
    const result = await readVirtualscapePdf(
      pdf(grid(2) + body(false, 0, '.88235 .74118 .23137')),
      'Treasure.pdf',
    )
    expect(result.tiles).toMatchObject([
      { virtualscapeName: 'custom.aoa_treasure_glyph', posZ: 1 },
    ])
    expect(
      buildupVSFileMap(result.tiles, result.name).boardPieces[0].inventoryID,
    ).toBe(Pieces.glyphTreasure)
  })

  it('ignores a faded mark and flags an incomplete facing', async () => {
    const result = await readVirtualscapePdf(
      pdf(
        grid() +
          body(true, 3, '.58824 .36863 .67843') +
          label(11) +
          marker(
            [
              [0.5, 0.37],
              [0.5, 0.72],
            ],
            3,
            true,
            undefined,
            true,
          ),
      ),
      'Faded mark.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.tiles[0].virtualscapeName).toBe('custom.ancient_shroudshroom')
    expect(result.ambiguous).toBe(1)
    expect(result.unexplained).toBe(0)
  })

  it('ignores a translucent current-color direction stroke', async () => {
    const mark = marker(
      [
        [0.5, 0.37],
        [0.5, 0.72],
      ],
      3,
      true,
    )
    const result = await readVirtualscapePdf(
      pdf(
        `${grid()}${body(true, 3, '.58824 .36863 .67843')}${label(11)} q /Ghost gs ${mark} Q`,
      ),
      'Translucent mark.pdf',
    )
    expect(result.tiles).toHaveLength(1)
    expect(result.tiles[0].virtualscapeName).toBe('custom.ancient_shroudshroom')
    expect(result.ambiguous).toBe(1)
  })

  // Independent model-space outline from the native definition. It is
  // projected here instead of reading the production measured contour data.
  const outline = [
    [-2.19, -1.09],
    [-1.19, -1.06],
    [-1.16, -0.94],
    [-0.74, -0.91],
    [-0.16, -0.91],
    [0.11, -1.06],
    [0.71, -0.76],
    [0.96, -0.54],
    [0.96, -0.31],
    [2.14, 1.76],
    [1.81, 1.96],
    [1.56, 1.94],
    [1.56, 1.14],
    [0.74, 0.61],
    [0.76, -0.31],
    [0.66, -0.39],
    [0.04, -0.76],
    [-0.81, -0.34],
    [-1.61, -0.81],
    [-2.49, -0.61],
    [-2.49, -1.04],
    [-2.21, -0.99],
  ]
  function wall(rotation: number, reverse = false) {
    const [q, r] = [
      [-1, 1],
      [1, 0],
      [0, 1],
      [-1, 1],
      [0, 1],
      [0, 1],
    ][rotation]
    const angle = (rotation * Math.PI) / 3
    const p = outline.map(([x, y]) => {
      const u = x / Math.sqrt(3),
        v = (-2 * y) / 3
      return [
        origin[0] +
          20 *
            (u * Math.cos(angle) -
              (Math.sqrt(3) * v * Math.sin(angle)) / 2 +
              q +
              r / 2),
        300 -
          origin[1] -
          rise *
            ((2 * u * Math.sin(angle)) / Math.sqrt(3) +
              v * Math.cos(angle) +
              r),
      ]
    })
    if (reverse) p.reverse()
    return polygon(p, '.43137 .47059 .34902')
  }
  it.each([0, 1, 2, 3, 4, 5])(
    'recovers fortified-wall facing %i and its HSC anchor',
    async (rotation) => {
      const result = await readVirtualscapePdf(
        pdf(grid() + wall(rotation)),
        'Fortified wall.pdf',
      )
      expectPiece(result, 'custom.gi_joe_wall', Pieces.fortifiedWall, rotation)
      expect(result.ambiguous).toBe(0)
    },
  )
  it('handles reversed fortified outlines under stretched print scaling', async () => {
    const result = await readVirtualscapePdf(
      pdf(`q 1.1 0 0 .92 5 8 cm ${grid(4)}${wall(4, true)} Q`),
      'Stretched wall.pdf',
    )
    expect(result.tiles).toMatchObject([
      {
        virtualscapeName: 'custom.gi_joe_wall',
        rotation: 4,
        posX: 3,
        posY: 2,
        posZ: 3,
      },
    ])
    expect(result.unexplained).toBe(0)
  })
})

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
describe('VirtualScape ship terrain', () => {
  it.each([0, 1, 2, 3, 4, 5])(
    'recovers wood two facing %i without splitting plank artwork',
    async (rotation) => {
      // Two touching hexes, authored as a single inset polygon.
      const corners = [
        [-0.35, -0.23],
        [0, -0.46],
        [0.5, -0.12],
        [1, -0.46],
        [1.35, -0.23],
        [1.35, 0.23],
        [1, 0.46],
        [0.5, 0.12],
        [0, 0.46],
        [-0.35, 0.23],
      ]
      const cells = [
        [0, 0],
        [1, 0],
      ].map(([q, r]) => rotate(q, r, rotation))
      const first = [...cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
      const angle = (rotation * Math.PI) / 3
      const points = corners.map(([u, v]) => [
        origin[0] +
          20 * u * Math.cos(angle) -
          rise * v * Math.sin(angle) -
          20 * (first[0] + first[1] / 2),
        300 -
          origin[1] -
          20 * u * Math.sin(angle) -
          rise * v * Math.cos(angle) +
          rise * first[1],
      ])
      const result = await readVirtualscapePdf(
        pdf(
          grid() +
            polygon(points, '.62745 .47059 .31373') +
            polygon(
              [
                [origin[0] - 0.5, 300 - origin[1] - 0.5],
                [origin[0] + 0.5, 300 - origin[1] - 0.5],
                [origin[0] + 0.5, 300 - origin[1] + 0.5],
              ],
              '.31 .20 .11',
            ),
        ),
        'Wood.pdf',
      )
      expect(result.tiles).toHaveLength(1)
      expect(result.tiles[0]).toMatchObject({
        virtualscapeName: 'core.wood_2',
        rotation: rotation % 3,
        posZ: 0,
      })
      expect(
        buildupVSFileMap(result.tiles, result.name).boardPieces[0].inventoryID,
      ).toBe(Pieces.wood2)
      expect(result.ambiguous).toBe(1)
      expect(result.unexplained).toBe(0)
    },
  )
  function nativeOutline(
    outline: number[][],
    rotation: number,
    offset: number[],
    reverse = false,
  ) {
    const angle = (rotation * Math.PI) / 3
    const points = outline.map(([x, y]) => [
      origin[0] +
        20 *
          ((x / Math.sqrt(3)) * Math.cos(angle) +
            (y / Math.sqrt(3)) * Math.sin(angle) +
            offset[0] +
            offset[1] / 2),
      300 -
        origin[1] -
        rise *
          (((2 * x) / 3) * Math.sin(angle) -
            ((2 * y) / 3) * Math.cos(angle) +
            offset[1]),
    ])
    return reverse ? points.reverse() : points
  }
  // Native model-space definition, projected independently of reader signatures.
  it.each([0, 1, 2, 3, 4, 5])(
    'recovers stretched ship-bow facing %i and HSC anchor',
    async (rotation) => {
      const outline = [
        [0.35, 2.45],
        [0.3, 2.1],
        [0.33, 0.9],
        [0.13, 0.4],
        [-0.28, -0.1],
        [-0.57, -0.6],
        [-1.02, -1.1],
        [-1.29, -1.63],
        [-1.57, -2.13],
        [-1.81, -2.63],
        [-2.02, -3.13],
        [-2.21, -3.63],
        [-2.09, -3.95],
        [-1.33, -3.95],
        [-0.93, -3.63],
        [-0.54, -3.13],
        [-0.32, -2.63],
        [0.08, -2.13],
        [0.17, -1.88],
        [0.13, -1.63],
        [0.52, -1.25],
        [0.87, -0.95],
        [1.57, -1.1],
        [1.69, -1.63],
        [1.91, -1.88],
        [2.1, -1.95],
        [2.48, -1.63],
        [2.82, -1.25],
        [2.6, -0.87],
        [2.29, -0.37],
        [1.82, 0.13],
        [1.24, 0.63],
        [1.14, 1.13],
        [0.9, 2.13],
        [0.72, 2.45],
      ]
      const offsets = [
        [0, 0],
        [2, 0],
        [0, 2],
        [-2, 2],
        [-1, 2],
        [-1, 1],
      ]
      const result = await readVirtualscapePdf(
        pdf(
          'q 1.1 0 0 .93 5 8 cm ' +
            grid(7) +
            polygon(
              nativeOutline(outline, rotation, offsets[rotation], true),
              '0.45098039215686275 0.3333333333333333 0.23529411764705882',
            ) +
            ' Q ',
        ),
        'Native outline.pdf',
      )
      expect(result.tiles).toMatchObject([
        {
          virtualscapeName: 'core.shov_ship_bow',
          rotation,
          posX: 3,
          posY: 2,
          posZ: 6,
        },
      ])
      expect(
        buildupVSFileMap(result.tiles, result.name).boardPieces[0].inventoryID,
      ).toBe(Pieces.shipBow)
      expect(result.unexplained).toBe(0)
      expect(result.ambiguous).toBe(0)
    },
  )
  // Native model-space definition, projected independently of reader signatures.
  it.each([0, 1, 2, 3, 4, 5])(
    'recovers shov_ship_wall facing %i and HSC anchor',
    async (rotation) => {
      const outline = [
        [-2.6, 0.3],
        [2.6, 0.3],
        [2.6, -0.5],
        [1.732, -1.0],
        [0.866, -0.5],
        [0.0, -1.0],
        [-0.866, -0.5],
        [-1.732, -1.0],
        [-2.6, -0.5],
      ]
      const offsets = [
        [1, 0],
        [0, 1],
        [-1, 1],
        [1, 0],
        [0, 1],
        [-1, 1],
      ]
      const result = await readVirtualscapePdf(
        pdf(
          grid(7) +
            polygon(
              nativeOutline(outline, rotation, offsets[rotation], true),
              '0.45098039215686275 0.3333333333333333 0.23529411764705882',
            ),
        ),
        'Native outline.pdf',
      )
      expect(result.tiles).toMatchObject([
        {
          virtualscapeName: 'core.shov_ship_wall',
          rotation,
          posX: 3,
          posY: 2,
          posZ: 6,
        },
      ])
      expect(
        buildupVSFileMap(result.tiles, result.name).boardPieces[0].inventoryID,
      ).toBe(Pieces.shipWall)
      expect(result.unexplained).toBe(0)
      expect(result.ambiguous).toBe(0)
    },
  )
  // Native model-space definition, projected independently of reader signatures.
  it.each([0, 1, 2, 3, 4, 5])(
    'recovers shov_rope_ladder facing %i and HSC anchor',
    async (rotation) => {
      const outline = [
        [0.5, -0.45],
        [0.94, -0.45],
        [0.94, 0.45],
        [0.5, 0.45],
      ]
      const offsets = [
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ]
      const result = await readVirtualscapePdf(
        pdf(
          grid(7) +
            polygon(
              nativeOutline(outline, rotation, offsets[rotation], true),
              '0.7450980392156863 0.6274509803921569 0.43137254901960786',
            ),
        ),
        'Native outline.pdf',
      )
      expect(result.tiles).toMatchObject([
        {
          virtualscapeName: 'core.shov_rope_ladder',
          rotation,
          posX: 3,
          posY: 2,
          posZ: 6,
        },
      ])
      expect(
        buildupVSFileMap(result.tiles, result.name).boardPieces[0].inventoryID,
      ).toBe(Pieces.ropeLadder)
      expect(result.unexplained).toBe(0)
      expect(result.ambiguous).toBe(0)
    },
  )
  it.each([0, 1, 2, 3, 4, 5])(
    'reads cannon facing %i when a direction stroke is present',
    async (rotation) => {
      const result = await readVirtualscapePdf(
        pdf(
          grid() +
            body(false, 0, '.35294 .35294 .37255') +
            label(3) +
            marker(
              [
                [0.1732, 0],
                [0.4907, 0],
              ],
              rotation,
              false,
              '.12157 .12157 .12941',
            ),
        ),
        'Cannon.pdf',
      )
      expect(result.tiles).toMatchObject([
        { virtualscapeName: 'core.shov_cannon', rotation },
      ])
      expect(result.ambiguous).toBe(0)
    },
  )
  it('flags a cannon with no printed facing', async () => {
    const result = await readVirtualscapePdf(
      pdf(grid() + body(false, 0, '.35294 .35294 .37255') + label(3)),
      'Cannon.pdf',
    )
    expect(result.tiles).toMatchObject([
      { virtualscapeName: 'core.shov_cannon', rotation: 0 },
    ])
    expect(result.ambiguous).toBe(1)
  })
  it('does not turn a faded cannon into concrete', async () => {
    // A larger faded perimeter surrounds a smaller faded cannon body.
    const outer = polygon(
      [
        [0, -0.67],
        [0.5, -0.33],
        [0.5, 0.33],
        [0, 0.67],
        [-0.5, 0.33],
        [-0.5, -0.33],
      ].map(([u, v]) => [origin[0] + 20 * u, 300 - origin[1] - rise * v]),
      '.8 .8 .8',
    )
    const faded = polygon(
      [
        [0, -0.43],
        [0.35, -0.22],
        [0.35, 0.22],
        [0, 0.43],
        [-0.35, 0.22],
        [-0.35, -0.22],
      ].map(([u, v]) => [origin[0] + 20 * u, 300 - origin[1] - rise * v]),
      '.87059 .87059 .87059',
    )
    const current = polygon(
      [
        [0, -0.43],
        [0.35, -0.22],
        [0.35, 0.22],
        [0, 0.43],
        [-0.35, 0.22],
        [-0.35, -0.22],
      ].map(([u, v]) => [origin[0] + 20 * u, 300 - origin[1] - rise * v]),
      '.87059 .87059 .87059',
    )
    const black = outer.replace('.8 .8 .8 rg', '0 0 0 rg')
    const result = await readVirtualscapePdf(
      pdf(`${grid()}${outer}${faded}q 1 0 0 1 60 0 cm ${black}${current} Q `),
      'Faded cannon.pdf',
    )
    expect(result.tiles.map((tile) => tile.type)).toEqual([21001])
  })
  it('rejects an unmatched brown rectangle instead of inventing a hull', async () => {
    const rectangle = polygon(
      [
        [60, 130],
        [120, 130],
        [120, 140],
        [60, 140],
      ],
      '.45098 .33333 .23529',
    )
    await expect(
      readVirtualscapePdf(pdf(grid() + rectangle), 'Unknown brown.pdf'),
    ).rejects.toThrow('supported VirtualScape vector map')
  })
})

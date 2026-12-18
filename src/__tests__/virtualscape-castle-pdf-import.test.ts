import { describe, expect, it } from 'vitest'
import { readVirtualscapePdf } from '../pdf-import/readVirtualscapePdf'
import buildupVSFileMap from '../data/buildupMap'

// Authored PDFs: literal simplified print symbols, independent of the reader's
// measured-signature data. No community or foundation PDFs are committed.
function pdf(commands: string) {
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
function shape(
  points: number[][],
  color: string,
  rotation = 0,
  size = 1,
  anchor = [2, 2],
  reverse = false,
) {
  const angle = (rotation * Math.PI) / 3
  const [q, r] = [
    [0, 0],
    [0, 0],
    [0, 0],
    [size - 1, 0],
    [0, size - 1],
    [1 - size, size - 1],
  ][rotation]
  const p = points.map(([u, v]) => {
    const x = 20 * u * Math.cos(angle) - rise * v * Math.sin(angle)
    const y = 20 * u * Math.sin(angle) + rise * v * Math.cos(angle)
    return [
      40 + 20 * (anchor[0] + anchor[1] / 2 + q + r / 2) + x,
      300 - (66 + (2 * rise) / 3 + rise * (anchor[1] + r) + y),
    ]
  })
  if (reverse) p.reverse()
  return (
    `${color} rg ` +
    p.map(([x, y], i) => `${x} ${y} ${i ? 'l' : 'm'}`).join(' ') +
    ' h f '
  )
}
function label(text: string) {
  return `BT /F1 8 Tf 97 ${300 - (66 + (2 * rise) / 3 + 2 * rise) - 2} Td (${text}) Tj ET `
}
const hex = [
  [-0.5, -1 / 3],
  [0, -2 / 3],
  [0.5, -1 / 3],
  [0.5, 1 / 3],
  [0, 2 / 3],
  [-0.5, 1 / 3],
]
const caps = {
  end: [
    [
      [-0.5, -1 / 3],
      [0, -2 / 3],
      [0.5, -1 / 3],
      [0.5, 1 / 3],
      [0, 2 / 3],
      [-0.5, 1 / 3],
      [0.23, 1 / 3],
      [0.23, -1 / 3],
    ],
  ],
  straight: [
    [
      [-0.5, -0.29],
      [0, -2 / 3],
      [0.5, -0.29],
    ],
    [
      [-0.5, 1 / 3],
      [0, 2 / 3],
      [0.5, 1 / 3],
    ],
  ],
  corner: [
    [
      [0, -2 / 3],
      [0.5, -1 / 3],
      [0.5, 1 / 3],
      [0, 2 / 3],
      [0.09, 0.4],
      [0.23, 0.45],
      [0.41, -0.03],
      [0.23, -0.45],
      [0.09, -0.4],
    ],
    [
      [-0.5, -1 / 3],
      [-0.5, 1 / 3],
      [-0.36, 0.13],
      [-0.41, -0.03],
      [-0.36, -0.18],
    ],
  ],
}
function column(
  kind: keyof typeof caps,
  rotation: number,
  base: boolean,
  reverse = false,
) {
  return (
    shape(hex, '.85882 .85882 .85882') +
    caps[kind]
      .map((p) => shape(p, '.2 .2 .2', rotation, 1, [2, 2], reverse))
      .join(' ') +
    label(base ? 'B' : '9')
  )
}
const arch = [
  [
    [-0.5, 1 / 3],
    [-0.5, -1 / 3],
    [0, -2 / 3],
    [0.27, -0.5],
    [1.77, -0.5],
    [2, -2 / 3],
    [2.5, -1 / 3],
    [2.5, 1 / 3],
    [2.32, 0.13],
    [2.27, -1 / 3],
    [-0.23, -1 / 3],
    [-0.32, 0.13],
  ],
  [
    [0, 2 / 3],
    [0.27, 0.5],
    [1.77, 0.5],
    [2, 2 / 3],
    [1.77, 1 / 3],
    [0.27, 1 / 3],
  ],
]
const attachment = [
  [0, -2 / 3],
  [0.5, -1 / 3],
  [0.36, -0.24],
  [0, -0.5],
]

describe('VirtualScape castle PDF symbols', () => {
  it.each(['end', 'straight', 'corner'] as const)(
    'reads %s bases and walls in six facings',
    async (kind) => {
      const number = { end: 3, straight: 2, corner: 1 }[kind]
      for (const base of [true, false])
        for (let rotation = 0; rotation < 6; rotation++) {
          const result = await readVirtualscapePdf(
            pdf(grid() + column(kind, rotation, base)),
            'Columns.pdf',
          )
          expect(result.tiles).toHaveLength(1)
          expect(result.tiles[0]).toMatchObject({
            type: (base ? 16100 : 16200) + number,
            posX: 3,
            posY: 2,
            posZ: 0,
          })
          const choices =
            kind === 'straight' ? [rotation, (rotation + 3) % 6] : [rotation]
          expect(choices).toContain(result.tiles[0].rotation)
          expect(result.unexplained).toBe(0)
          expect(
            buildupVSFileMap(result.tiles, result.name).droppedPieces,
          ).toEqual([])
        }
    },
  )

  it('uses the last printed B/9 label when lower-level labels show through', async () => {
    const result = await readVirtualscapePdf(
      pdf(grid(2) + column('end', 0, true) + label('9')),
      'Stack.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 16203, posZ: 1 }])
    expect(result.tiles).toHaveLength(1)
  })

  it('flags the wall default when a complete cap has no B or height label', async () => {
    const commands =
      shape(hex, '.85882 .85882 .85882') +
      caps.end.map((p) => shape(p, '.2 .2 .2')).join(' ')
    const result = await readVirtualscapePdf(
      pdf(grid() + commands),
      'Unlabelled cap.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 16203 }])
    expect(result.ambiguous).toBe(1)
  })

  it('requires the cap pattern rather than interpreting a gray hex and B as a base', async () => {
    const result = await readVirtualscapePdf(
      pdf(grid() + shape(hex, '.85882 .85882 .85882') + label('B')),
      'Concrete.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 21001 }])
    expect(result.tiles).toHaveLength(1)
  })

  it('handles reversed paths and repeated painted end caps without duplicate pieces', async () => {
    const commands =
      column('end', 1, true, true) + shape(caps.end[0], '.2 .2 .2', 1)
    const result = await readVirtualscapePdf(
      pdf(grid() + commands),
      'Duplicate ink.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 16103, rotation: 1 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
  })

  it.each([0, 1, 2, 3, 4, 5])(
    'reads arch facing %i and flags unobservable door presence',
    async (rotation) => {
      const result = await readVirtualscapePdf(
        pdf(
          grid(2) +
            arch.map((p) => shape(p, '.2 .2 .2', rotation, 3)).join(' '),
        ),
        'Arches.pdf',
      )
      expect(result.tiles).toMatchObject([
        { type: 16401, rotation, posX: 3, posY: 2, posZ: 1 },
      ])
      expect(result.tiles).toHaveLength(1)
      expect(result.ambiguous).toBe(1)
      expect(result.notes).toContain(
        'does not establish whether its door is present',
      )
      expect(result.unexplained).toBe(0)
    },
  )

  it('reads the shorter diagonal outline used by old VirtualScape', async () => {
    const old = [
      [
        [-0.5, -0.29],
        [0, -0.67],
        [0.44, -0.35],
        [0.44, -0.04],
        [1.22, 1.33],
        [1.44, 1.58],
        [1.44, 2.21],
        [0.94, 2.52],
        [1, 2.27],
        [1.33, 1.96],
        [0.056, -0.42],
        [-0.28, -0.23],
      ],
      [
        [-0.5, 0.27],
        [-0.22, 0.4],
        [0.44, 1.83],
        [0.44, 2.21],
        [0.56, 1.77],
        [-0.17, 0.33],
      ],
    ]
    const result = await readVirtualscapePdf(
      pdf(grid() + old.map((p) => shape(p, '.2 .2 .2')).join(' ')),
      'Old arch.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 16401, rotation: 1, posX: 3, posY: 2 },
    ])
    expect(result.tiles).toHaveLength(1)
  })

  it.each([16301, 16402])(
    'reads attachment %i in six facings at its host anchor',
    async (type) => {
      for (let rotation = 0; rotation < 6; rotation++) {
        const color = type === 16301 ? '.43137 .43137 .43137' : '.6902 .07843 0'
        const result = await readVirtualscapePdf(
          pdf(grid(6) + shape(attachment, color, rotation)),
          'Attachments.pdf',
        )
        expect(result.tiles).toMatchObject([
          { type, rotation, posX: 3, posY: 2, posZ: 5 },
        ])
        expect(result.tiles).toHaveLength(1)
        expect(result.tiles[0].colorf).toBe(
          type === 16301 ? 'rgba(110,110,110,0)' : 'rgba(176,20,0,0)',
        )
        expect(result.unexplained).toBe(0)
      }
    },
  )

  it('ignores faded castle symbols under a current castle piece', async () => {
    const faded =
      shape(hex, '.97255 .97255 .97255') +
      caps.end.map((p) => shape(p, '.83922 .83922 .83922', 0)).join(' ')
    const result = await readVirtualscapePdf(
      pdf(grid(2) + faded + column('corner', 2, false)),
      'Faded castle.pdf',
    )
    expect(result.tiles).toMatchObject([{ type: 16201, rotation: 2, posZ: 1 }])
    expect(result.tiles).toHaveLength(1)
    expect(result.unexplained).toBe(0)
    expect(result.notes).not.toContain('Castle arches')
  })

  it('keeps grid anchors and heights under stretched printing', async () => {
    const commands = `q 1.1 0 0 .92 5 8 cm ${grid(4)}${column('corner', 4, false)} Q`
    const result = await readVirtualscapePdf(
      pdf(commands),
      'Stretched castle.pdf',
    )
    expect(result.tiles).toMatchObject([
      { type: 16201, rotation: 4, posX: 3, posY: 2, posZ: 3 },
    ])
    expect(result.unexplained).toBe(0)
  })
})

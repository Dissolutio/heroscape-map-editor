import { getSymmetryImages, type SymmetryLayout } from '../data/symmetryGuide'

const HEX = 7.5
const WIDTH = 120
const HEIGHT = 96
const CENTER = { x: WIDTH / 2, y: HEIGHT / 2 }

// A 2-hex tile as [q, r], placed so its images never touch it or a mirror line
const TILE: Record<SymmetryLayout, readonly [number, number][]> = {
  halfTurn: [
    [-2, 3],
    [-1, 2],
  ],
  leftRight: [
    [-3, 1],
    [-3, 0],
  ],
  topBottom: [
    [-2, 3],
    [-1, 2],
  ],
  bothMirrors: [
    [-4, 2],
    [-3, 2],
  ],
  thirdTurns: [
    [-3, 3],
    [-2, 3],
  ],
  sixthTurns: [
    [-3, 3],
    [-2, 3],
  ],
}
const LONE_TILE: readonly [number, number][] = [
  [-1, 1],
  [0, 0],
]
/** How far each copy is turned, in degrees. */
const TURNS: Partial<Record<SymmetryLayout, number>> = {
  halfTurn: 180,
  thirdTurns: 120,
  sixthTurns: 60,
}

const toPixel = ([q, r]: readonly [number, number]) => ({
  x: CENTER.x + HEX * Math.sqrt(3) * (q + r / 2),
  y: CENTER.y + HEX * 1.5 * r,
})
const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
] as const

/** The corners of one outline around touching hexes, as an SVG path. */
function outline(hexes: readonly (readonly [number, number])[]) {
  const keys = new Set(hexes.map(String))
  // Corners in thirds of a hex, so shared corners are exactly equal
  const next = new Map<string, [number, number]>()
  let start: [number, number] = [0, 0]
  for (const [q, r] of hexes) {
    SIDES.forEach(([dq, dr], side) => {
      if (keys.has(String([q + dq, r + dr]))) return
      const [beforeQ, beforeR] = SIDES[(side + 5) % 6]
      const [afterQ, afterR] = SIDES[(side + 1) % 6]
      start = [3 * q + dq + beforeQ, 3 * r + dr + beforeR]
      next.set(String(start), [3 * q + dq + afterQ, 3 * r + dr + afterR])
    })
  }
  const points: string[] = []
  let point = start
  for (let count = 0; count < next.size; count++) {
    const { x, y } = toPixel([point[0] / 3, point[1] / 3])
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
    point = next.get(String(point)) ?? start
  }
  return `M${points.join('L')}Z`
}

function turnArrow(from: number, to: number, radius: number) {
  const at = (degrees: number, distance = radius) => {
    const angle = (Math.PI / 180) * degrees
    return [
      CENTER.x + distance * Math.cos(angle),
      CENTER.y + distance * Math.sin(angle),
    ]
  }
  const [x1, y1] = at(from)
  const [x2, y2] = at(to)
  const [ax, ay] = at(to - 9, radius - 4)
  const [bx, by] = at(to - 9, radius + 4)
  const large = to - from > 180 ? 1 : 0
  return `M${x1} ${y1}A${radius} ${radius} 0 ${large} 1 ${x2} ${y2}M${ax} ${ay}L${x2} ${y2}L${bx} ${by}`
}

/** What a symmetry layout does with one tile: its copies, and how they turn. */
export function SymmetryDiagram({
  layout,
}: {
  layout: SymmetryLayout | 'off'
}) {
  const tile = layout === 'off' ? LONE_TILE : TILE[layout]
  const images = new Map<string, readonly [number, number][]>()
  if (layout !== 'off') {
    const perHex = tile.map(([q, r]) =>
      getSymmetryImages({ q, r }, { q: 0, r: 0 }, layout),
    )
    perHex[0].forEach((_, index) => {
      const image = perHex.map(
        (all) => [all[index].q, all[index].r] as const,
      ) as [number, number][]
      images.set(String(image), image)
    })
  }
  const step = layout === 'off' ? undefined : TURNS[layout]
  const tileAngle = (() => {
    const points = tile.map(toPixel)
    const x = (points[0].x + points[1].x) / 2 - CENTER.x
    const y = (points[0].y + points[1].y) / 2 - CENTER.y
    return (Math.atan2(y, x) * 180) / Math.PI
  })()
  const radius = 5 * HEX
  const gap = step === 60 ? 21 : 30
  const hasVertical = layout === 'leftRight' || layout === 'bothMirrors'
  const hasHorizontal = layout === 'topBottom' || layout === 'bothMirrors'

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-24 w-[120px] max-w-full"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {[...images.values()].map((image) => (
        <path
          key={String(image)}
          d={outline(image)}
          fill="var(--accent)"
          stroke="var(--primary)"
          strokeDasharray="2.5 2.5"
        />
      ))}
      <path d={outline(tile)} fill="#259b48" stroke="var(--foreground)" />
      {step &&
        Array.from(
          { length: 360 / step },
          (_, index) => tileAngle + index * step,
        ).map((start) => (
          <path
            key={start}
            d={turnArrow(start + gap, start + step - gap, radius)}
            stroke="var(--foreground)"
            strokeWidth="1.25"
          />
        ))}
      {hasVertical && (
        <path
          d={`M${CENTER.x} 4V${HEIGHT - 4}`}
          stroke="var(--foreground)"
          strokeDasharray="0.1 4"
          strokeWidth="1.75"
        />
      )}
      {hasHorizontal && (
        <path
          d={`M10 ${CENTER.y}H${WIDTH - 10}`}
          stroke="var(--foreground)"
          strokeDasharray="0.1 4"
          strokeWidth="1.75"
        />
      )}
      {layout !== 'off' && (
        <>
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r="3.5"
            fill="var(--card)"
            stroke="var(--foreground)"
          />
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r="1.2"
            fill="var(--foreground)"
          />
        </>
      )}
    </svg>
  )
}

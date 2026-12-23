const VIEWBOX = { x: -22, y: -16, width: 264, height: 192 }
const DIAGRAM_WIDTH = 270
const DIAGRAM_HEIGHT = 195
const CENTER = { x: 110, y: 80 }
const HEX_RADIUS = 11
const HEX_WIDTH = Math.sqrt(3) * HEX_RADIUS
const ROW_HEIGHT = HEX_RADIUS * 1.5
/** The grid fades to nothing on this ellipse. */
const FADE = { x: 104, y: 74 }
/** Axial q,r of the hexes drawn as built land. */
const BUILT_HEXES = new Set([
  '0,0',
  '1,0',
  '-1,0',
  '0,-1',
  '1,-1',
  '-1,1',
  '2,-1',
])
/** The text color, so it shows in light and dark themes. */
const LINE = 'currentColor'

type DiagramHex = { key: string; points: string; opacity: number }

function hexPoints(x: number, y: number) {
  return [0, 1, 2, 3, 4, 5]
    .map((corner) => {
      const angle = (Math.PI / 180) * (60 * corner - 90)
      const pointX = x + HEX_RADIUS * Math.cos(angle)
      const pointY = y + HEX_RADIUS * Math.sin(angle)
      return `${pointX.toFixed(1)},${pointY.toFixed(1)}`
    })
    .join(' ')
}

function makeHexes() {
  const grid: DiagramHex[] = []
  const built: DiagramHex[] = []
  for (let r = -5; r <= 5; r++) {
    for (let q = -9; q <= 9; q++) {
      const dx = HEX_WIDTH * (q + r / 2)
      const dy = ROW_HEIGHT * r
      const distance = Math.hypot(dx / FADE.x, dy / FADE.y)
      if (distance >= 1) continue
      const key = `${q},${r}`
      const hex = {
        key,
        points: hexPoints(CENTER.x + dx, CENTER.y + dy),
        opacity: Number(Math.min(0.75, (1 - distance) * 1.1).toFixed(2)),
      }
      if (BUILT_HEXES.has(key)) built.push(hex)
      else grid.push(hex)
    }
  }
  return { grid, built }
}

const HEXES = makeHexes()
/** Chevrons on the four sides, pointing away from the built land. */
const ARROWS = [
  { angle: 0, offset: 112 },
  { angle: 90, offset: 84 },
  { angle: 180, offset: 112 },
  { angle: 270, offset: 84 },
]

/** A few built hexes on a grid that fades out and keeps going. */
export function InfiniteMapDiagram({ ariaLabel }: { ariaLabel: string }) {
  return (
    <svg
      aria-label={ariaLabel}
      data-testid="infinite-map-diagram"
      height={DIAGRAM_HEIGHT}
      role="img"
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`}
      width={DIAGRAM_WIDTH}
      xmlns="http://www.w3.org/2000/svg"
      style={{ maxWidth: '100%', overflow: 'visible' }}
    >
      <g fill="none" stroke={LINE} strokeWidth="1">
        {HEXES.grid.map((hex) => (
          <polygon
            key={hex.key}
            points={hex.points}
            strokeOpacity={hex.opacity}
          />
        ))}
      </g>
      <g
        fill={LINE}
        fillOpacity="0.28"
        stroke={LINE}
        strokeLinejoin="round"
        strokeWidth="1.5"
      >
        {HEXES.built.map((hex) => (
          <polygon key={hex.key} points={hex.points} />
        ))}
      </g>
      <g
        fill="none"
        stroke={LINE}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      >
        {ARROWS.map(({ angle, offset }) => (
          <path
            key={angle}
            d="M -3 -7 L 4 0 L -3 7"
            transform={`translate(${CENTER.x} ${CENTER.y}) rotate(${angle}) translate(${offset} 0)`}
          />
        ))}
      </g>
    </svg>
  )
}

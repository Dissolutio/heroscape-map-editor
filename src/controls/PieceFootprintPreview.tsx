import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import useBoundStore from '../store/store'
import { HexTerrain } from '../types'
import { svgColors } from '../world/maphex/hexColors'

export function usePieceColor(id: string) {
  return useBoundStore((s) => {
    const terrain = piecesSoFar[id]?.terrain
    if (terrain === HexTerrain.generic) return s.genericSolidCapColor
    if (terrain === HexTerrain.genericFluid) return s.genericFluidCapColor
    return terrain ? (svgColors[terrain] ?? 'currentColor') : 'currentColor'
  })
}

export function footprint(id: string, rotation: number) {
  const piece = piecesSoFar[id]
  if (!piece) return []
  return getPieceTemplateCoords({
    clickedHex: { q: 0, r: 0, s: 0 },
    rotation,
    template: piece.template,
    isVsTile: Boolean(piece.landPrefix),
  }).map(({ q, r }) => ({ x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r }))
}

export function FootprintPolygons({
  centers,
  fill = 'currentColor',
}: {
  centers: ReturnType<typeof footprint>
  fill?: string
}) {
  return centers.map(({ x, y }) => (
    <polygon
      key={`${x}:${y}`}
      points={Array.from({ length: 6 }, (_, index) => {
        const angle = ((30 + 60 * index) * Math.PI) / 180
        return `${x + Math.cos(angle)},${y + Math.sin(angle)}`
      }).join(' ')}
      fill={fill}
      stroke="var(--foreground)"
      strokeWidth="0.1"
    />
  ))
}

export function footprintPreviewSize(count: number) {
  return Math.min(35, 17 + 3.5 * Math.sqrt(count))
}

export function PieceFootprintPreview({
  inventoryID,
  rotation,
  sized = false,
}: {
  inventoryID: string
  rotation: number
  sized?: boolean
}) {
  const color = usePieceColor(inventoryID)
  const coords = footprint(inventoryID, rotation)
  const centers = coords.length ? coords : [{ x: 0, y: 0 }]
  const xs = centers.map(({ x }) => x)
  const ys = centers.map(({ y }) => y)
  const minX = Math.min(...xs) - 1.08
  const minY = Math.min(...ys) - 1.08
  const width = Math.max(...xs) + 1.08 - minX
  const height = Math.max(...ys) + 1.08 - minY
  const size = sized ? footprintPreviewSize(centers.length) : undefined
  return (
    <svg
      aria-hidden="true"
      className="piece-footprint-preview"
      width={size}
      height={size}
      viewBox={`${minX} ${minY} ${width} ${height}`}
    >
      <FootprintPolygons centers={centers} fill={color} />
    </svg>
  )
}

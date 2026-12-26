import { useShallow } from 'zustand/react/shallow'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { getLandHexColors } from '../world/models/landHexInstances'
import { footprint } from './PieceFootprintPreview'

/** The size of a cap within its hex, as the Low map draws solid and fluid. */
const SOLID_CAP = 0.86
const FLUID_CAP = 0.9

/** A land piece's colors on the Low map: its caps, and the tile under them. */
export function useLandColors(id: string) {
  return useBoundStore(
    useShallow((s) => getLandHexColors(piecesSoFar[id]?.terrain ?? '', s)),
  )
}

const hexPoints = (x: number, y: number, size: number) =>
  Array.from({ length: 6 }, (_, index) => {
    const angle = ((30 + 60 * index) * Math.PI) / 180
    return `${x + Math.cos(angle) * size},${y + Math.sin(angle) * size}`
  }).join(' ')

/** A land tile as the Low map draws it, seen from above. */
export function LandTileIcon({ id }: { id: string }) {
  const { cap, side, isFluid } = useLandColors(id)
  const centers = footprint(id, 0)
  const xs = centers.map(({ x }) => x)
  const ys = centers.map(({ y }) => y)
  const minX = Math.min(...xs) - 1.08
  const minY = Math.min(...ys) - 1.08
  const width = Math.max(...xs) + 1.08 - minX
  const height = Math.max(...ys) + 1.08 - minY
  return (
    <svg
      aria-hidden="true"
      className="land-tile-icon size-6 shrink-0"
      viewBox={`${minX} ${minY} ${width} ${height}`}
    >
      {/* All outlines first: the tile covers them where its hexes meet. */}
      {centers.map(({ x, y }) => (
        <polygon
          key={`outline ${x}:${y}`}
          points={hexPoints(x, y, 1)}
          stroke="var(--foreground)"
          strokeWidth="0.14"
        />
      ))}
      {centers.map(({ x, y }) => (
        <polygon
          key={`tile ${x}:${y}`}
          points={hexPoints(x, y, 1)}
          fill={side}
          stroke={side}
          strokeWidth="0.02"
        />
      ))}
      {centers.map(({ x, y }) => (
        <polygon
          key={`cap ${x}:${y}`}
          points={hexPoints(x, y, isFluid ? FLUID_CAP : SOLID_CAP)}
          fill={cap}
        />
      ))}
    </svg>
  )
}

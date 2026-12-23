import { useEffect, useMemo } from 'react'
import { Float32BufferAttribute, BufferGeometry } from 'three'
import type { BoardHexes } from '../types'
import { isFluidTerrainHex } from '../utils/board-utils'
import {
  HEXGRID_EMPTYHEX_HEIGHT,
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import { getBirdsEyeGridHexes } from '../data/birdsEyeGrid'
import { useResolvedTheme } from '../hooks/useResolvedTheme'

const HEX_SIDES = 6
const LIGHT_GRID_COLOR = '#596b63'
const DARK_GRID_COLOR = '#a9bdad'

function getGridSurfaceY(terrain: string, y: number) {
  if (terrain === 'empty') return y + HEXGRID_EMPTYHEX_HEIGHT / 2 + 0.001
  if (isFluidTerrainHex(terrain)) {
    return (
      y -
      (HEXGRID_HEX_HEIGHT - HEXGRID_HEX_HEIGHT * HEXGRID_HEXCAP_FLUID_SCALE) +
      0.002
    )
  }
  return y + HEXGRID_HEXCAP_HEIGHT / 2 + 0.002
}

function makeGridGeometry(hexes: ReturnType<typeof getBirdsEyeGridHexes>) {
  const positions: number[] = []
  const seenEdges = new Set<string>()

  for (const hex of hexes) {
    const { x, y, z } = getBoardHex3DCoords(hex)
    const surfaceY = getGridSurfaceY(hex.terrain, y)
    const vertices = Array.from({ length: HEX_SIDES }, (_, side) => {
      const angle = (side * Math.PI) / 3
      return [
        x + HEXGRID_HEX_RADIUS * Math.sin(angle),
        surfaceY,
        z + HEXGRID_HEX_RADIUS * Math.cos(angle),
      ]
    })

    for (let side = 0; side < HEX_SIDES; side++) {
      const first = vertices[side]
      const second = vertices[(side + 1) % HEX_SIDES]
      const keyFor = (point: number[]) =>
        point.map((value) => value.toFixed(5)).join(',')
      const firstKey = keyFor(first)
      const secondKey = keyFor(second)
      const edgeKey =
        firstKey < secondKey
          ? `${firstKey}|${secondKey}`
          : `${secondKey}|${firstKey}`
      if (seenEdges.has(edgeKey)) continue
      seenEdges.add(edgeKey)
      positions.push(...first, ...second)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return geometry
}

export function BirdsEyeGridLines({
  boardHexes,
  displayedLevels,
  viewingLevel,
  includeEmptyTable,
  enabled,
}: {
  boardHexes: BoardHexes
  displayedLevels: ReadonlyMap<string, number>
  viewingLevel: number
  includeEmptyTable: boolean
  enabled: boolean
}) {
  const theme = useResolvedTheme()
  const geometry = useMemo(
    () =>
      makeGridGeometry(
        getBirdsEyeGridHexes(
          boardHexes,
          displayedLevels,
          viewingLevel,
          includeEmptyTable,
        ),
      ),
    [boardHexes, displayedLevels, includeEmptyTable, viewingLevel],
  )
  useEffect(() => () => geometry.dispose(), [geometry])

  if (!enabled || geometry.getAttribute('position').count === 0) return null
  return (
    <lineSegments
      geometry={geometry}
      dispose={null}
      renderOrder={1000}
      raycast={() => undefined}
      userData={{ birdsEyeGridLines: true }}
    >
      <lineBasicMaterial
        color={theme === 'dark' ? DARK_GRID_COLOR : LIGHT_GRID_COLOR}
        depthTest
        depthWrite={false}
        opacity={0.65}
        toneMapped={false}
        transparent
      />
    </lineSegments>
  )
}

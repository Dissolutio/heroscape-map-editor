import { Html } from '@react-three/drei'
import { useCallback, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { placeLabel } from '../data/labelPlacement'
import type { PlacementPreviewProblem } from '../data/placementPreview'
import type { CubeCoordinate } from '../types'
import { HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'

const FOOTPRINT_RADIUS = HEXGRID_HEX_RADIUS * 0.94

type Props = {
  problem: PlacementPreviewProblem
  footprintHexes: (CubeCoordinate & { altitude: number })[]
  fallbackHex: CubeCoordinate & { altitude: number }
  anchor: { x: number; z: number }
  onActivate?: () => void
}

export function PlacementPreviewReason({
  problem,
  footprintHexes,
  fallbackHex,
  anchor,
  onActivate,
}: Props) {
  const labelRef = useRef<HTMLElement | null>(null)
  const footprint = useMemo(
    () => (footprintHexes.length ? footprintHexes : [fallbackHex]),
    [fallbackHex, footprintHexes],
  )

  const calculatePosition = useCallback(
    (
      _object: unknown,
      camera: Parameters<typeof project>[1],
      size: {
        width: number
        height: number
      },
    ) => {
      const screenBounds = (hexes: Props['footprintHexes']) => {
        const points = hexes.flatMap((hex) => {
          const center = getBoardHex3DCoords(hex)
          // Pointy-top hexes, as the map draws them.
          return Array.from({ length: 6 }, (_, index) =>
            project(
              new Vector3(
                center.x + FOOTPRINT_RADIUS * Math.sin((index * Math.PI) / 3),
                center.y + 0.02,
                center.z + FOOTPRINT_RADIUS * Math.cos((index * Math.PI) / 3),
              ),
              camera,
              size,
            ),
          )
        })
        return {
          left: Math.min(...points.map((point) => point.x)),
          right: Math.max(...points.map((point) => point.x)),
          top: Math.min(...points.map((point) => point.y)),
          bottom: Math.max(...points.map((point) => point.y)),
        }
      }
      const label = labelRef.current?.getBoundingClientRect()
      const position = placeLabel({
        footprint: screenBounds(footprint),
        pointed: screenBounds([fallbackHex]),
        label: {
          width: label?.width ?? Math.min(260, size.width - 16),
          height: label?.height ?? 44,
        },
        view: size,
      })
      return [position.left, position.top]
    },
    [fallbackHex, footprint],
  )

  const position = getBoardHex3DCoords(fallbackHex)

  return (
    <Html
      calculatePosition={calculatePosition}
      // Recompute every frame. By default drei only does so when the camera
      // or the anchor moves, so a new or longer message would keep the place
      // worked out for the old size.
      eps={-1}
      // Not the `pointerEvents` prop: drei only applies that in transform mode,
      // and a wrapper that takes the pointer cancels drags and blocks clicks.
      style={{ pointerEvents: 'none' }}
      position={[anchor.x, position.y, anchor.z]}
      zIndexRange={[100, 100]}
    >
      {onActivate ? (
        <button
          ref={(element) => {
            labelRef.current = element
          }}
          type="button"
          className="placement-preview-reason placement-preview-reason--action"
          data-conflict-inspection-button=""
          aria-label={`Inspect conflict. ${problem.text}`}
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onActivate()
          }}
        >
          {problem.text}
        </button>
      ) : (
        <div
          ref={(element) => {
            labelRef.current = element
          }}
          className={`placement-preview-reason placement-preview-reason--${problem.kind}`}
          data-testid="placement-preview-reason"
          role="status"
        >
          {problem.text}
        </div>
      )}
    </Html>
  )
}

function project(
  point: Vector3,
  camera: Parameters<typeof Vector3.prototype.project>[0],
  size: { width: number; height: number },
) {
  const projected = point.project(camera)
  return {
    x: ((projected.x + 1) * size.width) / 2,
    y: ((1 - projected.y) * size.height) / 2,
  }
}

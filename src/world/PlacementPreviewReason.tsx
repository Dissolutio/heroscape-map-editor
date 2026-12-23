import { Html } from '@react-three/drei'
import { useCallback, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import type { PlacementPreviewProblem } from '../data/placementPreview'
import type { CubeCoordinate } from '../types'
import { HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'

const FOOTPRINT_RADIUS = HEXGRID_HEX_RADIUS * 0.94
const LABEL_GAP = 8
const MAP_GAP = 8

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
      const points = footprint.flatMap((hex) => {
        const center = getBoardHex3DCoords(hex)
        return Array.from({ length: 6 }, (_, index) =>
          project(
            new Vector3(
              center.x + FOOTPRINT_RADIUS * Math.cos((index * Math.PI) / 3),
              center.y + 0.02,
              center.z + FOOTPRINT_RADIUS * Math.sin((index * Math.PI) / 3),
            ),
            camera,
            size,
          ),
        )
      })
      const bounds = {
        left: Math.min(...points.map((point) => point.x)),
        right: Math.max(...points.map((point) => point.x)),
        top: Math.min(...points.map((point) => point.y)),
        bottom: Math.max(...points.map((point) => point.y)),
      }
      const label = labelRef.current?.getBoundingClientRect()
      const width = Math.min(label?.width ?? 220, size.width - MAP_GAP * 2)
      const height = label?.height ?? 28
      const pointer = project(new Vector3(anchor.x, 0, anchor.z), camera, size)
      const clamp = (value: number, max: number) =>
        Math.max(MAP_GAP, Math.min(value, max - MAP_GAP))
      const candidates = [
        {
          left: (bounds.left + bounds.right - width) / 2,
          top: bounds.top - height - LABEL_GAP,
        },
        {
          left: bounds.right + LABEL_GAP,
          top: (bounds.top + bounds.bottom - height) / 2,
        },
        {
          left: (bounds.left + bounds.right - width) / 2,
          top: bounds.bottom + LABEL_GAP,
        },
        {
          left: bounds.left - width - LABEL_GAP,
          top: (bounds.top + bounds.bottom - height) / 2,
        },
      ]
        .map(({ left, top }) => ({
          left: clamp(left, size.width),
          top: clamp(top, size.height),
        }))
        .filter(
          ({ left, top }) =>
            left + width <= bounds.left ||
            left >= bounds.right ||
            top + height <= bounds.top ||
            top >= bounds.bottom,
        )
        .sort(
          (first, second) =>
            Math.hypot(first.left - pointer.x, first.top - pointer.y) -
            Math.hypot(second.left - pointer.x, second.top - pointer.y),
        )
      const position = candidates[0] ?? {
        left: MAP_GAP,
        top: MAP_GAP,
      }
      return [position.left, position.top]
    },
    [anchor, footprint],
  )

  const position = getBoardHex3DCoords(fallbackHex)

  return (
    <Html
      calculatePosition={calculatePosition}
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

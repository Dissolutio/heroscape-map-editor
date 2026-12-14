import { useEffect, useMemo, useState } from 'react'
import { BufferGeometry, DoubleSide, Float32BufferAttribute } from 'three'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getSurfaceAltitudeByPieceUID } from '../utils/map-utils'
import {
  getUnsupportedMarkerHexes,
  markerWorldPoint,
} from './unsupportedMarker'

const noRaycast = () => undefined

const WARNING_TOKEN = '--warning'
export const WARNING_COLOR_FALLBACK = '#ffa726'
const DESTRUCTIVE_TOKEN = '--destructive'
export const DESTRUCTIVE_COLOR_FALLBACK = '#f44336'

export function UnsupportedOverlay() {
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const dragPreview = useBoundStore((s) => s.dragPreview)
  const [colors, setColors] = useState({
    warning: WARNING_COLOR_FALLBACK,
    destructive: DESTRUCTIVE_COLOR_FALLBACK,
  })
  useEffect(() => {
    if (
      typeof document === 'undefined' ||
      typeof getComputedStyle !== 'function'
    ) {
      return
    }
    const styles = getComputedStyle(document.documentElement)
    setColors({
      warning:
        styles.getPropertyValue(WARNING_TOKEN).trim() || WARNING_COLOR_FALLBACK,
      destructive:
        styles.getPropertyValue(DESTRUCTIVE_TOKEN).trim() ||
        DESTRUCTIVE_COLOR_FALLBACK,
    })
  }, [])
  const { amber, red } = useMemo(() => {
    const amberPositions: number[] = []
    const redPositions: number[] = []
    const unsupported = new Set(
      dragPreview?.unsupportedPieceUIDs ?? unsupportedPieceUIDs,
    )
    const conflicts = new Set(conflictedPieceUIDs)
    const moving = new Set(dragPreview?.members?.map((member) => member.uid))
    if (dragPreview) moving.add(dragPreview.uid)
    const surfaces = getSurfaceAltitudeByPieceUID(boardHexes)
    for (const piece of boardPieces) {
      if (moving.has(piece.uid)) continue
      const definition = piecesSoFar[piece.inventoryID]
      if (!definition) continue
      const land =
        isSolidTerrainHex(definition.terrain) ||
        isFluidTerrainHex(definition.terrain)
      const showAmber = unsupported.has(piece.uid) && land
      const showRed = conflicts.has(piece.uid) && unsupported.has(piece.uid)
      if (!showAmber && !showRed) continue
      for (const hex of getUnsupportedMarkerHexes(piece, surfaces)) {
        if (hex.altitude > viewingLevel) continue
        const { x, y, z } = markerWorldPoint(hex)
        if (showAmber) {
          const r = HEXGRID_HEX_RADIUS * 0.39
          const w = HEXGRID_HEX_RADIUS * 0.035
          for (const direction of [-1, 1]) {
            const start = [x - r, z - r * direction]
            const end = [x + r, z + r * direction]
            const dx = w * direction
            const dz = -w
            amberPositions.push(
              start[0] + dx,
              y,
              start[1] + dz,
              start[0] - dx,
              y,
              start[1] - dz,
              end[0] + dx,
              y,
              end[1] + dz,
              start[0] - dx,
              y,
              start[1] - dz,
              end[0] - dx,
              y,
              end[1] - dz,
              end[0] + dx,
              y,
              end[1] + dz,
            )
          }
        }
        if (showRed) {
          const radius = HEXGRID_HEX_RADIUS * 0.9
          for (let i = 0; i < 6; i++) {
            const a = ((i * 60 + 30) * Math.PI) / 180
            const b = (((i + 1) * 60 + 30) * Math.PI) / 180
            redPositions.push(
              x + Math.cos(a) * radius,
              y,
              z + Math.sin(a) * radius,
              x + Math.cos(b) * radius,
              y,
              z + Math.sin(b) * radius,
            )
          }
        }
      }
    }
    const geometry = (positions: number[]) => {
      const result = new BufferGeometry()
      result.setAttribute('position', new Float32BufferAttribute(positions, 3))
      return result
    }
    return { amber: geometry(amberPositions), red: geometry(redPositions) }
  }, [
    boardPieces,
    boardHexes,
    unsupportedPieceUIDs,
    conflictedPieceUIDs,
    viewingLevel,
    dragPreview,
  ])
  useEffect(
    () => () => {
      amber.dispose()
      red.dispose()
    },
    [amber, red],
  )

  return (
    <>
      <mesh
        geometry={amber}
        raycast={noRaycast}
        frustumCulled={false}
        renderOrder={24}
      >
        <meshBasicMaterial
          color={colors.warning}
          side={DoubleSide}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <lineSegments
        geometry={red}
        raycast={noRaycast}
        frustumCulled={false}
        renderOrder={23}
      >
        <lineBasicMaterial
          color={colors.destructive}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
    </>
  )
}

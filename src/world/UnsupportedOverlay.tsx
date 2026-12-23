import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'
import {
  isPlacedPieceVisibleAtLevel,
  shouldRenderPlacedPiece,
} from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import {
  getBoardHex3DCoords,
  getSurfaceAltitudeByPieceUID,
} from '../utils/map-utils'
import { getPieceOutlineEdges } from './PieceOutlineLayer'
import { PlacementPreviewReason } from './PlacementPreviewReason'
import { getUnsupportedMarkerHexes } from './unsupportedMarker'

const noRaycast = () => undefined
export const WARNING_COLOR_FALLBACK = '#ffa726'
export const DESTRUCTIVE_COLOR_FALLBACK = '#f44336'

export function UnsupportedOverlay({
  flat,
  visibility,
}: {
  flat: boolean
  visibility?: ReadonlyMap<string, BirdsEyeVisibility>
}) {
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const conflicts = useBoundStore((s) => s.conflictedPieceUIDs)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const drag = useBoundStore((s) => s.dragPreview)
  const showZones = useBoundStore((s) => s.isShowStartZones)
  const showGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const theme = useBoundStore((s) => s.theme)
  const surfaces = useMemo(
    () => getSurfaceAltitudeByPieceUID(boardHexes),
    [boardHexes],
  )
  const outline = useMemo(() => {
    const styles = getComputedStyle(document.documentElement)
    const warning = new Color(
      styles.getPropertyValue('--warning').trim() || WARNING_COLOR_FALLBACK,
    )
    const destructive = new Color(
      styles.getPropertyValue('--destructive').trim() ||
        DESTRUCTIVE_COLOR_FALLBACK,
    )
    const unsupported = new Set(
      drag?.unsupportedPieceUIDs ?? unsupportedPieceUIDs,
    )
    const conflicted = new Set(conflicts)
    const moving = new Set(drag?.members?.map((member) => member.uid))
    if (drag) moving.add(drag.uid)
    const positions: number[] = []
    const colors: number[] = []
    for (const piece of boardPieces) {
      if (
        (!unsupported.has(piece.uid) && !conflicted.has(piece.uid)) ||
        moving.has(piece.uid) ||
        visibility?.get(piece.uid) === 'hidden' ||
        !shouldRenderPlacedPiece(piece, showZones, showGlyphs) ||
        (!visibility &&
          !isPlacedPieceVisibleAtLevel(piece, viewingLevel, cameraMode))
      )
        continue
      const dashed = !conflicted.has(piece.uid)
      const color = dashed ? warning : destructive
      for (const { start, end } of getPieceOutlineEdges(
        piece,
        surfaces,
        flat,
      )) {
        const dx = end.x - start.x
        const dz = end.z - start.z
        const length = Math.hypot(dx, dz)
        if (!length) continue
        const x = start.x - (dz * 0.1) / length
        const z = start.z + (dx * 0.1) / length
        const y = start.y + 0.012
        const count = dashed ? Math.max(1, Math.ceil(length / 0.28)) : 1
        for (let index = 0; index < count; index++) {
          const a = index / count
          const b = (index + (dashed ? 0.58 : 1)) / count
          positions.push(x + dx * a, y, z + dz * a, x + dx * b, y, z + dz * b)
          colors.push(color.r, color.g, color.b, color.r, color.g, color.b)
        }
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    return { geometry, theme }
  }, [
    boardPieces,
    conflicts,
    unsupportedPieceUIDs,
    drag,
    visibility,
    showZones,
    showGlyphs,
    viewingLevel,
    cameraMode,
    surfaces,
    flat,
    theme,
  ])
  useEffect(() => () => outline.geometry.dispose(), [outline])
  return (
    <>
      <lineSegments
        geometry={outline.geometry}
        raycast={noRaycast}
        frustumCulled={false}
        renderOrder={24}
        userData={{ problemOutlines: true }}
      >
        <lineBasicMaterial vertexColors depthWrite={false} toneMapped={false} />
      </lineSegments>
      <HoveredPieceProblem surfaces={surfaces} />
    </>
  )
}

function HoveredPieceProblem({
  surfaces,
}: {
  surfaces: ReadonlyMap<string, number>
}) {
  const { gl } = useThree()
  const [mouse, setMouse] = useState(false)
  const uid = useBoundStore((s) => s.hoveredPieceID)
  const dragging = useBoundStore(
    (s) => s.isDraggingPiece || Boolean(s.dragPreview),
  )
  const pieces = useBoundStore((s) => s.boardPieces)
  const hexes = useBoundStore((s) => s.boardHexes)
  const conflicted = useBoundStore((s) => s.conflictedPieceUIDs)
  const unsupported = useBoundStore((s) => s.unsupportedPieceUIDs)
  useEffect(() => {
    const pointer = (event: PointerEvent) =>
      setMouse(event.pointerType === 'mouse')
    const leave = () => setMouse(false)
    gl.domElement.addEventListener('pointermove', pointer, true)
    gl.domElement.addEventListener('pointerdown', pointer, true)
    gl.domElement.addEventListener('pointerleave', leave)
    return () => {
      gl.domElement.removeEventListener('pointermove', pointer, true)
      gl.domElement.removeEventListener('pointerdown', pointer, true)
      gl.domElement.removeEventListener('pointerleave', leave)
    }
  }, [gl])
  if (
    !mouse ||
    dragging ||
    (!conflicted.includes(uid) && !unsupported.includes(uid))
  )
    return null
  const piece = pieces.find((piece) => piece.uid === uid)
  if (!piece) return null
  const problem = getSelectedPieceProblem(
    { boardHexes: hexes, boardPieces: pieces },
    [piece],
    conflicted,
    unsupported,
  )
  const footprintHexes = getUnsupportedMarkerHexes(piece, surfaces)
  const fallbackHex = footprintHexes[0]
  if (!problem || !fallbackHex) return null
  return (
    <PlacementPreviewReason
      anchor={getBoardHex3DCoords(fallbackHex)}
      fallbackHex={fallbackHex}
      footprintHexes={footprintHexes}
      problem={problem}
    />
  )
}

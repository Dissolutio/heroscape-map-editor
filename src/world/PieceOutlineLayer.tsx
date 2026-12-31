import { useEffect, useLayoutEffect, useMemo } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Vector3,
} from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  isPlacedPieceVisibleAtLevel,
  shouldRenderPlacedPiece,
} from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import { getSurfaceAltitudeByPieceUID } from '../utils/map-utils'
import { getPieceOutlineEdges } from './pieceOutlineGeometry'
import { useConflictInspection } from './conflictInspection'
import {
  getOutlineMotion,
  subscribeToMotionFrames,
  usePieceMotionUIDs,
} from './PieceMotionLayer'

const ignoreRaycast = () => undefined

export function PieceOutlineLayer({
  flat,
  visibility,
}: {
  flat: boolean
  visibility?: ReadonlyMap<string, BirdsEyeVisibility> | null
}) {
  const pieces = useBoundStore((s) => s.boardPieces)
  const hexes = useBoundStore((s) => s.boardHexes)
  const selected = useBoundStore((s) => s.selectedPieceIDs)
  const hovered = useBoundStore((s) => s.hoveredPieceID)
  const isMovePiecesEnabled = useBoundStore((s) => s.isMovePiecesEnabled)
  const level = useBoundStore((s) => s.viewingLevel)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const showGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const showZones = useBoundStore((s) => s.isShowStartZones)
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const theme = useBoundStore((s) => s.theme)
  const drag = useBoundStore((s) => s.dragPreview)
  const moving = usePieceMotionUIDs()
  const inspectionPieces = useConflictInspection()?.pieces
  const piecesByUID = useMemo(
    () => new Map(pieces.map((piece) => [piece.uid, piece])),
    [pieces],
  )
  const surfaces = useMemo(() => getSurfaceAltitudeByPieceUID(hexes), [hexes])
  const batch = useMemo(() => {
    const styles = getComputedStyle(document.documentElement)
    const blue = new Color(styles.getPropertyValue('--piece-outline').trim())
    const white = new Color(
      styles.getPropertyValue('--piece-outline-contrast').trim(),
    )
    const positions: number[] = []
    const colors: number[] = []
    const selectedUIDs = new Set(selected)
    const outlinedUIDs: string[] = []
    const motionRanges: Array<{ uid: string; start: number; end: number }> = []
    const append = (
      start: Vector3,
      end: Vector3,
      offset: Vector3,
      color: Color,
    ) => {
      const a = start.clone().add(offset)
      const b = end.clone().add(offset)
      const c = end.clone().sub(offset)
      const d = start.clone().sub(offset)
      for (const point of [a, b, c, a, c, d]) {
        positions.push(point.x, point.y, point.z)
        colors.push(color.r, color.g, color.b)
      }
    }
    const dragging = new Set(drag?.members?.map(({ uid }) => uid))
    if (drag) dragging.add(drag.uid)
    const outlined = isMovePiecesEnabled ? [...selected, hovered] : selected
    for (const uid of new Set(outlined)) {
      const piece = piecesByUID.get(uid)
      if (
        !piece ||
        dragging.has(uid) ||
        inspectionPieces?.some(({ piece }) => piece.uid === uid) ||
        visibility?.get(uid) === 'hidden' ||
        !shouldRenderPlacedPiece(piece, showZones, showGlyphs) ||
        (!visibility && !isPlacedPieceVisibleAtLevel(piece, level, cameraMode))
      )
        continue
      const motion = getOutlineMotion(uid)
      const width =
        uid === selected[selected.length - 1]
          ? 0.055
          : selectedUIDs.has(uid)
            ? 0.041
            : 0.023
      const startVertex = positions.length / 3
      for (const { start, end } of getPieceOutlineEdges(
        motion?.piece ?? piece,
        motion ? motion.surfaces : surfaces,
        flat,
      )) {
        const normal = new Vector3(
          end.z - start.z,
          0,
          start.x - end.x,
        ).normalize()
        const stripe = normal.clone().multiplyScalar(width * 1.25)
        append(
          start.clone().add(stripe),
          end.clone().add(stripe),
          normal.clone().multiplyScalar(width * 0.28),
          white,
        )
        append(start, end, normal.multiplyScalar(width), blue)
        append(start, end, new Vector3(0, width * 0.75, 0), blue)
        const above = new Vector3(0, width * 0.95, 0)
        append(
          start.clone().add(above),
          end.clone().add(above),
          new Vector3(0, width * 0.14, 0),
          white,
        )
      }
      if (positions.length / 3 > startVertex) outlinedUIDs.push(uid)
      if (motion)
        motionRanges.push({
          uid,
          start: startVertex,
          end: positions.length / 3,
        })
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    return { geometry, positions, motionRanges, outlinedUIDs, theme, moving }
  }, [
    piecesByUID,
    inspectionPieces,
    surfaces,
    selected,
    hovered,
    isMovePiecesEnabled,
    level,
    cameraMode,
    showGlyphs,
    showZones,
    theme,
    visibility,
    flat,
    moving,
    drag,
  ])
  useEffect(() => () => batch.geometry.dispose(), [batch])
  useLayoutEffect(() => {
    if (!batch.motionRanges.length) return
    const attribute = batch.geometry.getAttribute('position')
    const point = new Vector3()
    return subscribeToMotionFrames((getMatrix) => {
      for (const { uid, start, end } of batch.motionRanges) {
        const matrix = getMatrix(uid)
        if (!matrix) continue
        for (let vertex = start; vertex < end; vertex++) {
          point.fromArray(batch.positions, vertex * 3).applyMatrix4(matrix)
          attribute.setXYZ(vertex, point.x, point.y, point.z)
        }
      }
      attribute.needsUpdate = true
    })
  }, [batch])
  if (isTakingPicture || !batch.positions.length) return null
  return (
    <mesh
      geometry={batch.geometry}
      raycast={ignoreRaycast}
      frustumCulled={false}
      // It writes no depth, so land drawn later would cover it. Without this,
      // land mounted after it does: on every switch from 2D to 3D.
      renderOrder={1}
      userData={{
        pieceOutlineUIDs: batch.outlinedUIDs,
        boxSelectionIgnore: true,
      }}
    >
      <meshBasicMaterial
        vertexColors
        side={DoubleSide}
        toneMapped={false}
        depthWrite={false}
      />
    </mesh>
  )
}

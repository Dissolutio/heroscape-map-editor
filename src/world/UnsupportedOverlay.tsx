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
import {
  getConflictPeerNames,
  getPlacedPieceConflicts,
  openConflictInspection,
  useConflictInspection,
} from './conflictInspection'
import { ConflictContactMarks } from './ConflictInspectionVisual'
import { getPieceOutlineEdges } from './pieceOutlineGeometry'
import { PlacementPreviewReason } from './PlacementPreviewReason'
import { getUnsupportedMarkerHexes } from './unsupportedMarker'

const noRaycast = () => undefined
export const WARNING_COLOR_FALLBACK = '#ffa726'
export const DESTRUCTIVE_COLOR_FALLBACK = '#f44336'

export function UnsupportedOverlay({
  unsupportedUIDs,
  flat,
  visibility,
}: {
  unsupportedUIDs: ReadonlySet<string>
  flat: boolean
  visibility?: ReadonlyMap<string, BirdsEyeVisibility>
}) {
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const conflicts = useBoundStore((s) => s.conflictedPieceUIDs)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const drag = useBoundStore((s) => s.dragPreview)
  const showZones = useBoundStore((s) => s.isShowStartZones)
  const showGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const theme = useBoundStore((s) => s.theme)
  const capture = useBoundStore((s) => s.isTakingPicture)
  const inspectionPieces = useConflictInspection()?.pieces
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
    const conflicted = new Set(conflicts)
    const moving = new Set(drag?.members?.map((member) => member.uid))
    if (drag) moving.add(drag.uid)
    const problemOutlineUIDs: string[] = []
    const positions: number[] = []
    const colors: number[] = []
    for (const piece of boardPieces) {
      if (
        (!unsupportedUIDs.has(piece.uid) && !conflicted.has(piece.uid)) ||
        moving.has(piece.uid) ||
        inspectionPieces?.some(
          ({ piece: subject }) => subject.uid === piece.uid,
        ) ||
        visibility?.get(piece.uid) === 'hidden' ||
        !shouldRenderPlacedPiece(piece, showZones, showGlyphs) ||
        (!visibility &&
          !isPlacedPieceVisibleAtLevel(piece, viewingLevel, cameraMode))
      )
        continue
      problemOutlineUIDs.push(piece.uid)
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
    return { geometry, theme, problemOutlineUIDs }
  }, [
    boardPieces,
    inspectionPieces,
    conflicts,
    unsupportedUIDs,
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
  if (capture) return null
  return (
    <>
      <lineSegments
        geometry={outline.geometry}
        raycast={noRaycast}
        frustumCulled={false}
        renderOrder={24}
        userData={{
          problemOutlineUIDs: outline.problemOutlineUIDs,
          boxSelectionIgnore: true,
        }}
      >
        <lineBasicMaterial vertexColors depthWrite={false} toneMapped={false} />
      </lineSegments>
      <PlacedPieceProblem
        surfaces={surfaces}
        flat={flat}
        unsupportedUIDs={unsupportedUIDs}
      />
    </>
  )
}

function PlacedPieceProblem({
  unsupportedUIDs,
  surfaces,
  flat,
}: {
  unsupportedUIDs: ReadonlySet<string>
  surfaces: ReadonlyMap<string, number>
  flat: boolean
}) {
  const { gl } = useThree()
  const [mouse, setMouse] = useState(false)
  const hovered = useBoundStore((s) => s.hoveredPieceID)
  const selected = useBoundStore((s) => s.selectedPieceIDs)
  const isTouchFirst = useBoundStore((s) => s.isTouchFirst)
  const inspection = useConflictInspection()
  const dragging = useBoundStore(
    (s) => s.isDraggingPiece || Boolean(s.dragPreview),
  )
  const pieces = useBoundStore((s) => s.boardPieces)
  const hexes = useBoundStore((s) => s.boardHexes)
  const conflicted = useBoundStore((s) => s.conflictedPieceUIDs)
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
  const activeSelection = [...selected]
    .reverse()
    .find((uid) => conflicted.includes(uid))
  const uid =
    mouse && (conflicted.includes(hovered) || unsupportedUIDs.has(hovered))
      ? hovered
      : activeSelection
  if (!uid || dragging || inspection) return null
  const piece = pieces.find((piece) => piece.uid === uid)
  if (!piece) return null
  const problem = getSelectedPieceProblem(
    { boardHexes: hexes, boardPieces: pieces },
    [piece],
    conflicted,
    [...unsupportedUIDs],
  )
  const footprintHexes = getUnsupportedMarkerHexes(piece, surfaces)
  const fallbackHex = footprintHexes[0]
  if (!problem || !fallbackHex) return null
  const isConflict = problem.kind === 'conflicted'
  const peers = isConflict ? getConflictPeerNames(uid) : []
  const canInspect = isConflict && selected.includes(uid)
  const contacts = isConflict
    ? getPlacedPieceConflicts(uid).flatMap(({ contacts }) => contacts)
    : []
  return (
    <>
      {contacts.length > 0 && (
        <ConflictContactMarks contacts={contacts} flat={flat} />
      )}
      {!isTouchFirst && (
        <PlacementPreviewReason
          anchor={getBoardHex3DCoords(fallbackHex)}
          fallbackHex={fallbackHex}
          footprintHexes={footprintHexes}
          problem={
            peers.length
              ? { ...problem, text: `Conflicted: ${peers.join(', ')}` }
              : problem
          }
          onActivate={
            canInspect ? () => openConflictInspection(uid) : undefined
          }
        />
      )}
    </>
  )
}

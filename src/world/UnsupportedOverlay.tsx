import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
} from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import { getSelectedPieceProblem } from '../data/selectedPieceProblem'
import {
  isPlacedPieceVisibleAtLevel,
  shouldRenderPlacedPiece,
} from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'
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
import {
  appendProblemOutlineBand,
  getOutlineMiters,
} from './unsupportedOutlineGeometry'
import { getUnsupportedMarkerHexes } from './unsupportedMarker'

const noRaycast = () => undefined
export const UNSUPPORTED_COLOR_FALLBACK = '#ffe000'
export const UNSUPPORTED_EDGE_COLOR_FALLBACK = '#332900'
export const DESTRUCTIVE_COLOR_FALLBACK = '#f44336'

const OUTLINE_BAND_WIDTH = 0.22
const OUTLINE_EDGE_WIDTH = 0.025
const OUTLINE_GAP = 0.018
const SELECTED_OUTLINE_GAP = 0.072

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
  const selected = useBoundStore((s) => s.selectedPieceIDs)
  const capture = useBoundStore((s) => s.isTakingPicture)
  const inspectionPieces = useConflictInspection()?.pieces
  const surfaces = useMemo(
    () => getSurfaceAltitudeByPieceUID(boardHexes),
    [boardHexes],
  )
  const outline = useMemo(() => {
    const styles = getComputedStyle(document.documentElement)
    const warning = new Color(
      styles.getPropertyValue('--unsupported-outline').trim() ||
        UNSUPPORTED_COLOR_FALLBACK,
    )
    const warningEdge = new Color(
      styles.getPropertyValue('--unsupported-outline-edge').trim() ||
        UNSUPPORTED_EDGE_COLOR_FALLBACK,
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
    const selectedUIDs = new Set(selected)
    const appendPieceOutline = (
      piece: (typeof boardPieces)[number],
      isConflict: boolean,
      alpha: number,
      pieceSurfaces = surfaces,
      useSelectedGap = true,
    ) => {
      problemOutlineUIDs.push(piece.uid)
      const gap =
        useSelectedGap && selectedUIDs.has(piece.uid)
          ? SELECTED_OUTLINE_GAP
          : OUTLINE_GAP
      const color = isConflict ? destructive : warning
      const edges = getPieceOutlineEdges(piece, pieceSurfaces, flat)
      const miters = getOutlineMiters(edges)
      for (const [index, edge] of edges.entries()) {
        if (!isConflict) {
          appendProblemOutlineBand(
            positions,
            colors,
            edge,
            warningEdge,
            alpha,
            gap + OUTLINE_BAND_WIDTH,
            OUTLINE_EDGE_WIDTH,
            miters[index],
          )
        }
        appendProblemOutlineBand(
          positions,
          colors,
          edge,
          color,
          alpha,
          gap,
          OUTLINE_BAND_WIDTH,
          miters[index],
        )
      }
    }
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
      const visibilityState = visibility?.get(piece.uid)
      const alpha =
        visibilityState === 'lower'
          ? 0.45
          : visibilityState === 'ghost'
            ? 0.3
            : 1
      appendPieceOutline(piece, conflicted.has(piece.uid), alpha)
    }
    const dragMembers =
      drag?.members ??
      (drag
        ? [
            {
              uid: drag.uid,
              previewBp: drag.previewBp,
              status: drag.status,
              unsupported: drag.unsupportedPieceUIDs?.includes(drag.uid),
            },
          ]
        : [])
    for (const member of dragMembers) {
      if (
        !member.previewBp ||
        (!member.unsupported && member.status !== 'conflict')
      )
        continue
      if (
        visibility?.get(member.uid) === 'hidden' ||
        inspectionPieces?.some(({ piece }) => piece.uid === member.uid) ||
        !shouldRenderPlacedPiece(member.previewBp, showZones, showGlyphs)
      )
        continue
      const previewSurfaces = new Map(surfaces)
      previewSurfaces.set(member.uid, member.previewBp.altitude + 1)
      appendPieceOutline(
        member.previewBp,
        member.status === 'conflict' || conflicted.has(member.uid),
        1,
        previewSurfaces,
        false,
      )
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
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
    selected,
  ])
  useEffect(() => () => outline.geometry.dispose(), [outline])
  if (capture) return null
  return (
    <>
      <mesh
        geometry={outline.geometry}
        raycast={noRaycast}
        frustumCulled={false}
        renderOrder={24}
        userData={{
          problemOutlineUIDs: outline.problemOutlineUIDs,
          boxSelectionIgnore: true,
        }}
      >
        <meshBasicMaterial
          vertexColors
          transparent
          side={DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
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
  const penMode = useBoundStore((s) => s.penMode)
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
  // With a piece in hand the notice lets the pointer through to the map
  const canInspect =
    isConflict && penMode === SELECT_PEN_MODE && selected.includes(uid)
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

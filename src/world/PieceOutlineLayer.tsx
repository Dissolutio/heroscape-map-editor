import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Vector3,
} from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  nodesForEdge,
  nodeToWorldPoint,
  type HexEdgeId,
} from '../data/hexGrid/edgesAndNodes'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import {
  isPlacedPieceVisibleAtLevel,
  shouldRenderPlacedPiece,
} from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import type { BoardPiece } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import {
  getBoardHex3DCoords,
  getSurfaceAltitudeByPieceUID,
  hexPoints3DFromCenter,
} from '../utils/map-utils'
import { getOutlineMotion, usePieceMotionUIDs } from './PieceMotionLayer'
import {
  getUnsupportedMarkerHexes,
  markerWorldPoint,
} from './unsupportedMarker'

const { topRight, bottomRight, bottom, bottomLeft, topLeft, top } =
  hexPoints3DFromCenter
const corners = [topRight, bottomRight, bottom, bottomLeft, topLeft, top]
const ignoreRaycast = () => undefined
type OutlineEdge = { start: Vector3; end: Vector3 }

export function getPieceOutlineEdges(
  piece: BoardPiece,
  surfaces: ReadonlyMap<string, number>,
  flat: boolean,
): OutlineEdge[] {
  const definition = piecesSoFar[piece.inventoryID]
  if (!definition) return []
  const cells = getPieceFootprintCells(piece)
  const edges = cells.filter(({ cell }) => cell.startsWith('edge:'))
  const marker = getUnsupportedMarkerHexes(piece, surfaces)[0]
  if (!marker) return []
  const height = flat
    ? getBoardHex3DCoords({
        ...marker,
        altitude: surfaces.get(piece.uid) ?? piece.altitude + 1,
      }).y + 0.045
    : markerWorldPoint(marker).y + 0.035
  if (
    edges.length &&
    cells.every(
      ({ cell, isBlocking }) => !cell.startsWith('hex:') || isBlocking,
    )
  ) {
    return [...new Set(edges.map(({ cell }) => cell))].map((cell) => {
      const [a, b] = nodesForEdge(cell as HexEdgeId).map((node) =>
        nodeToWorldPoint(node),
      )
      return {
        start: new Vector3(a.x, height, a.z),
        end: new Vector3(b.x, height, b.z),
      }
    })
  }
  const footprint = getPieceTemplateCoords({
    clickedHex: piece.pieceCoords,
    rotation: piece.rotation,
    template: definition.template,
    isVsTile: false,
  })
  const coords = footprint.length ? footprint : [piece.pieceCoords]
  const keys = new Set(coords.map(({ q, r }) => `${q},${r}`))
  return coords.flatMap((hex) => {
    const center = getBoardHex3DCoords({ ...hex, altitude: marker.altitude })
    return corners.flatMap((corner, side) => {
      const { q, r } = hexUtilsAdd(hex, HEX_DIRECTIONS[side])
      if (keys.has(`${q},${r}`)) return []
      const next = corners[(side + 1) % 6]
      return [
        {
          start: new Vector3(center.x + corner.x, height, center.z + corner.z),
          end: new Vector3(center.x + next.x, height, center.z + next.z),
        },
      ]
    })
  })
}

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
  const level = useBoundStore((s) => s.viewingLevel)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const showGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const showZones = useBoundStore((s) => s.isShowStartZones)
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const theme = useBoundStore((s) => s.theme)
  const drag = useBoundStore((s) => s.dragPreview)
  const moving = usePieceMotionUIDs()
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
    for (const uid of new Set([...selected, hovered])) {
      const piece = piecesByUID.get(uid)
      if (
        !piece ||
        dragging.has(uid) ||
        visibility?.get(uid) === 'hidden' ||
        !shouldRenderPlacedPiece(piece, showZones, showGlyphs) ||
        (!visibility && !isPlacedPieceVisibleAtLevel(piece, level, cameraMode))
      )
        continue
      const motion = getOutlineMotion(uid)
      const width =
        uid === selected[selected.length - 1]
          ? 0.055
          : selected.includes(uid)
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
      }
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
    return { geometry, positions, motionRanges, theme, moving }
  }, [
    piecesByUID,
    surfaces,
    selected,
    hovered,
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
  const point = useMemo(() => new Vector3(), [])
  useFrame(() => {
    if (!batch.motionRanges.length) return
    const attribute = batch.geometry.getAttribute('position')
    for (const { uid, start, end } of batch.motionRanges) {
      const matrix = getOutlineMotion(uid)?.matrix()
      if (!matrix) continue
      for (let vertex = start; vertex < end; vertex++) {
        point.fromArray(batch.positions, vertex * 3).applyMatrix4(matrix)
        attribute.setXYZ(vertex, point.x, point.y, point.z)
      }
    }
    attribute.needsUpdate = true
  })
  if (isTakingPicture || !batch.positions.length) return null
  return (
    <mesh
      geometry={batch.geometry}
      raycast={ignoreRaycast}
      frustumCulled={false}
      userData={{ pieceOutline: true }}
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

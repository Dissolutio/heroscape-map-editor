import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { Box3, Vector3 } from 'three'
import type { Group, InstancedMesh, Object3D, Object3DEventMap } from 'three'
import { PHONE_LANDSCAPE_QUERY } from '../controls/buildDock/layout'
import { getFitPadding } from '../controls/landscape/landscapeState'
import type { ContentBounds } from '../data/contentBounds'
import { getContentWorldBounds } from '../data/contentBounds'
import { getLaurAddonFootprint } from '../data/laurAddonFootprints'
import type { BoardHexes, BoardPieces } from '../types'
import { HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS } from './constants'
import { fitTiltedView } from './fitTiltedView'
import { getBoardHex3DCoords } from './map-utils'

// InstancedMesh caches its bounding volumes, so they go stale when a new map
// swaps in fresh instance matrices, which would frame the previous map's size.
const refreshInstancedBounds = (group: Group<Object3DEventMap>) => {
  group.updateWorldMatrix(true, true)
  group.traverse((object) => {
    const mesh = object as InstancedMesh
    if (mesh.isInstancedMesh) {
      mesh.computeBoundingBox()
      mesh.computeBoundingSphere()
    }
  })
}

/**
 * The current size of everything in the map group, with instanced bounds
 * refreshed, or null if the group is empty. Used to tell when a newly loaded
 * map has finished building before the camera frames it.
 */
export const getMapBoundsSize = (group: Group<Object3DEventMap>) => {
  refreshInstancedBounds(group)
  const box = new Box3().setFromObject(group)
  return box.isEmpty() ? null : box.getSize(new Vector3())
}

/** On a phone held sideways, controls float over the map's top and left. */
const getOverlayPadding = (target: Box3 | Object3D) => {
  if (!globalThis.window?.matchMedia?.(PHONE_LANDSCAPE_QUERY).matches) return
  const canvas = document.querySelector('.editor-canvas')
  if (!canvas) return
  const box = target instanceof Box3 ? target : new Box3().setFromObject(target)
  const size = box.getSize(new Vector3())
  return getFitPadding(
    { width: size.x, depth: size.z },
    { viewWidth: canvas.clientWidth, viewHeight: canvas.clientHeight },
    document.getElementById('root')?.dataset.hand === 'left',
  )
}

const fitCameraToBox = (
  controls: CameraControls | null,
  box: Box3 | Object3D,
) => {
  if (!controls) return
  // A locked camera gets no frame updates, so apply the fit now.
  const immediate = controls.enabled === false
  const padding = getOverlayPadding(box)
  // Bird's eye looks with north up, and there the library moves the other way.
  if (padding && controls.camera.up.y === 0) {
    const { paddingTop, ...sides } = padding
    controls.fitToBox(box, !immediate, {
      ...sides,
      paddingBottom: paddingTop,
    })
  } else if (padding) controls.fitToBox(box, !immediate, padding)
  else controls.fitToBox(box, !immediate)
  if (immediate) controls.update(0)
}

export const getContentBoundsBox = (contentBounds: ContentBounds) => {
  const { min, max } = getContentWorldBounds(contentBounds)
  return new Box3(
    new Vector3(min.x, min.y, min.z),
    new Vector3(max.x, max.y, max.z),
  )
}

/** Hexes in view, each way, that a small infinite map is framed with. */
const MIN_HEXES_IN_VIEW = 13
const MIN_VIEW_WIDTH = MIN_HEXES_IN_VIEW * 2 * HEXGRID_HEX_APOTHEM
const MIN_VIEW_LENGTH = MIN_HEXES_IN_VIEW * 1.5 * HEXGRID_HEX_RADIUS

/** Infinite maps have no table edge to frame, so leave room to build. */
export const getInfiniteMapViewBox = (contentBounds: ContentBounds) => {
  const box = getContentBoundsBox(contentBounds).expandByScalar(
    HEXGRID_HEX_RADIUS * 6,
  )
  const size = box.getSize(new Vector3())
  return box.expandByVector(
    new Vector3(
      Math.max(0, MIN_VIEW_WIDTH - size.x) / 2,
      0,
      Math.max(0, MIN_VIEW_LENGTH - size.z) / 2,
    ),
  )
}

export const zoomToMap = (
  mapGroupRef: RefObject<Group<Object3DEventMap>>,
  cameraControlsRef: RefObject<CameraControls>,
  width: number,
  length: number,
  isBirdsEye = false,
  contentBounds?: ContentBounds,
  firstFreeCameraEntry = false,
) => {
  if (mapGroupRef.current) {
    refreshInstancedBounds(mapGroupRef.current)
    const fitBox = contentBounds
      ? getInfiniteMapViewBox(contentBounds)
      : mapGroupRef.current
    const controls = cameraControlsRef.current
    if (!isBirdsEye && firstFreeCameraEntry) {
      if (controls) fitTiltedView(controls, fitBox)
      return
    }
    if (!isBirdsEye) {
      // fitToBox looks at the nearest face of the box, so turn to its top
      const x = Math.max(1, width)
      const z = Math.max(1, length)
      controls?.setPosition?.(x, x + z, z, true)
      controls?.rotateTo?.(0, 0, true)
    }
    fitCameraToBox(controls, fitBox)
  }
}

interface ZoomToPieceArgs {
  cameraControlsRef: RefObject<CameraControls>
  boardHexes: BoardHexes
  targetUID: string
  mapWidth: number
  mapLength: number
  isBirdsEye?: boolean
}

interface ZoomToPiecesArgs {
  cameraControlsRef: RefObject<CameraControls>
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  targetUIDs: string[]
  mapWidth: number
  mapLength: number
  isBirdsEye?: boolean
}

/**
 * Zoom the camera to focus on a specific piece on the map.
 * The camera frames the piece's occupied hexes so clipping planes stay correct.
 */
export const zoomToPiece = ({
  cameraControlsRef,
  boardHexes,
  targetUID,
  mapWidth,
  mapLength,
  isBirdsEye = false,
}: ZoomToPieceArgs) => {
  const pieceHexes = Object.values(boardHexes).filter(
    (hex) => hex.boardPieceUID === targetUID,
  )
  if (!pieceHexes.length) {
    return
  }

  const box = new Box3()
  for (const hex of pieceHexes) {
    const { x, y, z } = getBoardHex3DCoords(hex)
    box.expandByPoint(new Vector3(x, y, z))
  }

  // Give a little breathing room around the piece so the camera doesn't clip it.
  box.expandByScalar(HEXGRID_HEX_RADIUS * 5)

  if (!isBirdsEye) {
    cameraControlsRef.current?.setPosition?.(
      mapWidth,
      mapWidth + mapLength,
      mapLength,
      true,
    )
    cameraControlsRef.current?.rotateTo?.(0, 0, true)
  }
  fitCameraToBox(cameraControlsRef.current, box)
}

/**
 * Zoom the camera to frame one or more pieces by their occupied hexes.
 */
export const zoomToPieces = ({
  cameraControlsRef,
  boardHexes,
  boardPieces,
  targetUIDs,
  mapWidth,
  mapLength,
  isBirdsEye = false,
}: ZoomToPiecesArgs) => {
  const targetUIDSet = new Set(targetUIDs)
  const pieceHexes = Object.values(boardHexes).filter(
    (hex) => hex.boardPieceUID && targetUIDSet.has(hex.boardPieceUID),
  )

  // Framing through a world-space bounds box keeps clipping planes stable.
  const box = new Box3()
  for (const hex of pieceHexes) {
    const { x, y, z } = getBoardHex3DCoords(hex)
    box.expandByPoint(new Vector3(x, y, z))
  }

  for (const piece of boardPieces) {
    if (!targetUIDSet.has(piece.uid)) continue
    const footprint = getLaurAddonFootprint({
      inventoryID: piece.inventoryID,
      anchor: piece.pieceCoords,
      altitude: piece.altitude,
      rotation: piece.rotation,
    })
    if (!footprint) continue

    const footprintHexes = [...footprint.endHexes, ...footprint.blockedHexes]
    for (const hex of footprintHexes) {
      for (const altitude of [
        piece.altitude,
        piece.altitude + footprint.heightInLevels + 1,
      ]) {
        const { x, y, z } = getBoardHex3DCoords({ ...hex, altitude })
        box.expandByPoint(new Vector3(x, y, z))
      }
    }
  }

  if (box.isEmpty()) return

  box.expandByScalar(HEXGRID_HEX_RADIUS * 5)

  if (!isBirdsEye) {
    cameraControlsRef.current?.setPosition?.(
      mapWidth,
      mapWidth + mapLength,
      mapLength,
      true,
    )
    cameraControlsRef.current?.rotateTo?.(0, 0, true)
  }
  fitCameraToBox(cameraControlsRef.current, box)
}

import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { Box3, Vector3 } from 'three'
import type { Group, InstancedMesh, Object3D, Object3DEventMap } from 'three'
import type { ContentBounds } from '../data/contentBounds'
import { getContentWorldBounds } from '../data/contentBounds'
import { getLaurAddonFootprint } from '../data/laurAddonFootprints'
import type { BoardHexes, BoardPieces } from '../types'
import { HEXGRID_HEX_RADIUS } from './constants'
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

const fitCameraToBox = (
  controls: CameraControls | null,
  box: Box3 | Object3D,
  isBirdsEye: boolean,
  forceImmediate = false,
) => {
  if (!controls) return
  const immediate = controls.enabled === false && (isBirdsEye || forceImmediate)
  controls.fitToBox(box, !immediate)
  if (immediate) controls.update(0)
}

export const getContentBoundsBox = (contentBounds: ContentBounds) => {
  const { min, max } = getContentWorldBounds(contentBounds)
  return new Box3(
    new Vector3(min.x, min.y, min.z),
    new Vector3(max.x, max.y, max.z),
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
    if (!isBirdsEye && !contentBounds?.empty) {
      const x = Math.max(1, width)
      const z = Math.max(1, length)
      const controls = cameraControlsRef.current
      if (controls && firstFreeCameraEntry) {
        const target = controls.getTarget(new Vector3())
        controls.setLookAt(
          target.x + x,
          target.y + x + z,
          target.z + z,
          target.x,
          target.y,
          target.z,
          false,
        )
      } else {
        controls?.setPosition?.(x, x + z, z, true)
        controls?.rotateTo?.(0, 0, true)
      }
    }
    // Infinite maps have no table edge to frame, so leave room to build.
    const fitBox = contentBounds
      ? getContentBoundsBox(contentBounds).expandByScalar(
          HEXGRID_HEX_RADIUS * 6,
        )
      : mapGroupRef.current
    fitCameraToBox(
      cameraControlsRef.current,
      fitBox,
      isBirdsEye,
      firstFreeCameraEntry,
    )
    if (firstFreeCameraEntry && !isBirdsEye && !contentBounds?.empty) {
      const controls = cameraControlsRef.current
      if (controls) {
        controls.rotateTo(0, Math.acos(1 / Math.sqrt(3)), false)
        if (!controls.enabled) controls.update(0)
      }
    }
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
  fitCameraToBox(cameraControlsRef.current, box, isBirdsEye)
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
  fitCameraToBox(cameraControlsRef.current, box, isBirdsEye)
}

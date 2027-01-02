import {
  Color,
  type BufferAttribute,
  type InterleavedBufferAttribute,
} from 'three'
import type { BirdsEyeVisibility } from './birdsEyeVisibility'
import { getFlatTileRecipe } from '../flat-tiles/converter'
import type { BoardPiece } from '../types'
import { shouldRenderPlacedPiece } from './startZoneVisibility'
import { isVoidMatPieceID } from './voidMat'

export const FLAT_TILE_DECORATION_Y_OFFSET = 0.01

export type FlatBirdsEyeColorSpan = {
  start: number
  end: number
  color: string
}

export function updateFlatBirdsEyeColorAttribute(
  attribute: BufferAttribute | InterleavedBufferAttribute,
  spans: readonly FlatBirdsEyeColorSpan[],
  tint?: Color,
) {
  for (const span of spans) {
    const color = new Color(span.color)
    if (tint) color.lerp(tint, 0.68)
    for (let index = span.start; index < span.end; index += 1) {
      attribute.setXYZ(index, color.r, color.g, color.b)
    }
  }
  attribute.needsUpdate = true
}

export type FlatBirdsEyeBatch = {
  inventoryID: string
  visibility: Exclude<BirdsEyeVisibility, 'hidden'>
  pieces: BoardPiece[]
}

export function partitionFlatBirdsEyePieces(
  boardPieces: readonly BoardPiece[],
  visibilityByUID: ReadonlyMap<string, BirdsEyeVisibility>,
  hiddenPieceUIDs: ReadonlySet<string>,
  isShowStartZones: boolean,
  isShowGlyphs: boolean,
) {
  const grouped = new Map<string, FlatBirdsEyeBatch>()
  const fallback: BoardPiece[] = []

  for (const piece of boardPieces) {
    const visibility = visibilityByUID.get(piece.uid)
    if (
      !visibility ||
      visibility === 'hidden' ||
      hiddenPieceUIDs.has(piece.uid) ||
      !shouldRenderPlacedPiece(piece, isShowStartZones, isShowGlyphs)
    ) {
      continue
    }

    // A void mat keeps its printed texture, flat on the table under all land.
    const recipe = isVoidMatPieceID(piece.inventoryID)
      ? undefined
      : getFlatTileRecipe(piece.inventoryID)
    if (!recipe || recipe.coverage === 'none') {
      fallback.push(piece)
      continue
    }

    const key = `${visibility}\u0000${piece.inventoryID}`
    let batch = grouped.get(key)
    if (!batch) {
      batch = {
        inventoryID: piece.inventoryID,
        visibility,
        pieces: [],
      }
      grouped.set(key, batch)
    }
    batch.pieces.push(piece)
  }

  return { batches: [...grouped.values()], fallback }
}

export type FlatBirdsEyeInstanceState = {
  uid: string
  inventoryID: string
  piece: BoardPiece
  transform: {
    position: readonly [number, number, number]
    rotationY: number
  }
  color: string
}

export function getFlatBirdsEyePieceColor(
  uid: string,
  selectedUIDs: ReadonlySet<string>,
  hoveredUID: string,
  conflictedUIDs: ReadonlySet<string>,
  unsupportedUIDs: ReadonlySet<string>,
) {
  if (conflictedUIDs.has(uid)) return '#f44336'
  if (unsupportedUIDs.has(uid)) return '#ffa726'
  if (hoveredUID === uid) return '#fff176'
  if (selectedUIDs.has(uid)) return '#fff59d'
  return '#ffffff'
}

/**
 * The angle a label is drawn at, in radians from +X toward +Z. Most text is
 * upright on screen. Words along a wall follow it, turned around when they
 * would be upside down on screen. The label shader does the same sum.
 */
export function getFlatLabelAngle(
  wallAngle: number | undefined,
  cameraYaw: number,
) {
  const upright = -cameraYaw
  if (wallAngle === undefined) return upright
  return Math.cos(wallAngle - upright) < -0.001
    ? wallAngle + Math.PI
    : wallAngle
}

export function getFlatBirdsEyeLabelYaw(
  screenRightX: number,
  screenRightZ: number,
) {
  return Math.atan2(-screenRightZ, screenRightX)
}

export function getChangedFlatBirdsEyeInstanceUIDs(
  previous: readonly FlatBirdsEyeInstanceState[],
  current: readonly FlatBirdsEyeInstanceState[],
) {
  const previousByUID = new Map(
    previous.map((instance) => [instance.uid, instance]),
  )
  const currentUIDs = new Set(current.map((instance) => instance.uid))
  const changed = new Set<string>()

  for (const instance of previous) {
    if (!currentUIDs.has(instance.uid)) changed.add(instance.uid)
  }
  for (const instance of current) {
    const old = previousByUID.get(instance.uid)
    if (
      !old ||
      old.piece !== instance.piece ||
      old.inventoryID !== instance.inventoryID ||
      old.color !== instance.color ||
      old.transform.rotationY !== instance.transform.rotationY ||
      old.transform.position.some(
        (coordinate, index) =>
          coordinate !== instance.transform.position[index],
      )
    ) {
      changed.add(instance.uid)
    }
  }
  return changed
}

export type { BirdsEyeVisibility as FlatBirdsEyeVisibility }

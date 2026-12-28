import type { BoardHexes, BoardPiece } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import type { PlacementBoard } from './placement'
import { getPieceDisplayedLevel } from './placementLevels'
import { piecesSoFar } from './pieces'

export type BirdsEyeVisibility = 'lower' | 'current' | 'ghost' | 'hidden'

export const BIRDS_EYE_GHOST_NEAR_OPACITY = 0.3
export const BIRDS_EYE_GHOST_FAR_OPACITY = 0.04
export const BIRDS_EYE_GHOST_ZERO_DISTANCE_OPACITY = 1
export const BIRDS_EYE_GHOST_FADE_DISTANCE = 7
export const BIRDS_EYE_GHOST_DISTANCE_STEP = 0.5
export const BIRDS_EYE_GHOST_MAX_GROUPS =
  BIRDS_EYE_GHOST_FADE_DISTANCE / BIRDS_EYE_GHOST_DISTANCE_STEP

export function getBirdsEyeGhostOpacity(distance: number): number {
  const clampedDistance = Number.isNaN(distance)
    ? 1
    : Math.min(Math.max(distance, 0), BIRDS_EYE_GHOST_FADE_DISTANCE)
  if (clampedDistance <= 1) {
    return (
      BIRDS_EYE_GHOST_ZERO_DISTANCE_OPACITY +
      (BIRDS_EYE_GHOST_NEAR_OPACITY - BIRDS_EYE_GHOST_ZERO_DISTANCE_OPACITY) *
        clampedDistance
    )
  }
  const fadeProgress =
    (clampedDistance - 1) / (BIRDS_EYE_GHOST_FADE_DISTANCE - 1)
  return (
    BIRDS_EYE_GHOST_NEAR_OPACITY +
    (BIRDS_EYE_GHOST_FAR_OPACITY - BIRDS_EYE_GHOST_NEAR_OPACITY) * fadeProgress
  )
}

export function getBirdsEyeGhostDistanceBucket(distance: number): number {
  const steps = Math.round(distance / BIRDS_EYE_GHOST_DISTANCE_STEP)
  return (
    Math.min(Math.max(steps, 1), BIRDS_EYE_GHOST_MAX_GROUPS) *
    BIRDS_EYE_GHOST_DISTANCE_STEP
  )
}

/**
 * A whole viewing level also holds what sits half a level under it: that is
 * where a fluid tile dropped onto fluid ends up.
 */
function isOnViewingLevel(level: number, viewingLevel: number) {
  return (
    level === viewingLevel ||
    (Number.isInteger(viewingLevel) && level === viewingLevel - 0.5)
  )
}

export function classifyBirdsEyeLevel(
  level: number,
  viewingLevel: number,
  onionSkin: boolean,
): BirdsEyeVisibility {
  if (isOnViewingLevel(level, viewingLevel)) return 'current'
  if (level < viewingLevel) return 'lower'
  return onionSkin ? 'ghost' : 'hidden'
}

export function classifyBirdsEyePiece(
  piece: BoardPiece,
  board: PlacementBoard,
  viewingLevel: number,
  onionSkin: boolean,
): BirdsEyeVisibility {
  return classifyBirdsEyeLevel(
    getPieceDisplayedLevel(piecesSoFar[piece.inventoryID], piece, board),
    viewingLevel,
    onionSkin,
  )
}

export function getBirdsEyeDisplayedLevels(
  board: PlacementBoard,
): Map<string, number> {
  const surfaces = new Map<string, number>()
  for (const hex of Object.values(board.boardHexes)) {
    if (!hex.boardPieceUID || hex.isVerticalClearanceHex) continue
    const previous = surfaces.get(hex.boardPieceUID)
    if (previous === undefined || hex.altitude > previous) {
      surfaces.set(hex.boardPieceUID, hex.altitude)
    }
  }
  return new Map(
    board.boardPieces.map((piece) => {
      const definition = piecesSoFar[piece.inventoryID]
      const surface =
        isSolidTerrainHex(definition.terrain) ||
        isFluidTerrainHex(definition.terrain)
          ? surfaces.get(piece.uid)
          : undefined
      return [
        piece.uid,
        surface ?? getPieceDisplayedLevel(definition, piece, board),
      ]
    }),
  )
}

export function classifyBirdsEyePieces(
  board: PlacementBoard,
  viewingLevel: number,
  onionSkin: boolean,
): Map<string, BirdsEyeVisibility> {
  return new Map(
    [...getBirdsEyeDisplayedLevels(board)].map(([uid, level]) => [
      uid,
      classifyBirdsEyeLevel(level, viewingLevel, onionSkin),
    ]),
  )
}

export function partitionBirdsEyeGeometry(
  boardHexes: BoardHexes,
  boardPieces: BoardPiece[],
  visibilityByUID: ReadonlyMap<string, BirdsEyeVisibility>,
  displayedLevels?: ReadonlyMap<string, number>,
  viewingLevel = 0,
) {
  const result = {
    lower: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
    current: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
    ghost: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
    ghostsByDistance: new Map<
      number,
      { pieces: BoardPiece[]; hexes: BoardHexes }
    >(),
  }
  const ghostGroup = (uid: string) => {
    const level = displayedLevels?.get(uid)
    if (level === undefined) return undefined
    const distance = getBirdsEyeGhostDistanceBucket(level - viewingLevel)
    let group = result.ghostsByDistance.get(distance)
    if (!group) {
      group = { pieces: [], hexes: {} }
      result.ghostsByDistance.set(distance, group)
    }
    return group
  }
  for (const piece of boardPieces) {
    const visibility = visibilityByUID.get(piece.uid)
    if (visibility && visibility !== 'hidden') {
      result[visibility].pieces.push(piece)
      if (visibility === 'ghost') ghostGroup(piece.uid)?.pieces.push(piece)
    }
  }
  for (const hex of Object.values(boardHexes)) {
    const visibility = visibilityByUID.get(hex.boardPieceUID ?? '')
    if (visibility && visibility !== 'hidden') {
      result[visibility].hexes[hex.id] = hex
      if (visibility === 'ghost') {
        const group = ghostGroup(hex.boardPieceUID ?? '')
        if (group) group.hexes[hex.id] = hex
      }
    }
  }
  return result
}

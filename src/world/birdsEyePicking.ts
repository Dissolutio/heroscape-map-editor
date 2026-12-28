import type { Intersection, Object3D } from 'three'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'

export function getBirdsEyeObjectVisibility(
  object: Object3D,
): BirdsEyeVisibility | undefined {
  let node: Object3D | null = object
  while (node) {
    const visibility = node.userData.birdsEyeVisibility
    if (
      visibility === 'current' ||
      visibility === 'lower' ||
      visibility === 'ghost'
    ) {
      return visibility
    }
    node = node.parent
  }
}

export function filterBirdsEyeIntersections<T extends Intersection>(
  intersections: T[],
  lowerPieceUIDs?: ReadonlySet<string>,
): T[] {
  const current: T[] = []
  const other: T[] = []
  for (const hit of intersections) {
    const visibility = getBirdsEyeObjectVisibility(hit.object)
    if (visibility === 'ghost') continue
    if (
      visibility === 'lower' &&
      !hasBoardPieceUID(hit.object, lowerPieceUIDs)
    ) {
      continue
    }
    if (visibility === 'current') current.push(hit)
    else other.push(hit)
  }
  return [...current, ...other]
}

function hasBoardPieceUID(
  object: Object3D,
  pieceUIDs: ReadonlySet<string> | undefined,
) {
  if (!pieceUIDs) return false
  let node: Object3D | null = object
  while (node) {
    if (pieceUIDs.has(node.userData.boardPieceUID)) return true
    node = node.parent
  }
  return false
}

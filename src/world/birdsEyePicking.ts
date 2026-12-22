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
): T[] {
  const current: T[] = []
  const lower: T[] = []
  const other: T[] = []
  for (const hit of intersections) {
    const visibility = getBirdsEyeObjectVisibility(hit.object)
    if (visibility === 'ghost') continue
    if (visibility === 'current') current.push(hit)
    else if (visibility === 'lower') lower.push(hit)
    else other.push(hit)
  }
  return [...current, ...lower, ...other]
}

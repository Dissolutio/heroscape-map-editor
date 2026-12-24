import type { Object3D } from 'three'
import { extractTriangles } from './miniExtract'
import { toRows } from './miniMesh'

/** A loaded model's triangles, for scripts/icon-studio/minis.mjs. */
export function buildMini(root: Object3D) {
  const { shape, fine } = extractTriangles(root)
  return { shape: toRows(shape), fine: toRows(fine) }
}

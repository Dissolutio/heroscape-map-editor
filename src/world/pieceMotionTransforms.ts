import { Matrix4 } from 'three'

let motionTransforms = new Map<string, Matrix4>()
let motionTransformVersion = 0

export function publishPieceMotionTransforms(
  transforms: ReadonlyMap<string, Matrix4>,
) {
  motionTransforms = new Map(transforms)
  motionTransformVersion += 1
}

export function getPieceMotionTransforms() {
  return motionTransforms
}

export function getPieceMotionTransformVersion() {
  return motionTransformVersion
}

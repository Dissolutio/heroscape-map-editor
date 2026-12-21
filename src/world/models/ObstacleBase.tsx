import { useEffect, useMemo } from 'react'
import { MeshStandardMaterial } from 'three'
import useBoundStore from '../../store/store'
import { HEXGRID_OBSTACLE_BASE_HEIGHT } from '../../utils/constants'
import type { CylinderGeometryArgs } from '../maphex/instance-hex'
import {
  getLightsAwareModelMaterial,
  LIT_STANDARD_MATERIAL_DEFAULTS,
  MODEL_HIGHLIGHT_COLOR,
} from './materials'

type ObstacleBaseProps = {
  x: number
  y: number
  z: number
  color: string
  isFluidBase?: boolean
}
export const laurBaseCylinderArgs: CylinderGeometryArgs = [
  0.95,
  0.997,
  HEXGRID_OBSTACLE_BASE_HEIGHT,
  6,
  undefined,
  false,
  undefined,
  undefined,
]
const treeBaseCylinderArgs: CylinderGeometryArgs = [
  0.95,
  0.997,
  HEXGRID_OBSTACLE_BASE_HEIGHT,
  6,
  undefined,
  false,
  undefined,
  undefined,
]
const baseFluidCapCylinderArgs: CylinderGeometryArgs = [
  0.95,
  0.997,
  HEXGRID_OBSTACLE_BASE_HEIGHT,
  6,
  undefined,
  false,
  undefined,
  undefined,
]

export default function ObstacleBase({
  x,
  y,
  z,
  color,
  isFluidBase,
}: ObstacleBaseProps) {
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const material = useMemo(() => {
    const standardMaterial = new MeshStandardMaterial({
      ...LIT_STANDARD_MATERIAL_DEFAULTS,
      color,
      transparent: isFluidBase,
      opacity: isFluidBase ? 0.85 : 1,
    })
    const lightsAwareMaterial = getLightsAwareModelMaterial(
      standardMaterial,
      isLightsAndShadowsRender,
      color === MODEL_HIGHLIGHT_COLOR,
    )
    if (lightsAwareMaterial !== standardMaterial) standardMaterial.dispose()
    return lightsAwareMaterial
  }, [color, isFluidBase, isLightsAndShadowsRender])
  useEffect(() => () => material.dispose(), [material])
  if (isFluidBase) {
    return (
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        position={[x, y, z]}
      >
        <cylinderGeometry args={baseFluidCapCylinderArgs} />
        <primitive object={material} attach="material" />
      </mesh>
    )
  }
  return (
    <mesh
      receiveShadow={isLightsAndShadowsRender}
      castShadow={isLightsAndShadowsRender}
      position={[x, y, z]}
    >
      <cylinderGeometry args={treeBaseCylinderArgs} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

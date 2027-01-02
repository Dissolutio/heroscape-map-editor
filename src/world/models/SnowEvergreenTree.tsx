import type { ObjectMap, ThreeEvent } from '@react-three/fiber'
import { noop } from 'lodash'
import * as THREE from 'three'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { HexTerrain, Pieces } from '../../types'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import { hexTerrainColor } from '../maphex/hexColors'
import { basicModelMaterial } from './materials'
import { useTexturedModelMaterial } from './texturedModelMaterial'
import { useDisposableGLTF } from './useDisposableGLTF'

const snowUniforms = {
  snowColor: { value: new THREE.Color(hexTerrainColor[HexTerrain.snow]) },
  snowThreshold: { value: 0.15 },
  snowSoftness: { value: 0.25 },
}

const handleSnowBeforeCompile = (
  shader: THREE.WebGLProgramParametersWithUniforms,
  _renderer: THREE.WebGLRenderer,
): void => {
  shader.uniforms.snowColor = snowUniforms.snowColor
  shader.uniforms.snowThreshold = snowUniforms.snowThreshold
  shader.uniforms.snowSoftness = snowUniforms.snowSoftness

  shader.vertexShader = `
    varying vec3 vLocalPos;
    varying vec3 vWorldNormal;
    ${shader.vertexShader}
  `
  shader.vertexShader = shader.vertexShader.replace(
    'void main() {',
    `void main() {
     vLocalPos = position;
     vWorldNormal = normalize(inverse(transpose(mat3(modelMatrix))) * normal);`,
  )

  shader.fragmentShader = `
    varying vec3 vLocalPos;
    varying vec3 vWorldNormal;
    uniform vec3 snowColor;
    uniform float snowThreshold;
    uniform float snowSoftness;
    ${shader.fragmentShader}
  `
  shader.fragmentShader = shader.fragmentShader.replace(
    'vec4 diffuseColor = vec4( diffuse, opacity );',
    `vec4 diffuseColor = vec4( diffuse, opacity );
     float distFromCenterAxis = length(vLocalPos.xz);
     float upwardDot = max(0.0, vWorldNormal.y);
     float edgeFactor = distFromCenterAxis / 0.4;
     float snowFactor = edgeFactor * upwardDot;
     float snowMask = smoothstep(snowThreshold, snowThreshold + snowSoftness, snowFactor);
     snowMask = clamp(snowMask, 0.0, 1.0);`,
  )
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `#include <opaque_fragment>
     gl_FragColor.rgb = mix(gl_FragColor.rgb, snowColor, snowMask);`,
  )
}

export function SnowEvergreenTree({
  pid,
  pieceID,
}: {
  pid?: string
  pieceID: string
}) {
  const tier = useBoundStore((s) => s.effectiveGraphicsTier)
  const textureLoadStatus = useBoundStore((s) => s.textureLoadStatus)
  const { nodes } = useDisposableGLTF(
    tier === 'low'
      ? '/forgotten-forest-tree-low-poly-colored.glb'
      : '/snow-evergreens.glb',
  ) as ObjectMap
  const snowNode = pieceID === Pieces.snowTree12 ? 'SnowTree12' : 'SnowTree10'
  const tree = nodes[
    tier === 'low' ? 'Tree10_scanned' : snowNode
  ] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  const texturedMaterial = useTexturedModelMaterial({
    sourceMaterial: tree.material,
    tier,
    textureLoadStatus,
    isHighlighted: false,
    pid,
    highRoughness: 0.5,
  })
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation() // prevent pass through
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (event.button !== 0) {
      return
    }
    if (pid) {
      toggleSelectedPieceID(
        pid,
        event.shiftKey || event.ctrlKey || event.metaKey,
        { x: event.point.x, z: event.point.z },
      )
    }
  }
  const color = hexTerrainColor[HexTerrain.tree]

  return (
    <mesh
      userData={{ snowEvergreenTreeUID: pid ?? null }}
      receiveShadow={isLightsAndShadowsRender}
      castShadow={isLightsAndShadowsRender}
      geometry={tree.geometry}
      onPointerUp={(e) => (pid ? onPointerUp(e) : noop())}
      onPointerEnter={(e) => (pid ? onPointerEnterPID(e, pid ?? '') : noop())}
      onPointerOut={(e) => (pid ? onPointerOut(e) : noop())}
      material={
        texturedMaterial ??
        basicModelMaterial(
          color,
          isLightsAndShadowsRender,
          pid === undefined ? PIECE_PREVIEW_OPACITY : undefined,
          handleSnowBeforeCompile,
        )
      }
    />
  )
}

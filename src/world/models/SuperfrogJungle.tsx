import type { ObjectMap } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import useBoundStore from '../../store/store'
import { Pieces } from '../../types'
import { basicDoubleSideModelMaterial } from './materials'
import { useDisposableGLTF } from './useDisposableGLTF'

// superfrog's jungle models (see ASSETS.md). One .glb per jungle set, one named
// node per piece; the node name is the piece ID. Scale, base height and
// rotation are baked into each piece node by
// scripts/optimize-superfrog-jungle.mjs.
const LAUR_SET = '/superfrog-laur-jungle_v3.glb'
const TICALLA_SET = '/superfrog-ticalla-jungle.glb'

export const SUPERFROG_JUNGLE: Record<string, { set: string; node: string }> = {
  [Pieces.laurPalm13]: { set: LAUR_SET, node: 'laurPalm13' },
  [Pieces.laurPalm14]: { set: LAUR_SET, node: 'laurPalm14' },
  [Pieces.laurPalm15]: { set: LAUR_SET, node: 'laurPalm15' },
  [Pieces.laurBrush10]: { set: LAUR_SET, node: 'laurBrush10' },
  [Pieces.swampBrush10]: { set: LAUR_SET, node: 'swampBrush10' },
  [Pieces.palm14]: { set: TICALLA_SET, node: 'palm14' },
  [Pieces.palm15]: { set: TICALLA_SET, node: 'palm15' },
  [Pieces.palm16]: { set: TICALLA_SET, node: 'palm16' },
  [Pieces.brush9]: { set: TICALLA_SET, node: 'brush9' },
}

type Part = {
  key: string
  geometry: THREE.BufferGeometry
  matrix: THREE.Matrix4
  color: string
}

export const getSuperfrogJunglePartColor = (color: THREE.Color): string =>
  `#${color.getHexString(THREE.LinearSRGBColorSpace)}`

export default function SuperfrogJungle({
  pieceID,
  uid,
  opacity = 1,
  isHighlighted,
}: {
  pieceID: string
  // Board piece uid (null for placement previews); only tags the meshes so
  // the e2e bridge can find them.
  uid?: string
  opacity?: number
  isHighlighted?: boolean
}) {
  const entry = SUPERFROG_JUNGLE[pieceID]
  const path = entry?.set ?? LAUR_SET
  const gltf = useDisposableGLTF(path) as unknown as GLTF & ObjectMap
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const parts = useMemo(() => {
    // Parts keep their own transforms (meshopt quantization puts a
    // dequantization scale in them), so draw each with its world matrix.
    gltf.scene.updateMatrixWorld(true)
    const found: Part[] = []
    const piece = gltf.nodes[entry?.node ?? '']
    piece?.traverse((object: THREE.Object3D) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const material = mesh.material as THREE.MeshStandardMaterial
      found.push({
        key: mesh.uuid,
        geometry: mesh.geometry,
        matrix: mesh.matrixWorld.clone(),
        // The GLB stores these factors as sRGB despite glTF requiring linear.
        color: getSuperfrogJunglePartColor(material.color),
      })
    })
    return found
  }, [gltf, entry])
  return (
    <>
      {parts.map((part) => (
        <mesh
          key={part.key}
          castShadow={isLightsAndShadowsRender}
          receiveShadow={isLightsAndShadowsRender}
          geometry={part.geometry}
          userData={{
            superfrogJungleUID: uid ?? null,
            superfrogJungleModel: entry?.node,
          }}
          matrixAutoUpdate={false}
          matrix={part.matrix}
          material={basicDoubleSideModelMaterial(
            isHighlighted ? 'yellow' : part.color,
            isLightsAndShadowsRender,
            opacity,
          )}
        />
      ))}
    </>
  )
}

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, GLSL3, Raycaster, Vector2, Vector3 } from 'three'
import type { Mesh, ShaderMaterial } from 'three'
import { worldToCube } from '../data/dragMove'
import { isE2EDeterministic } from '../e2e/isE2E'
import { useResolvedTheme } from '../hooks/useResolvedTheme'
import { cubeToPixel } from '../utils/hex-utils'

const GRID_PLANE_Y = -0.005
const GRID_EDGE_MARGIN = 16
const MAX_PATCH_HALF_SIZE = 2048
const MAX_VIEW_RAY_DISTANCE = 100_000
const FALLBACK_VIEW_HALF_SIZE = 96

const vertexShader = `
uniform vec2 uPatchSize;
varying vec2 vGridPosition;

void main() {
  vGridPosition = position.xy * uPatchSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragmentShader = `
uniform vec2 uViewHalfSize;
uniform vec2 uPatchHalfSize;
uniform float uHexRadius;
uniform float uLineWidth;
uniform float uOpacity;
uniform vec3 uGridColor;
varying vec2 vGridPosition;
out vec4 gridFragmentColor;
#define gl_FragColor gridFragmentColor

float lineDistance(float coordinate) {
  return abs(fract(coordinate) - 0.5);
}

void main() {
  float rootThree = 1.7320508;
  float a = vGridPosition.x / (rootThree * uHexRadius);
  float b =
    vGridPosition.x / (2.0 * rootThree * uHexRadius) +
    vGridPosition.y / (2.0 * uHexRadius);
  float c =
    -vGridPosition.x / (2.0 * rootThree * uHexRadius) +
    vGridPosition.y / (2.0 * uHexRadius);
  float distanceToLine =
    min(lineDistance(a), min(lineDistance(b), lineDistance(c))) *
    rootThree *
    uHexRadius;
  float antialias = max(fwidth(distanceToLine), 0.002);
  float line =
    1.0 -
    smoothstep(uLineWidth - antialias, uLineWidth + antialias, distanceToLine);
  float viewDistance = length(vGridPosition / max(uViewHalfSize, vec2(0.001)));
  float viewFade = 1.0 - smoothstep(0.72, 1.52, viewDistance);
  vec2 patchDistance = abs(vGridPosition) / uPatchHalfSize;
  float patchEdge = max(patchDistance.x, patchDistance.y);
  float patchFade = 1.0 - smoothstep(0.72, 1.0, patchEdge);
  float pixelScale = max(fwidth(vGridPosition.x), fwidth(vGridPosition.y));
  float scaleFade = 1.0 - smoothstep(0.2, 1.0, pixelScale);
  float alpha = line * viewFade * patchFade * scaleFade * uOpacity;
  gl_FragColor = vec4(uGridColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export default function InfiniteGrid() {
  const meshRef = useRef<Mesh>(null)
  const materialRef = useRef<ShaderMaterial>(null)
  const canvas = useThree((state) => state.gl.domElement)
  const isDark = useResolvedTheme() === 'dark'
  const uniforms = useMemo(
    () => ({
      uPatchSize: { value: new Vector2(1, 1) },
      uViewHalfSize: {
        value: new Vector2(FALLBACK_VIEW_HALF_SIZE, FALLBACK_VIEW_HALF_SIZE),
      },
      uPatchHalfSize: {
        value: new Vector2(
          FALLBACK_VIEW_HALF_SIZE + GRID_EDGE_MARGIN,
          FALLBACK_VIEW_HALF_SIZE + GRID_EDGE_MARGIN,
        ),
      },
      uHexRadius: { value: 1 },
      uLineWidth: { value: 0.012 },
      uOpacity: { value: 0.2 },
      uGridColor: { value: new Color('#596b63') },
    }),
    [],
  )
  const raycaster = useMemo(() => new Raycaster(), [])
  const centerPointer = useMemo(() => new Vector2(0, 0), [])
  const centerHit = useMemo(() => new Vector3(), [])
  const corners = useMemo(
    () => [
      { pointer: new Vector2(-1, -1), hit: new Vector3() },
      { pointer: new Vector2(-1, 1), hit: new Vector3() },
      { pointer: new Vector2(1, -1), hit: new Vector3() },
      { pointer: new Vector2(1, 1), hit: new Vector3() },
    ],
    [],
  )

  useEffect(() => {
    uniforms.uGridColor.value.set(isDark ? '#a9bdad' : '#596b63')
  }, [isDark, uniforms])

  useEffect(() => {
    if (!isE2EDeterministic) return
    canvas.dataset.infiniteGridVisible = 'true'
    return () => {
      delete canvas.dataset.infiniteGridVisible
    }
  }, [canvas])

  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return

    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    let allCornersIntersect = true

    for (const corner of corners) {
      raycaster.setFromCamera(corner.pointer, camera)
      const directionY = raycaster.ray.direction.y
      const distance = (GRID_PLANE_Y - raycaster.ray.origin.y) / directionY
      if (
        !Number.isFinite(distance) ||
        distance <= 0 ||
        distance > MAX_VIEW_RAY_DISTANCE
      ) {
        allCornersIntersect = false
        break
      }
      raycaster.ray.at(distance, corner.hit)
      minX = Math.min(minX, corner.hit.x)
      maxX = Math.max(maxX, corner.hit.x)
      minZ = Math.min(minZ, corner.hit.z)
      maxZ = Math.max(maxZ, corner.hit.z)
    }

    let centerX: number
    let centerZ: number
    if (allCornersIntersect) {
      centerX = (minX + maxX) / 2
      centerZ = (minZ + maxZ) / 2
    } else {
      raycaster.setFromCamera(centerPointer, camera)
      const directionY = raycaster.ray.direction.y
      const distance = (GRID_PLANE_Y - raycaster.ray.origin.y) / directionY
      if (
        Number.isFinite(distance) &&
        distance > 0 &&
        distance <= MAX_VIEW_RAY_DISTANCE
      ) {
        raycaster.ray.at(distance, centerHit)
        centerX = centerHit.x
        centerZ = centerHit.z
      } else {
        centerX = camera.position.x
        centerZ = camera.position.z
      }
      minX = centerX - FALLBACK_VIEW_HALF_SIZE
      maxX = centerX + FALLBACK_VIEW_HALF_SIZE
      minZ = centerZ - FALLBACK_VIEW_HALF_SIZE
      maxZ = centerZ + FALLBACK_VIEW_HALF_SIZE
    }

    const gridOrigin = cubeToPixel(worldToCube(centerX, centerZ))
    const viewHalfWidth = Math.min(
      MAX_PATCH_HALF_SIZE - GRID_EDGE_MARGIN,
      Math.max(1, Math.abs(minX - gridOrigin.x), Math.abs(maxX - gridOrigin.x)),
    )
    const viewHalfDepth = Math.min(
      MAX_PATCH_HALF_SIZE - GRID_EDGE_MARGIN,
      Math.max(1, Math.abs(minZ - gridOrigin.y), Math.abs(maxZ - gridOrigin.y)),
    )
    const patchHalfWidth = viewHalfWidth + GRID_EDGE_MARGIN
    const patchHalfDepth = viewHalfDepth + GRID_EDGE_MARGIN
    const patchWidth = patchHalfWidth * 2
    const patchDepth = patchHalfDepth * 2

    mesh.position.set(gridOrigin.x, GRID_PLANE_Y, gridOrigin.y)
    mesh.scale.set(patchWidth, patchDepth, 1)

    const material = materialRef.current
    if (!material) return
    uniforms.uPatchSize.value.set(patchWidth, patchDepth)
    uniforms.uViewHalfSize.value.set(viewHalfWidth, viewHalfDepth)
    uniforms.uPatchHalfSize.value.set(patchHalfWidth, patchHalfDepth)
  })

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      frustumCulled={false}
      raycast={() => undefined}
    >
      <planeGeometry args={[1, 1]} />
      <shaderMaterial
        ref={materialRef}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
        toneMapped={false}
        glslVersion={GLSL3}
      />
    </mesh>
  )
}

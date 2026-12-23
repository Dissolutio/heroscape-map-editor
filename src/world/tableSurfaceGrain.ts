import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
  type WebGLProgramParametersWithUniforms,
} from 'three'

const TABLE_GRAIN_TEXTURE_SIZE = 512
const TABLE_GRAIN_FREQUENCY = 6

export const TABLE_SURFACE_GRAIN_CACHE_KEY = 'table-surface-grain-v1'

export function createTableSurfaceGrainTexture() {
  const data = new Uint8Array(TABLE_GRAIN_TEXTURE_SIZE ** 2)
  let state = 0x12e35a7b
  for (let index = 0; index < data.length; index += 1) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    data[index] = state >>> 24
  }

  const texture = new DataTexture(
    data,
    TABLE_GRAIN_TEXTURE_SIZE,
    TABLE_GRAIN_TEXTURE_SIZE,
    RedFormat,
    UnsignedByteType,
  )
  texture.wrapS = RepeatWrapping
  texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function applyTableSurfaceGrain(
  shader: WebGLProgramParametersWithUniforms,
  texture: DataTexture,
) {
  shader.uniforms.tableSurfaceGrainMap = { value: texture }
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vTableWorldPosition;',
    )
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvTableWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    )

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
varying vec3 vTableWorldPosition;
uniform sampler2D tableSurfaceGrainMap;`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float tableGrainDistanceFade =
  1.0 - smoothstep(28.0, 72.0, -vViewPosition.z);
vec2 tableGrainUv = vTableWorldPosition.xz * (${TABLE_GRAIN_FREQUENCY.toFixed(1)} / ${TABLE_GRAIN_TEXTURE_SIZE.toFixed(1)});
float tableGrain = texture2D(tableSurfaceGrainMap, tableGrainUv).r - 0.5;
diffuseColor.rgb *=
  1.0 + tableGrain * 0.06 * tableGrainDistanceFade;`,
    )
}

import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { describe, expect, it } from 'vitest'
import type { WebGLProgramParametersWithUniforms } from 'three'
import {
  applyTableSurfaceGrain,
  createTableSurfaceGrainTexture,
  TABLE_SURFACE_GRAIN_CACHE_KEY,
} from '../../world/tableSurfaceGrain'

describe('table surface grain shader', () => {
  it('generates a deterministic seamless texture with mipmaps', () => {
    const first = createTableSurfaceGrainTexture()
    const second = createTableSurfaceGrainTexture()

    expect(first.image.width).toBe(512)
    expect(first.image.height).toBe(512)
    expect(first.image.data).toEqual(second.image.data)
    expect(first.wrapS).toBe(RepeatWrapping)
    expect(first.wrapT).toBe(RepeatWrapping)
    expect(first.magFilter).toBe(LinearFilter)
    expect(first.minFilter).toBe(LinearMipmapLinearFilter)
    expect(first.generateMipmaps).toBe(true)

    first.dispose()
    second.dispose()
  })

  it('samples mipmapped world-space noise with a distance fade', () => {
    const texture = createTableSurfaceGrainTexture()
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    } as WebGLProgramParametersWithUniforms

    applyTableSurfaceGrain(shader, texture)

    expect(shader.vertexShader).toContain('vTableWorldPosition')
    expect(shader.fragmentShader).toContain(
      'texture2D(tableSurfaceGrainMap, tableGrainUv)',
    )
    expect(shader.fragmentShader).toContain('smoothstep(28.0, 72.0')
    expect(shader.uniforms.tableSurfaceGrainMap.value).toBe(texture)
    expect(shader.fragmentShader).toContain('tableGrain * 0.06')
    expect(TABLE_SURFACE_GRAIN_CACHE_KEY).toBe('table-surface-grain-v1')

    texture.dispose()
  })
})

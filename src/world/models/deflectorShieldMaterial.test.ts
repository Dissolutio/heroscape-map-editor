import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  deflectorShieldMaterial,
  SHIELD_GRID_COLOR,
  SHIELD_GRID_STRENGTH,
} from './deflectorShieldMaterial'
import { clearGlobalMaterialCache } from './materials'

afterEach(() => {
  clearGlobalMaterialCache()
})

describe('Deflector Shield grid material', () => {
  it('keeps the translucent, double-sided shield to one material pass', () => {
    for (const isLightsAndShadowsRender of [false, true]) {
      const material = deflectorShieldMaterial(
        '#456789',
        isLightsAndShadowsRender,
        0.55,
      )

      expect(material).toBeInstanceOf(THREE.MeshBasicMaterial)
      expect(material).toMatchObject({
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        forceSinglePass: true,
      })
    }
  })

  it('retains preview color and opacity while adding a distance-faded grid', () => {
    const material = deflectorShieldMaterial('#f5a623', true, 0.3)
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <opaque_fragment>',
    } as unknown as THREE.WebGLProgramParametersWithUniforms

    material.onBeforeCompile?.(shader, {} as THREE.WebGLRenderer)

    expect(material).toMatchObject({
      color: new THREE.Color('#f5a623'),
      opacity: 0.3,
    })
    expect(shader.uniforms).toMatchObject({
      shieldGridColor: { value: new THREE.Color(SHIELD_GRID_COLOR) },
      shieldGridStrength: { value: SHIELD_GRID_STRENGTH },
    })
    expect(shader.vertexShader).toContain('vShieldPosition = position.xy')
    expect(shader.fragmentShader).toContain('fwidth(shieldDistance)')
    expect(shader.fragmentShader).toContain('smoothstep(\n  24.0,\n  70.0')
    expect(shader.fragmentShader).toContain('shieldResolutionFade')
    expect(shader.fragmentShader).toContain('outgoingLight = mix(')
  })
})

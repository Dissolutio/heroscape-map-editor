import { afterEach, describe, expect, it } from 'vitest'
import {
  MeshBasicMaterial,
  MeshMatcapMaterial,
  MeshStandardMaterial,
} from 'three'
import {
  basicModelMaterial,
  clearGlobalMaterialCache,
  LIT_STANDARD_MATERIAL_DEFAULTS,
  MODEL_HIGHLIGHT_COLOR,
  unlitModelMaterial,
} from './materials'
import { applyUnlitInstanceHighlight } from './instanceHighlightShader'

afterEach(() => {
  clearGlobalMaterialCache()
})

describe('shared model material defaults', () => {
  it('uses the shared matte Standard defaults when lights are enabled', () => {
    const material = basicModelMaterial('#356789', true)

    expect(material).toBeInstanceOf(MeshStandardMaterial)
    expect(LIT_STANDARD_MATERIAL_DEFAULTS).toEqual({
      metalness: 0,
      roughness: 1,
    })
    expect(material).toMatchObject({
      metalness: LIT_STANDARD_MATERIAL_DEFAULTS.metalness,
      roughness: LIT_STANDARD_MATERIAL_DEFAULTS.roughness,
    })
  })

  it('keeps the existing unlit Matcap model path when lights are off', () => {
    const material = basicModelMaterial('#356789', false)

    expect(material).toBeInstanceOf(MeshMatcapMaterial)
  })

  it('keeps translucent model previews Basic even when lights are enabled', () => {
    const material = basicModelMaterial('#356789', true, 0.4)

    expect(material).toBeInstanceOf(MeshBasicMaterial)
    expect(material.opacity).toBe(0.4)
    expect(material.transparent).toBe(true)
  })

  it('keeps fully opaque model materials lit instead of treating them as previews', () => {
    const material = basicModelMaterial('#356789', true, 1)

    expect(material).toBeInstanceOf(MeshStandardMaterial)
    expect(material.opacity).toBe(1)
    expect(material.transparent).toBe(false)
  })

  it('uses an explicitly unlit Basic material for model highlight colors', () => {
    const material = basicModelMaterial(MODEL_HIGHLIGHT_COLOR, true)

    expect(material).toBeInstanceOf(MeshBasicMaterial)
    expect((material as MeshBasicMaterial).color.getHexString()).toBe('ffff00')
  })

  it('outputs instance hover/selection highlights after scene lighting', () => {
    const shader = { fragmentShader: '#include <opaque_fragment>' }

    applyUnlitInstanceHighlight(shader)

    expect(shader.fragmentShader).toContain('unlitYellowInstance')
    expect(shader.fragmentShader).toContain('outgoingLight = mix(')
    expect(shader.fragmentShader.indexOf('outgoingLight = mix(')).toBeLessThan(
      shader.fragmentShader.indexOf('#include <opaque_fragment>'),
    )
  })

  it('keeps explicitly unlit overlays Basic regardless of the light toggle', () => {
    const material = unlitModelMaterial('#356789', 0.4)

    expect(material).toBeInstanceOf(MeshBasicMaterial)
    expect(material.color.getHexString()).toBe('356789')
    expect(material.opacity).toBe(0.4)
    expect(unlitModelMaterial('#356789', 0.4)).toBe(material)
  })
})

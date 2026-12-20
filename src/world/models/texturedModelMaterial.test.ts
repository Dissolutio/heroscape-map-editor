import { describe, expect, it } from 'vitest'
import { Color, MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three'
import { getLightsAwareModelMaterial } from './materials'
import { shouldUseTieredModelTexture } from './texturedModelMaterial'

describe('tiered model texture selection', () => {
  it('uses base-color textures only when a non-Low tier is ready', () => {
    expect(shouldUseTieredModelTexture('low', 'ready', true)).toBe(false)
    expect(shouldUseTieredModelTexture('medium', 'ready', true)).toBe(true)
    expect(shouldUseTieredModelTexture('high', 'ready', true)).toBe(true)
    expect(shouldUseTieredModelTexture('high', 'fallback', true)).toBe(false)
    expect(shouldUseTieredModelTexture('medium', 'loading', true)).toBe(false)
    expect(shouldUseTieredModelTexture('medium', 'error', true)).toBe(false)
    expect(shouldUseTieredModelTexture('medium', 'ready', false)).toBe(false)
  })

  describe('lights-aware model materials', () => {
    it('uses the existing standard material when lights are enabled', () => {
      const standardMaterial = new MeshStandardMaterial({ color: '#356789' })

      expect(getLightsAwareModelMaterial(standardMaterial, true, true)).toBe(
        standardMaterial,
      )

      standardMaterial.dispose()
    })

    it('keeps base-color data and preview opacity in an unlit material', () => {
      const map = new Texture()
      const alphaMap = new Texture()
      const standardMaterial = new MeshStandardMaterial({
        map,
        alphaMap,
        color: '#356789',
        transparent: true,
        opacity: 0.42,
        metalness: 1,
        roughness: 0.1,
      })

      const material = getLightsAwareModelMaterial(
        standardMaterial,
        false,
      ) as MeshBasicMaterial

      expect(material).toBeInstanceOf(MeshBasicMaterial)
      expect(material.map).toBe(map)
      expect(material.alphaMap).toBe(alphaMap)
      expect(material.color).toEqual(new Color('#356789'))
      expect(material.opacity).toBe(0.42)
      expect(material.transparent).toBe(true)
      expect(material).not.toHaveProperty('metalness')
      expect(material).not.toHaveProperty('roughness')

      material.dispose()
      standardMaterial.dispose()
      map.dispose()
      alphaMap.dispose()
    })

    it('keeps the base-color map while highlighting an unlit model', () => {
      const map = new Texture()
      const standardMaterial = new MeshStandardMaterial({
        map,
        color: '#356789',
        transparent: true,
        opacity: 0.42,
      })

      const material = getLightsAwareModelMaterial(
        standardMaterial,
        false,
        true,
      ) as MeshBasicMaterial

      expect(material.map).toBe(map)
      expect(material.color).toEqual(new Color('yellow'))
      expect(material.opacity).toBe(0.42)

      material.dispose()
      standardMaterial.dispose()
      map.dispose()
    })
  })
})

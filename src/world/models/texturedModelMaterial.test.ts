import { describe, expect, it } from 'vitest'
import { Color, MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three'
import { getLightsAwareModelMaterial } from './materials'
import {
  createUnlitTexturedModelPreviewMaterial,
  getTexturedModelPbrProperties,
  shouldUseTieredModelTexture,
  shouldUseUnlitModelTextureFallback,
} from './texturedModelMaterial'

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

  it('uses unlit texture fallbacks for highlights only when tier textures are active', () => {
    expect(shouldUseUnlitModelTextureFallback(false, true, false, false)).toBe(
      true,
    )
    expect(shouldUseUnlitModelTextureFallback(false, true, true, false)).toBe(
      false,
    )
    expect(shouldUseUnlitModelTextureFallback(false, true, true, true)).toBe(
      true,
    )
    expect(shouldUseUnlitModelTextureFallback(true, true, false, true)).toBe(
      false,
    )
  })

  describe('tiered textured-model PBR properties', () => {
    it('neutralizes GLTF metallic defaults at every tier', () => {
      const sourceMaterial = new MeshStandardMaterial({
        metalness: 1,
        roughness: 0.65,
        metalnessMap: new Texture(),
        roughnessMap: new Texture(),
      })

      for (const tier of ['low', 'medium', 'high'] as const) {
        expect(
          getTexturedModelPbrProperties(tier, sourceMaterial),
        ).toMatchObject({
          metalness: 0,
          metalnessMap: null,
        })
      }

      sourceMaterial.dispose()
    })

    it('uses matte roughness for Low and Medium and authored/overridden roughness for High', () => {
      const roughnessMap = new Texture()
      const sourceMaterial = new MeshStandardMaterial({
        metalness: 0,
        roughness: 0.8,
        roughnessMap,
      })

      expect(getTexturedModelPbrProperties('low', sourceMaterial)).toEqual({
        metalness: 0,
        metalnessMap: null,
        roughness: 1,
        roughnessMap: null,
      })
      expect(getTexturedModelPbrProperties('medium', sourceMaterial)).toEqual({
        metalness: 0,
        metalnessMap: null,
        roughness: 1,
        roughnessMap: null,
      })
      expect(getTexturedModelPbrProperties('high', sourceMaterial)).toEqual({
        metalness: 0,
        metalnessMap: null,
        roughness: 0.8,
        roughnessMap,
      })
      expect(
        getTexturedModelPbrProperties('high', sourceMaterial, 0.5).roughness,
      ).toBe(0.5)

      sourceMaterial.dispose()
      roughnessMap.dispose()
    })
  })

  it('keeps textured model previews unlit with their preview opacity', () => {
    const map = new Texture()
    const alphaMap = new Texture()
    const sourceMaterial = new MeshStandardMaterial({
      map,
      alphaMap,
      color: '#356789',
      roughness: 0.5,
      metalness: 1,
    })

    const preview = createUnlitTexturedModelPreviewMaterial(
      sourceMaterial,
      0.42,
    )

    expect(preview).toBeInstanceOf(MeshBasicMaterial)
    expect(preview.map).toBe(map)
    expect(preview.alphaMap).toBe(alphaMap)
    expect(preview.color).toEqual(new Color('white'))
    expect(preview.opacity).toBe(0.42)
    expect(preview.transparent).toBe(true)

    preview.dispose()
    sourceMaterial.dispose()
    map.dispose()
    alphaMap.dispose()
  })

  describe('lights-aware model materials', () => {
    it('uses the existing standard material for ordinary models when lights are enabled', () => {
      const standardMaterial = new MeshStandardMaterial({ color: '#356789' })

      expect(getLightsAwareModelMaterial(standardMaterial, true)).toBe(
        standardMaterial,
      )

      standardMaterial.dispose()
    })

    it('uses an unlit Basic material for a model highlight even when lights are on', () => {
      const standardMaterial = new MeshStandardMaterial({
        map: new Texture(),
        color: '#356789',
        transparent: false,
      })

      const material = getLightsAwareModelMaterial(
        standardMaterial,
        true,
        true,
      ) as MeshBasicMaterial

      expect(material).toBeInstanceOf(MeshBasicMaterial)
      expect(material.map).toBe(standardMaterial.map)
      expect(material.color).toEqual(new Color('yellow'))

      material.dispose()
      standardMaterial.dispose()
      standardMaterial.map?.dispose()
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

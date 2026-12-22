import { describe, expect, it } from 'vitest'
import { Group } from 'three'
// Troika's bundled declarations are not exposed by its package metadata.
// @ts-expect-error TS7016
import { Text } from 'troika-three-text'
import { createBirdsEyeAppearance } from '../../world/birdsEyeAppearance'

describe("Bird's eye text fading", () => {
  for (const outline of [false, true]) {
    it(`preserves Troika shaders and cleanup with outline ${outline}`, () => {
      const text = new Text()
      if (outline) text.outlineWidth = 0.1
      const original = text.material
      const originalMain = Array.isArray(original) ? original[1] : original
      const root = new Group()
      root.add(text)
      const manager = createBirdsEyeAppearance(root, 0.2)
      const faded = text.material
      const fadedMain = Array.isArray(faded) ? faded[1] : faded
      expect(fadedMain).not.toBe(originalMain)
      expect(fadedMain.opacity).toBe(0.2)
      const originalShader = {
        vertexShader: 'void main() {}',
        fragmentShader: 'void main() {}',
        uniforms: {},
      }
      const fadedShader = { ...originalShader, uniforms: {} }
      expect(() =>
        originalMain.onBeforeCompile(originalShader, {}),
      ).not.toThrow()
      expect(() => fadedMain.onBeforeCompile(fadedShader, {})).not.toThrow()
      expect(fadedShader.vertexShader).toBe(originalShader.vertexShader)
      expect(fadedShader.fragmentShader).toBe(originalShader.fragmentShader)
      manager.refresh()
      const afterRefresh = text.material
      expect(Array.isArray(afterRefresh) ? afterRefresh[1] : afterRefresh).toBe(
        fadedMain,
      )
      manager.dispose()
      const restored = text.material
      expect(Array.isArray(restored) ? restored[1] : restored).toBe(
        originalMain,
      )
      text.dispose()
    })
  }
})

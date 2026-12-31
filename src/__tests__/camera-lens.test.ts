import { describe, expect, it } from 'vitest'
import {
  getAutomaticCameraFov,
  getCameraMaxDistance,
  scaleCameraDistanceForFov,
} from '../data/cameraLens'

describe('automatic camera lens', () => {
  it('fits the wider side within 60 degrees down to the 15 degree floor', () => {
    expect(getAutomaticCameraFov(3.1, 1)).toBeCloseTo(21.1, 1)
    expect(getAutomaticCameraFov(16, 9)).toBeCloseTo(36, 0)
    expect(getAutomaticCameraFov(844, 390)).toBeLessThan(45)
    expect(getAutomaticCameraFov(390, 844)).toBe(45)
    expect(getAutomaticCameraFov(100, 1)).toBe(15)
  })

  it('falls back to 45 degrees for invalid viewport dimensions', () => {
    expect(getAutomaticCameraFov(0, 800)).toBe(45)
    expect(getAutomaticCameraFov(Number.NaN, 800)).toBe(45)
  })

  it('scales the distance limit from the existing 65 degree limit', () => {
    expect(getCameraMaxDistance(65)).toBeCloseTo(100)
    expect(getCameraMaxDistance(30)).toBeGreaterThan(100)
    expect(getCameraMaxDistance(90)).toBe(100)
    expect(scaleCameraDistanceForFov(100, 65, 30)).toBeCloseTo(
      getCameraMaxDistance(30),
    )
  })
})

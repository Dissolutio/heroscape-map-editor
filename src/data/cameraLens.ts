import { CAMERA_FOV } from '../utils/constants'

export const CAMERA_FOV_RANGE = { min: 20, max: 90, step: 1 } as const

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

export function getAutomaticCameraFov(width: number, height: number): number {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return 45
  }

  const aspect = width / height
  if (aspect <= 1) return 45

  const fov = toDegrees(2 * Math.atan(Math.tan(toRadians(30)) / aspect))
  return Math.max(15, Math.min(45, fov))
}

export function getCameraMaxDistance(fov: number): number {
  const scaledDistance =
    (100 * Math.tan(toRadians(CAMERA_FOV / 2))) / Math.tan(toRadians(fov / 2))
  return Math.max(100, scaledDistance)
}

export function scaleCameraDistanceForFov(
  distance: number,
  previousFov: number,
  nextFov: number,
): number {
  const scaledDistance =
    (distance * Math.tan(toRadians(previousFov / 2))) /
    Math.tan(toRadians(nextFov / 2))
  return Math.min(getCameraMaxDistance(nextFov), Math.max(1, scaledDistance))
}

export function sanitizeCameraFov(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(CAMERA_FOV_RANGE.max, Math.max(CAMERA_FOV_RANGE.min, value))
    : CAMERA_FOV
}

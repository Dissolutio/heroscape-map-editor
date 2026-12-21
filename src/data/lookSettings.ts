import { CAMERA_FOV } from '../utils/constants'
import {
  LIGHTING_PRESETS,
  type LightingPresetId,
  type LightingPresetSelection,
} from './lightingPresets'

export type ToneMapping = 'none' | 'neutral' | 'aces' | 'agx'

export type LookSettings = {
  toneMapping: ToneMapping
  exposure: number
  lightingPreset: LightingPresetSelection
  keyDirection: readonly [number, number, number]
  keyColor: string
  keyIntensity: number
  skyColor: string
  groundColor: string
  fillIntensity: number
  ambientIntensity: number
  hemisphereIntensity: number
  pointLightIntensity: number
  lightColor: string
  shine: number
  customBackgroundColor?: boolean
  customTableColor?: boolean
  backgroundColor: string
  tableColor: string
  transparentPictureBackground: boolean
  fov: number
}

export const LOOK_SETTINGS_VERSION = 1

const DEFAULT_LIGHTING_PRESET = LIGHTING_PRESETS.midday

export const DEFAULT_LOOK_SETTINGS: LookSettings = {
  toneMapping: 'aces',
  exposure: 1,
  lightingPreset: 'midday',
  ...DEFAULT_LIGHTING_PRESET,
  ambientIntensity: 0.5,
  hemisphereIntensity: 0.5,
  pointLightIntensity: 200,
  lightColor: '#ffffff',
  shine: 1,
  backgroundColor: '#ffffff',
  tableColor: '#ffffff',
  transparentPictureBackground: false,
  fov: CAMERA_FOV,
}

export const LOOK_SETTING_RANGES = {
  exposure: { min: 0.3, max: 3, step: 0.05 },
  keyIntensity: { min: 0, max: 5, step: 0.05 },
  keyDirectionX: { min: -1, max: 1, step: 0.05 },
  keyDirectionY: { min: 0.05, max: 1.5, step: 0.05 },
  keyDirectionZ: { min: -1, max: 1, step: 0.05 },
  fillIntensity: { min: 0, max: 2, step: 0.05 },
  ambientIntensity: { min: 0, max: 4, step: 0.05 },
  hemisphereIntensity: { min: 0, max: 2, step: 0.05 },
  pointLightIntensity: { min: 0, max: 400, step: 5 },
  shine: { min: 0.5, max: 2.5, step: 0.05 },
  fov: { min: 20, max: 90, step: 1 },
} as const

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isToneMapping = (value: unknown): value is ToneMapping =>
  value === 'none' || value === 'neutral' || value === 'aces' || value === 'agx'

const sanitizeNumber = (
  value: unknown,
  fallback: number,
  min: number,
  max: number,
) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback

const sanitizeColor = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : fallback

const isLightingPresetId = (value: unknown): value is LightingPresetId =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(LIGHTING_PRESETS, value)

const sanitizeDirection = (
  value: unknown,
  fallback: readonly [number, number, number],
): readonly [number, number, number] => {
  if (!Array.isArray(value) || value.length !== 3) return fallback
  const direction = [
    sanitizeNumber(value[0], fallback[0], -1, 1),
    sanitizeNumber(value[1], fallback[1], 0.05, 1.5),
    sanitizeNumber(value[2], fallback[2], -1, 1),
  ] as const
  return direction.every(Number.isFinite) &&
    direction.some((coordinate) => coordinate !== 0)
    ? direction
    : fallback
}

const samePresetValues = (
  settings: Pick<
    LookSettings,
    | 'keyDirection'
    | 'keyColor'
    | 'keyIntensity'
    | 'skyColor'
    | 'groundColor'
    | 'fillIntensity'
  >,
  preset: (typeof LIGHTING_PRESETS)[LightingPresetId],
) =>
  settings.keyDirection.every(
    (coordinate, index) => coordinate === preset.keyDirection[index],
  ) &&
  settings.keyColor === preset.keyColor &&
  settings.keyIntensity === preset.keyIntensity &&
  settings.skyColor === preset.skyColor &&
  settings.groundColor === preset.groundColor &&
  settings.fillIntensity === preset.fillIntensity

export function sanitizeLookSettings(value: unknown): LookSettings {
  const settings = isRecord(value) ? value : {}
  const presetWasSaved = Object.prototype.hasOwnProperty.call(
    settings,
    'lightingPreset',
  )
  const savedPreset = settings.lightingPreset
  const isValidSavedPreset =
    isLightingPresetId(savedPreset) || savedPreset === 'custom'
  const preset = isLightingPresetId(savedPreset)
    ? LIGHTING_PRESETS[savedPreset]
    : DEFAULT_LIGHTING_PRESET
  const useSavedLighting = presetWasSaved && isValidSavedPreset
  const lighting = {
    keyDirection: sanitizeDirection(
      useSavedLighting ? settings.keyDirection : undefined,
      preset.keyDirection,
    ),
    keyColor: sanitizeColor(
      useSavedLighting ? settings.keyColor : undefined,
      preset.keyColor,
    ),
    keyIntensity: sanitizeNumber(
      useSavedLighting ? settings.keyIntensity : undefined,
      preset.keyIntensity,
      LOOK_SETTING_RANGES.keyIntensity.min,
      LOOK_SETTING_RANGES.keyIntensity.max,
    ),
    skyColor: sanitizeColor(
      useSavedLighting ? settings.skyColor : undefined,
      preset.skyColor,
    ),
    groundColor: sanitizeColor(
      useSavedLighting ? settings.groundColor : undefined,
      preset.groundColor,
    ),
    fillIntensity: sanitizeNumber(
      useSavedLighting ? settings.fillIntensity : undefined,
      preset.fillIntensity,
      LOOK_SETTING_RANGES.fillIntensity.min,
      LOOK_SETTING_RANGES.fillIntensity.max,
    ),
  }
  const lightingPreset: LightingPresetSelection =
    !presetWasSaved || !isValidSavedPreset
      ? 'midday'
      : savedPreset === 'custom'
        ? 'custom'
        : samePresetValues(lighting, preset)
          ? savedPreset
          : 'custom'
  return {
    toneMapping: isToneMapping(settings.toneMapping)
      ? settings.toneMapping
      : DEFAULT_LOOK_SETTINGS.toneMapping,
    exposure: sanitizeNumber(
      settings.exposure,
      DEFAULT_LOOK_SETTINGS.exposure,
      LOOK_SETTING_RANGES.exposure.min,
      LOOK_SETTING_RANGES.exposure.max,
    ),
    lightingPreset,
    ...lighting,
    ambientIntensity: sanitizeNumber(
      settings.ambientIntensity,
      DEFAULT_LOOK_SETTINGS.ambientIntensity,
      LOOK_SETTING_RANGES.ambientIntensity.min,
      LOOK_SETTING_RANGES.ambientIntensity.max,
    ),
    hemisphereIntensity: sanitizeNumber(
      settings.hemisphereIntensity,
      DEFAULT_LOOK_SETTINGS.hemisphereIntensity,
      LOOK_SETTING_RANGES.hemisphereIntensity.min,
      LOOK_SETTING_RANGES.hemisphereIntensity.max,
    ),
    pointLightIntensity: sanitizeNumber(
      settings.pointLightIntensity,
      DEFAULT_LOOK_SETTINGS.pointLightIntensity,
      LOOK_SETTING_RANGES.pointLightIntensity.min,
      LOOK_SETTING_RANGES.pointLightIntensity.max,
    ),
    lightColor: sanitizeColor(
      settings.lightColor,
      DEFAULT_LOOK_SETTINGS.lightColor,
    ),
    shine: sanitizeNumber(
      settings.shine,
      DEFAULT_LOOK_SETTINGS.shine,
      LOOK_SETTING_RANGES.shine.min,
      LOOK_SETTING_RANGES.shine.max,
    ),
    ...(settings.customBackgroundColor === true && {
      customBackgroundColor: true,
    }),
    ...(settings.customTableColor === true && { customTableColor: true }),
    backgroundColor: sanitizeColor(
      settings.backgroundColor,
      DEFAULT_LOOK_SETTINGS.backgroundColor,
    ),
    tableColor: sanitizeColor(
      settings.tableColor,
      DEFAULT_LOOK_SETTINGS.tableColor,
    ),
    transparentPictureBackground:
      typeof settings.transparentPictureBackground === 'boolean'
        ? settings.transparentPictureBackground
        : DEFAULT_LOOK_SETTINGS.transparentPictureBackground,
    fov: sanitizeNumber(
      settings.fov,
      DEFAULT_LOOK_SETTINGS.fov,
      LOOK_SETTING_RANGES.fov.min,
      LOOK_SETTING_RANGES.fov.max,
    ),
  }
}

export function clampLookRoughness(roughness: number, shine: number) {
  return Math.min(1, Math.max(0.04, roughness * shine))
}

export function getAmbientIntensity(
  settings: LookSettings,
  isLightsAndShadowsRender: boolean,
) {
  return settings.ambientIntensity * (isLightsAndShadowsRender ? 1 : 4)
}

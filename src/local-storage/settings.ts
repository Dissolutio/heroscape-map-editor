import { isEqual } from 'lodash'
import {
  DEFAULT_LOOK_SETTINGS,
  sanitizeLookSettings,
  type LookSettings,
} from '../data/lookSettings'
import { sanitizeCameraFov } from '../data/cameraLens'
import { CAMERA_FOV } from '../utils/constants'
import {
  sanitizeSymmetryGuideSettings,
  type SymmetryGuideSettings,
} from '../data/symmetryGuide'
import { sanitizeHotkeyOverrides, type HotkeyOverrides } from '../data/hotkeys'
import { blankPieceInventory } from '../inventory/blankInventory'
import {
  PiecePrefixes,
  type PieceInventory,
  type TerrainConstraintSource,
} from '../types'
import { normalizePieceInventory } from '../utils/piece-inventory'
import { hasActiveTerrainConstraints } from '../utils/terrain-constraints'
import { LS_KEYS } from './keys'
import {
  safeGetJSON,
  safeHasItem,
  safeRemove,
  safeSetItem,
} from './safeStorage'

export type LightPosition = [number, number, number]
export type GraphicsTier = 'low' | 'medium' | 'high'
export type PdfRenderFormat =
  'coversheet' | 'shortHeader' | 'condensedCoversheet'

export type Theme = 'system' | 'light' | 'dark'
export type CameraMode = 'free' | 'birdsEye'
export type BirdsEyeLook = 'models' | 'flatTiles'

export type SettingsValues = {
  theme: Theme
  graphicsTier: GraphicsTier
  cameraMode: CameraMode
  birdsEyeLook: BirdsEyeLook
  isBirdsEyeLookExplicit: boolean
  isShowBirdsEyeColorBorders: boolean
  isOrthoCam: boolean
  isAutomaticCameraFov: boolean
  cameraFov: number
  isLightsAndShadowsRender: boolean
  isShowLightControls: boolean
  isTopOutlinedInterlockHexes: boolean
  isObjectiveMarkerNumbersFaceCamera: boolean
  includeVCContent: boolean
  useHighQualityForPicture: boolean
  isDisplayCapHeights: boolean
  isHideTableTop: boolean
  isShowInfiniteGrid: boolean
  useLegacyStartZones: boolean
  isOverlayPiecesFollowLand: boolean
  isShowActionLog: boolean
  isScrollWheelRotatesPieces: boolean
  isVibrationEnabled: boolean
  isLeftHandedLayout: boolean
  hasDismissedScrollWheelRotationHint: boolean
  pdfRenderFormat: PdfRenderFormat
  isShowPDFInventory: boolean
  isPdfColorBorders: boolean
  isShowPdfOverlayLayer: boolean
  isShowPdfOverlayOnPlacedLevel: boolean
  isShowPdfGridLinesOverSublevels: boolean
  isShowPdfLevelLogo: boolean
  isShowPdfTileLetters: boolean
  isShowPdfBuriedMarks: boolean
  isShowPdfPieceLegend: boolean
  isShowPdfLadderOverlay: boolean
  is2DOverlayLevelEnabled: boolean
  isShow2DExportLevelLogo: boolean
  isShow2DExportLevelLogoLiveText: boolean
  isShow2DExportTileLetters: boolean
  isShow2DExportBuriedMarks: boolean
  exportPaddingHexes: number
  lastPenMode: string
  lastPenSize: number
  lightPositions: Record<string, LightPosition>
  terrainConstraintSource: TerrainConstraintSource
  customConstraintInventory: PieceInventory
  customConstraintInventoryFileName: string
  genericSolidCapColor: string
  genericSolidSideColor: string
  genericFluidCapColor: string
  genericFluidSideColor: string
  rememberedMapAuthor: string
  lookSettings: LookSettings
  hotkeyOverrides: HotkeyOverrides
  symmetryGuide: SymmetryGuideSettings
}

export const SETTINGS_DEFAULTS: SettingsValues = {
  theme: 'system',
  graphicsTier: 'low',
  cameraMode: 'free',
  birdsEyeLook: 'flatTiles',
  isBirdsEyeLookExplicit: false,
  isShowBirdsEyeColorBorders: false,
  isOrthoCam: false,
  isAutomaticCameraFov: true,
  cameraFov: CAMERA_FOV,
  isLightsAndShadowsRender: true,
  isShowLightControls: true,
  isTopOutlinedInterlockHexes: true,
  isObjectiveMarkerNumbersFaceCamera: false,
  includeVCContent: false,
  useHighQualityForPicture: false,
  isDisplayCapHeights: false,
  isHideTableTop: false,
  isShowInfiniteGrid: false,
  useLegacyStartZones: false,
  isOverlayPiecesFollowLand: true,
  isShowActionLog: true,
  isScrollWheelRotatesPieces: true,
  isVibrationEnabled: true,
  isLeftHandedLayout: false,
  hasDismissedScrollWheelRotationHint: false,
  pdfRenderFormat: 'coversheet',
  isShowPDFInventory: true,
  isPdfColorBorders: false,
  isShowPdfOverlayLayer: true,
  isShowPdfOverlayOnPlacedLevel: false,
  isShowPdfGridLinesOverSublevels: true,
  isShowPdfLevelLogo: true,
  isShowPdfTileLetters: false,
  isShowPdfBuriedMarks: false,
  isShowPdfPieceLegend: false,
  isShowPdfLadderOverlay: false,
  is2DOverlayLevelEnabled: true,
  isShow2DExportLevelLogo: true,
  isShow2DExportLevelLogoLiveText: false,
  isShow2DExportTileLetters: true,
  isShow2DExportBuriedMarks: false,
  exportPaddingHexes: 1,
  lastPenMode: 'g',
  lastPenSize: 1,
  lightPositions: {},
  terrainConstraintSource: 'setsUsed',
  customConstraintInventory: blankPieceInventory,
  customConstraintInventoryFileName: '',
  genericSolidCapColor: '#e63cc8',
  genericSolidSideColor: '#a01e8c',
  genericFluidCapColor: '#ff96e6',
  genericFluidSideColor: '#c864b4',
  rememberedMapAuthor: '',
  lookSettings: DEFAULT_LOOK_SETTINGS,
  hotkeyOverrides: {},
  symmetryGuide: {
    mapId: '',
    isOn: false,
    layout: 'halfTurn',
    center: { q: 0, r: 0 },
  },
}

export const SETTINGS_KEYS = Object.keys(
  SETTINGS_DEFAULTS,
) as (keyof SettingsValues)[]

export function resetGenericTerrainColorSettings(
  settings: SettingsValues,
): SettingsValues {
  return {
    ...settings,
    genericSolidCapColor: SETTINGS_DEFAULTS.genericSolidCapColor,
    genericSolidSideColor: SETTINGS_DEFAULTS.genericSolidSideColor,
    genericFluidCapColor: SETTINGS_DEFAULTS.genericFluidCapColor,
    genericFluidSideColor: SETTINGS_DEFAULTS.genericFluidSideColor,
  }
}

type SettingsBlob = {
  v: 1
  values: Partial<SettingsValues>
}

type SettingsStorage = {
  setItem: (key: string, value: string) => boolean
  removeItem: (key: string) => boolean
}

const defaultSettings = (): SettingsValues => ({
  ...SETTINGS_DEFAULTS,
  lightPositions: {},
  customConstraintInventory: { ...blankPieceInventory },
  symmetryGuide: {
    ...SETTINGS_DEFAULTS.symmetryGuide,
    center: { ...SETTINGS_DEFAULTS.symmetryGuide.center },
  },
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPdfRenderFormat = (value: unknown): value is PdfRenderFormat =>
  value === 'coversheet' ||
  value === 'shortHeader' ||
  value === 'condensedCoversheet'

const isTerrainConstraintSource = (
  value: unknown,
): value is TerrainConstraintSource =>
  value === 'none' ||
  value === 'setsUsed' ||
  value === 'personalInventory' ||
  value === 'inventoryFile'

const isLightPositions = (
  value: unknown,
): value is Record<string, LightPosition> =>
  isRecord(value) &&
  Object.values(value).every(
    (position) =>
      Array.isArray(position) &&
      position.length === 3 &&
      position.every((coordinate) => Number.isFinite(coordinate)),
  )

const validSettingValue = (
  key: keyof SettingsValues,
  value: unknown,
): unknown => {
  if (
    [
      'isOrthoCam',
      'isAutomaticCameraFov',
      'isLightsAndShadowsRender',
      'isShowLightControls',
      'isTopOutlinedInterlockHexes',
      'isObjectiveMarkerNumbersFaceCamera',
      'isShowBirdsEyeColorBorders',
      'isBirdsEyeLookExplicit',
      'includeVCContent',
      'useHighQualityForPicture',
      'isDisplayCapHeights',
      'isHideTableTop',
      'isShowInfiniteGrid',
      'useLegacyStartZones',
      'isOverlayPiecesFollowLand',
      'isShowActionLog',
      'isScrollWheelRotatesPieces',
      'isVibrationEnabled',
      'isLeftHandedLayout',
      'hasDismissedScrollWheelRotationHint',
      'isShowPDFInventory',
      'isPdfColorBorders',
      'isShowPdfOverlayLayer',
      'isShowPdfOverlayOnPlacedLevel',
      'isShowPdfGridLinesOverSublevels',
      'isShowPdfLevelLogo',
      'isShowPdfTileLetters',
      'isShowPdfBuriedMarks',
      'isShowPdfPieceLegend',
      'isShowPdfLadderOverlay',
      'is2DOverlayLevelEnabled',
      'isShow2DExportLevelLogo',
      'isShow2DExportLevelLogoLiveText',
      'isShow2DExportTileLetters',
      'isShow2DExportBuriedMarks',
    ].includes(key)
  ) {
    return typeof value === 'boolean' ? value : undefined
  }

  switch (key) {
    case 'cameraFov':
      return typeof value === 'number' && Number.isFinite(value)
        ? sanitizeCameraFov(value)
        : undefined
    case 'exportPaddingHexes':
      return typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 3
        ? value
        : undefined
    case 'theme':
      return value === 'light' || value === 'dark' || value === 'system'
        ? value
        : undefined
    case 'graphicsTier':
      return value === 'low' || value === 'medium' || value === 'high'
        ? value
        : undefined
    case 'cameraMode':
      return value === 'free' || value === 'birdsEye' ? value : undefined
    case 'birdsEyeLook':
      return value === 'models' || value === 'flatTiles' ? value : undefined
    case 'pdfRenderFormat':
      return isPdfRenderFormat(value) ? value : undefined
    case 'terrainConstraintSource':
      // Older versions saved 'none' after editing a map without sets.
      return isTerrainConstraintSource(value) && value !== 'none'
        ? value
        : undefined
    case 'customConstraintInventory':
      return isRecord(value) ? normalizePieceInventory(value) : undefined
    case 'customConstraintInventoryFileName':
    case 'lastPenMode':
    case 'rememberedMapAuthor':
      return typeof value === 'string' ? value : undefined
    case 'genericSolidCapColor':
    case 'genericSolidSideColor':
    case 'genericFluidCapColor':
    case 'genericFluidSideColor':
      return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
        ? value
        : undefined
    case 'lastPenSize':
      return typeof value === 'number' && Number.isFinite(value) && value > 0
        ? value
        : undefined
    case 'lightPositions':
      return isLightPositions(value) ? value : undefined
    case 'lookSettings':
      return sanitizeLookSettings(value)
    case 'hotkeyOverrides':
      return sanitizeHotkeyOverrides(value).overrides
    case 'symmetryGuide':
      return sanitizeSymmetryGuideSettings(value)
    default:
      return undefined
  }
}

export function migrateSettings(blob: unknown): unknown {
  if (!isRecord(blob) || blob.v !== 1 || !isRecord(blob.values)) {
    return blob
  }

  const values = { ...blob.values }
  const needsOrthoMigration = !Object.prototype.hasOwnProperty.call(
    values,
    'isOrthoCam',
  )
  if (needsOrthoMigration) {
    values.isOrthoCam = true
  }
  const oldLookSettings = isRecord(values.lookSettings)
    ? { ...values.lookSettings }
    : undefined
  const oldFov = oldLookSettings?.fov
  if (
    !oldLookSettings ||
    !Object.prototype.hasOwnProperty.call(oldLookSettings, 'fov')
  ) {
    return needsOrthoMigration ? { ...blob, values } : blob
  }

  delete oldLookSettings.fov
  values.lookSettings = oldLookSettings

  if (typeof oldFov === 'number' && Number.isFinite(oldFov)) {
    if (!Object.prototype.hasOwnProperty.call(values, 'cameraFov')) {
      values.cameraFov = sanitizeCameraFov(oldFov)
    }
    if (!Object.prototype.hasOwnProperty.call(values, 'isAutomaticCameraFov')) {
      values.isAutomaticCameraFov = oldFov === CAMERA_FOV
    }
  }

  return { ...blob, values }
}

function validatedSettings(
  values: unknown,
  base: SettingsValues = defaultSettings(),
): SettingsValues {
  if (!isRecord(values)) return base
  const result = { ...base }
  for (const key of SETTINGS_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(values, key)) continue
    const value = validSettingValue(key, values[key])
    if (value !== undefined) {
      Object.assign(result, { [key]: value })
    }
  }
  if (
    Object.prototype.hasOwnProperty.call(values, 'birdsEyeLook') &&
    validSettingValue('birdsEyeLook', values.birdsEyeLook) !== undefined
  ) {
    result.isBirdsEyeLookExplicit = true
  }
  return result
}

function getOldMapConstraintSettings(): Partial<SettingsValues> | null {
  const savedMap = safeGetJSON(LS_KEYS.lastMap)
  const state =
    isRecord(savedMap) && isRecord(savedMap.state) ? savedMap.state : savedMap
  if (!isRecord(state)) return null

  const legacyKeys = [
    'terrainConstraintSource',
    'customConstraintInventory',
    'customConstraintInventoryFileName',
  ] as const
  const legacyValues: Record<string, unknown> = {}
  for (const key of legacyKeys) {
    if (Object.prototype.hasOwnProperty.call(state, key)) {
      legacyValues[key] = state[key]
    }
  }
  return Object.keys(legacyValues).length
    ? (validatedSettings(legacyValues) as Partial<SettingsValues>)
    : null
}

export function serializeSettings(values: SettingsValues): SettingsBlob | null {
  const differences: Partial<SettingsValues> = {}
  for (const key of SETTINGS_KEYS) {
    if (!isEqual(values[key], SETTINGS_DEFAULTS[key])) {
      Object.assign(differences, { [key]: values[key] })
    }
  }
  if (values.isBirdsEyeLookExplicit) {
    differences.birdsEyeLook = values.birdsEyeLook
  }
  if (Object.keys(differences).length > 0) {
    differences.isOrthoCam = values.isOrthoCam
  }
  return Object.keys(differences).length ? { v: 1, values: differences } : null
}

export function saveCameraModePreference(cameraMode: CameraMode) {
  return safeSetItem(LS_KEYS.cameraModePreference, JSON.stringify(cameraMode))
}

export function loadCameraLockPreference() {
  return safeGetJSON(LS_KEYS.cameraLockPreference) === true
}

export function saveCameraLockPreference(isLocked: boolean) {
  return safeSetItem(LS_KEYS.cameraLockPreference, JSON.stringify(isLocked))
}

export function loadSettings(): SettingsValues {
  const savedCameraMode = validSettingValue(
    'cameraMode',
    safeGetJSON(LS_KEYS.cameraModePreference),
  ) as CameraMode | undefined
  const isNewPhone =
    savedCameraMode === undefined &&
    safeHasItem(LS_KEYS.settings) === false &&
    safeHasItem(LS_KEYS.lastMap) === false &&
    safeHasItem(LS_KEYS.lightingStep1Migration) === false &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 599px)').matches
  if (isNewPhone) saveCameraModePreference('birdsEye')
  const applyLightingMigration = (
    settings: SettingsValues,
    persistSettings = false,
  ) => {
    settings = {
      ...settings,
      cameraMode:
        savedCameraMode ?? (isNewPhone ? 'birdsEye' : settings.cameraMode),
    }
    if (safeHasItem(LS_KEYS.lightingStep1Migration) === true) return settings

    const shouldSaveMigratedSettings =
      persistSettings || settings.isLightsAndShadowsRender === false
    const migrated = {
      ...settings,
      isLightsAndShadowsRender: true,
    }
    safeSetItem(LS_KEYS.lightingStep1Migration, '1')
    if (shouldSaveMigratedSettings) {
      const serialized = serializeSettings(migrated)
      if (serialized) {
        safeSetItem(LS_KEYS.settings, JSON.stringify(serialized))
      }
    }
    return migrated
  }
  const finishLoad = (settings: SettingsValues) => {
    settings = applyLightingMigration(settings)
    if (safeHasItem(LS_KEYS.genericPenModeMigration) === false) {
      const savedMap = safeGetJSON(LS_KEYS.lastMap)
      const mapState =
        isRecord(savedMap) && isRecord(savedMap.state)
          ? savedMap.state
          : savedMap
      const savedHexMap =
        isRecord(mapState) && isRecord(mapState.hexMap)
          ? mapState.hexMap
          : undefined
      const setsUsed = Array.isArray(savedHexMap?.setsUsed)
        ? savedHexMap.setsUsed.filter(
            (setID): setID is string => typeof setID === 'string',
          )
        : undefined
      if (
        settings.lastPenMode === PiecePrefixes.generic &&
        !hasActiveTerrainConstraints({
          setsUsed,
          terrainConstraintSource: settings.terrainConstraintSource,
          customConstraintInventoryFileName:
            settings.customConstraintInventoryFileName,
        })
      ) {
        settings = {
          ...settings,
          lastPenMode: PiecePrefixes.grass,
          lastPenSize: 1,
        }
        const serialized = serializeSettings(settings)
        if (serialized) {
          safeSetItem(LS_KEYS.settings, JSON.stringify(serialized))
        } else {
          safeRemove(LS_KEYS.settings)
        }
      }
      safeSetItem(LS_KEYS.genericPenModeMigration, '1')
    }
    return settings
  }
  const hasStoredSettings = safeHasItem(LS_KEYS.settings)
  if (hasStoredSettings === false) {
    const legacySettings = getOldMapConstraintSettings()
    if (legacySettings) {
      return finishLoad(
        applyLightingMigration(validatedSettings(legacySettings), true),
      )
    }
    return finishLoad(defaultSettings())
  }
  if (hasStoredSettings === null) return finishLoad(defaultSettings())

  const stored = safeGetJSON(LS_KEYS.settings)
  if (stored === null) return finishLoad(defaultSettings())

  const migrated = migrateSettings(stored)
  if (!isRecord(migrated) || migrated.v !== 1 || !isRecord(migrated.values)) {
    return finishLoad(defaultSettings())
  }
  return finishLoad(validatedSettings(migrated.values))
}

export function resetSettings(): boolean {
  const settingsRemoved = safeRemove(LS_KEYS.settings)
  const cameraRemoved = safeRemove(LS_KEYS.cameraModePreference)
  const cameraLockRemoved = safeRemove(LS_KEYS.cameraLockPreference)
  return settingsRemoved && cameraRemoved && cameraLockRemoved
}

export function createSettingsWriter(storage: SettingsStorage, delay = 300) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: SettingsValues | undefined

  const flush = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (pending === undefined) return
    const values = pending
    pending = undefined
    const blob = serializeSettings(values)
    if (blob === null) {
      storage.removeItem(LS_KEYS.settings)
    } else {
      storage.setItem(LS_KEYS.settings, JSON.stringify(blob))
    }
  }

  return {
    schedule(values: SettingsValues) {
      pending = values
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(flush, delay)
    },
    flush,
  }
}

export function settingsChanged(
  previous: SettingsValues,
  current: SettingsValues,
): boolean {
  return SETTINGS_KEYS.some((key) => previous[key] !== current[key])
}

export function pickSettings(state: SettingsValues): SettingsValues {
  return Object.fromEntries(
    SETTINGS_KEYS.map((key) => [key, state[key]]),
  ) as SettingsValues
}

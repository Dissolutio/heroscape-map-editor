import { createStore } from 'zustand/vanilla'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { blankPieceInventory } from '../inventory/blankInventory'
import { terrainSetsByShortID } from '../data/terrainSets'
import { LIGHTING_PRESETS } from '../data/lightingPresets'
import {
  DEFAULT_LOOK_SETTINGS,
  clampLookRoughness,
  getAmbientIntensity,
  LOOK_SETTINGS_VERSION,
  sanitizeLookSettings,
} from '../data/lookSettings'
import { LS_KEYS } from '../local-storage/keys'
import {
  createSettingsWriter,
  loadSettings,
  migrateSettings,
  pickSettings,
  resetSettings,
  resetGenericTerrainColorSettings,
  loadCameraLockPreference,
  saveCameraLockPreference,
  saveCameraModePreference,
  serializeSettings,
  SETTINGS_DEFAULTS,
  SETTINGS_KEYS,
  settingsChanged,
  type SettingsValues,
} from '../local-storage/settings'
import type { AppState } from '../store/store'
import { safeGetJSON } from '../local-storage/safeStorage'
import { CAMERA_FOV } from '../utils/constants'
import {
  getAvailableLandPrefixesForInventory,
  getAvailableLandPrefixesForSets,
} from '../utils/terrain-constraints'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const values = new Map<string, string>()
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => {
    values.set(key, value)
  },
  removeItem: (key: string) => {
    values.delete(key)
  },
}

describe('settings persistence', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('starts with the camera unlocked on touch devices and remembers a choice', () => {
    vi.stubGlobal('window', {
      matchMedia: (query: string) => ({
        matches: query === '(pointer: coarse) and (hover: none)',
      }),
    })
    expect(loadCameraLockPreference()).toBe(false)
    expect(saveCameraLockPreference(true).ok).toBe(true)
    expect(loadCameraLockPreference()).toBe(true)
    expect(resetSettings()).toBe(true)
    expect(loadCameraLockPreference()).toBe(false)
  })

  it('defaults camera lock to unlocked on desktop', () => {
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
    })
    expect(loadCameraLockPreference()).toBe(false)
  })

  it('defaults and validates the shared SVG/PDF padding when loading settings', () => {
    storage.setItem(LS_KEYS.settings, JSON.stringify({ v: 1, values: {} }))
    expect(loadSettings().exportPaddingHexes).toBe(1)
    for (const padding of [0, 1, 3]) {
      storage.setItem(
        LS_KEYS.settings,
        JSON.stringify({ v: 1, values: { exportPaddingHexes: padding } }),
      )
      expect(loadSettings().exportPaddingHexes).toBe(padding)
    }
    for (const padding of [-1, 4, 1.5, '3', null]) {
      storage.setItem(
        LS_KEYS.settings,
        JSON.stringify({ v: 1, values: { exportPaddingHexes: padding } }),
      )
      expect(loadSettings().exportPaddingHexes).toBe(1)
    }
  })

  it('uses defaults when no settings are stored', () => {
    expect(loadSettings()).toEqual(SETTINGS_DEFAULTS)
    expect(SETTINGS_DEFAULTS.lastPenMode).toBe('g')
    expect(SETTINGS_DEFAULTS.lastPenSize).toBe(1)
    expect(SETTINGS_DEFAULTS.isLightsAndShadowsRender).toBe(true)
    expect(SETTINGS_DEFAULTS.isOrthoCam).toBe(false)
    expect(SETTINGS_DEFAULTS.isShowGridLines).toBe(true)
    expect(SETTINGS_DEFAULTS).toMatchObject({
      isShow2DExportLevelLogoLiveText: false,
      genericSolidCapColor: '#e63cc8',
      genericSolidSideColor: '#a01e8c',
      genericFluidCapColor: '#ff96e6',
      genericFluidSideColor: '#c864b4',
    })

    expect(LOOK_SETTINGS_VERSION).toBe(1)
    expect(DEFAULT_LOOK_SETTINGS).toEqual({
      toneMapping: 'aces',
      exposure: 1,
      lightingPreset: 'midday',
      ...LIGHTING_PRESETS.midday,
      ambientIntensity: 0.5,
      hemisphereIntensity: 0.5,
      pointLightIntensity: 200,
      lightColor: '#ffffff',
      shine: 1,
      backgroundColor: '#ffffff',
      tableColor: '#ffffff',
      transparentPictureBackground: false,
    })
    expect(SETTINGS_DEFAULTS.cameraFov).toBe(CAMERA_FOV)
    expect(SETTINGS_DEFAULTS.isAutomaticCameraFov).toBe(true)
    expect(getAmbientIntensity(DEFAULT_LOOK_SETTINGS, true)).toBe(0.5)
    expect(getAmbientIntensity(DEFAULT_LOOK_SETTINGS, false)).toBe(2)
  })

  it('persists and sanitizes the map-scoped symmetry guide setting', () => {
    const changed = {
      ...SETTINGS_DEFAULTS,
      symmetryGuide: {
        mapId: 'map-a',
        isOn: true,
        layout: 'halfTurn' as const,
        center: { q: 0.51, r: 4.49 },
      },
    }
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify(serializeSettings(changed)),
    )
    expect(loadSettings().symmetryGuide).toEqual({
      ...changed.symmetryGuide,
      center: { q: 0.5, r: 4.5 },
    })

    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          symmetryGuide: {
            mapId: 'map-a',
            isOn: true,
            layout: 'invalid',
            center: { q: 0, r: 0 },
          },
        },
      }),
    )
    expect(loadSettings().symmetryGuide).toEqual(
      SETTINGS_DEFAULTS.symmetryGuide,
    )
  })

  it('loads and persists hidden grid lines, and drops the older switches', () => {
    expect(loadSettings().isShowGridLines).toBe(true)
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          isShowGridLines: false,
          isHideTableTop: true,
          isShowInfiniteGrid: true,
        },
      }),
    )
    expect(loadSettings()).toEqual({
      ...SETTINGS_DEFAULTS,
      isShowGridLines: false,
      isOrthoCam: true,
    })
    expect(
      serializeSettings({ ...SETTINGS_DEFAULTS, isShowGridLines: false }),
    ).toEqual({
      v: 1,
      values: { isShowGridLines: false, isOrthoCam: false },
    })
  })

  it('defaults the Bird’s eye look to Flat tiles and preserves saved choices', () => {
    expect(SETTINGS_DEFAULTS.birdsEyeLook).toBe('flatTiles')
    expect(SETTINGS_DEFAULTS.isBirdsEyeLookExplicit).toBe(false)
    expect(
      serializeSettings({
        ...SETTINGS_DEFAULTS,
        birdsEyeLook: 'flatTiles',
        isBirdsEyeLookExplicit: true,
      }),
    ).toEqual({
      v: 1,
      values: {
        isBirdsEyeLookExplicit: true,
        birdsEyeLook: 'flatTiles',
        isOrthoCam: false,
      },
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: { birdsEyeLook: 'flatTiles' },
      }),
    )
    expect(loadSettings()).toMatchObject({
      birdsEyeLook: 'flatTiles',
      isBirdsEyeLookExplicit: true,
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: { birdsEyeLook: 'models' },
      }),
    )
    expect(loadSettings().birdsEyeLook).toBe('models')

    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { birdsEyeLook: 'invalid' } }),
    )
    expect(loadSettings().birdsEyeLook).toBe('flatTiles')
    expect(resetSettings()).toBe(true)
    expect(loadSettings().birdsEyeLook).toBe('flatTiles')
  })

  it('persists a deliberate Flat tiles choice even though it is the default', async () => {
    vi.useFakeTimers()
    vi.resetModules()
    const { default: store } = await import('../store/store')
    store.getState().setBirdsEyeLook('flatTiles')
    vi.advanceTimersByTime(300)

    expect(safeGetJSON(LS_KEYS.settings)).toMatchObject({
      values: {
        birdsEyeLook: 'flatTiles',
        isBirdsEyeLookExplicit: true,
      },
    })
  })

  it('starts new users with Grass and keeps terrain set limits in force', async () => {
    vi.resetModules()
    const { default: store } = await import('../store/store')
    const mapWithSets = (setsUsed: string[]) => ({
      hexMap: {
        id: 'first-visit',
        name: 'First visit',
        author: '',
        shape: 'rectangle',
        width: 3,
        length: 3,
        setsUsed,
      },
      boardPieces: [],
      boardHexes: {},
    })

    expect(store.getState()).toMatchObject({
      penMode: 'select',
      lastPenMode: 'g',
      lastPenSize: 1,
    })

    store.getState().loadMap(mapWithSets(['C']))
    expect(store.getState().lastPenMode).toBe('g')
    expect(store.getState().lastPenSize).toBe(1)

    const grasslessSet = Object.keys(terrainSetsByShortID).find(
      (id) => !getAvailableLandPrefixesForSets([id]).has('g'),
    )
    if (!grasslessSet) throw new Error('Expected a set without Grass')
    store.getState().loadMap(mapWithSets([grasslessSet]))
    expect(
      getAvailableLandPrefixesForSets([grasslessSet]).has(
        store.getState().lastPenMode,
      ),
    ).toBe(true)
    expect(store.getState().lastPenMode).not.toBe('g')
  })

  it('starts every new map with Grass or the first allowed land piece', async () => {
    vi.resetModules()
    const { default: store } = await import('../store/store')
    const grasslessSet = Object.keys(terrainSetsByShortID).find(
      (id) => !getAvailableLandPrefixesForSets([id]).has('g'),
    )
    if (!grasslessSet) throw new Error('Expected a set without Grass')
    const shapes = ['infinite', 'rectangle', 'hexagon'] as const

    for (const shape of shapes) {
      store.getState().togglePenMode('gn')
      store.getState().loadMap({
        hexMap: {
          id: `new-${shape}`,
          name: 'New map',
          author: '',
          shape,
          width: 3,
          length: 3,
          setsUsed: [],
        },
        boardPieces: [],
        boardHexes: {},
      })
      store.getState().prepareNewMapPenMode()
      expect(store.getState()).toMatchObject({
        // Grass is the Active Piece, but a new map doesn't start painting
        penMode: 'select',
        lastPenMode: 'g',
        lastPenSize: 1,
      })

      store.getState().loadMap({
        hexMap: {
          id: `new-grassless-${shape}`,
          name: 'New map',
          author: '',
          shape,
          width: 3,
          length: 3,
          setsUsed: [grasslessSet],
        },
        boardPieces: [],
        boardHexes: {},
      })
      store.getState().prepareNewMapPenMode()
      const allowed = getAvailableLandPrefixesForSets([grasslessSet])
      expect(allowed.has(store.getState().lastPenMode)).toBe(true)
      expect(store.getState().penMode).toBe('select')
      expect(store.getState().lastPenMode).not.toBe('g')
    }
  })

  it('replaces a stored Generic pen once but preserves later Generic choices', async () => {
    vi.useFakeTimers()
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { lastPenMode: 'gn' } }),
    )
    vi.resetModules()
    const { default: store } = await import('../store/store')
    expect(store.getState().lastPenMode).toBe('g')

    store.getState().togglePenMode('gn')
    store.getState().togglePenMode('select')
    vi.advanceTimersByTime(300)

    vi.resetModules()
    const { default: reloadedStore } = await import('../store/store')
    expect(reloadedStore.getState().lastPenMode).toBe('gn')
  })

  it('defaults Bird’s eye color borders off and persists/resets the preference', () => {
    expect(SETTINGS_DEFAULTS.isShowBirdsEyeColorBorders).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = {
      ...SETTINGS_DEFAULTS,
      isShowBirdsEyeColorBorders: true,
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: { isShowBirdsEyeColorBorders: true, isOrthoCam: false },
    })

    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings().isShowBirdsEyeColorBorders).toBe(true)
    expect(resetSettings()).toBe(true)
    expect(loadSettings().isShowBirdsEyeColorBorders).toBe(false)
  })

  it('defaults wheel rotation on and persists/resets the preference', () => {
    expect(SETTINGS_DEFAULTS.isScrollWheelRotatesPieces).toBe(true)
    expect(SETTINGS_DEFAULTS.hasDismissedScrollWheelRotationHint).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = {
      ...SETTINGS_DEFAULTS,
      isScrollWheelRotatesPieces: false,
      hasDismissedScrollWheelRotationHint: true,
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: {
        isScrollWheelRotatesPieces: false,
        hasDismissedScrollWheelRotationHint: true,
        isOrthoCam: false,
      },
    })

    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings()).toMatchObject({
      isScrollWheelRotatesPieces: false,
      hasDismissedScrollWheelRotationHint: true,
    })
    expect(resetSettings()).toBe(true)
    expect(loadSettings()).toMatchObject({
      isScrollWheelRotatesPieces: true,
      hasDismissedScrollWheelRotationHint: false,
    })
  })

  it('defaults vibration on and persists/resets the preference', () => {
    expect(SETTINGS_DEFAULTS.isVibrationEnabled).toBe(true)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()
    const changed = { ...SETTINGS_DEFAULTS, isVibrationEnabled: false }
    expect(serializeSettings(changed)).toEqual({
      v: 1,
      values: { isVibrationEnabled: false, isOrthoCam: false },
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify(serializeSettings(changed)),
    )
    expect(loadSettings().isVibrationEnabled).toBe(false)
    expect(resetSettings()).toBe(true)
    expect(loadSettings().isVibrationEnabled).toBe(true)
  })

  it('defaults left-handed layout off and persists/resets the preference', () => {
    expect(SETTINGS_DEFAULTS.isLeftHandedLayout).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()
    const changed = { ...SETTINGS_DEFAULTS, isLeftHandedLayout: true }
    expect(serializeSettings(changed)).toEqual({
      v: 1,
      values: { isLeftHandedLayout: true, isOrthoCam: false },
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify(serializeSettings(changed)),
    )
    expect(loadSettings().isLeftHandedLayout).toBe(true)
    expect(resetSettings()).toBe(true)
    expect(loadSettings().isLeftHandedLayout).toBe(false)
  })

  it('migrates older camera settings to Free and validates the saved mode', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { isOrthoCam: false } }),
    )
    expect(loadSettings()).toMatchObject({
      cameraMode: 'free',
      isOrthoCam: false,
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: { cameraMode: 'birdsEye', isOrthoCam: false },
      }),
    )
    expect(loadSettings()).toMatchObject({
      cameraMode: 'birdsEye',
      isOrthoCam: false,
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { cameraMode: 'invalid' } }),
    )
    expect(loadSettings().cameraMode).toBe('free')
  })

  it('starts new phones in Bird’s eye and preserves an explicit Free choice', () => {
    vi.stubGlobal('window', {
      matchMedia: (query: string) => ({
        matches: query === '(max-width: 599px)',
      }),
    })
    expect(loadSettings().cameraMode).toBe('birdsEye')
    expect(loadSettings().cameraMode).toBe('birdsEye')
    saveCameraModePreference('free')
    expect(loadSettings().cameraMode).toBe('free')
  })

  it('keeps existing phone users and saved camera preferences unchanged', () => {
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: true }),
    })
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { isOrthoCam: false } }),
    )
    expect(loadSettings().cameraMode).toBe('free')
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { cameraMode: 'birdsEye' } }),
    )
    expect(loadSettings().cameraMode).toBe('birdsEye')
    saveCameraModePreference('free')
    expect(loadSettings().cameraMode).toBe('free')
  })

  it('migrates legacy lights-off settings once and preserves later opt-outs', () => {
    const saved = {
      v: 1,
      values: {
        isLightsAndShadowsRender: false,
        lightPositions: { 'front-left': [1, 2, 3] },
        lookSettings: {
          ...DEFAULT_LOOK_SETTINGS,
          pointLightIntensity: 240,
          lightColor: '#123456',
        },
      },
    }
    storage.setItem(LS_KEYS.settings, JSON.stringify(saved))

    const firstLoad = loadSettings()

    expect(firstLoad).toMatchObject({
      isLightsAndShadowsRender: true,
      lightPositions: { 'front-left': [1, 2, 3] },
      lookSettings: {
        pointLightIntensity: 240,
        lightColor: '#123456',
      },
    })
    expect(values.get(LS_KEYS.lightingStep1Migration)).toBe('1')
    expect(safeGetJSON(LS_KEYS.settings)).not.toMatchObject({
      values: { isLightsAndShadowsRender: false },
    })

    const optedOut = {
      ...firstLoad,
      isLightsAndShadowsRender: false,
    }
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify(serializeSettings(optedOut)),
    )

    expect(loadSettings().isLightsAndShadowsRender).toBe(false)
  })

  it('migrates old look settings to Midday and preserves independent and legacy values', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          lookSettings: {
            toneMapping: 'agx',
            exposure: 1.7,
            ambientIntensity: 0.7,
            hemisphereIntensity: 1.1,
            pointLightIntensity: 200,
            lightColor: '#123456',
            shine: 1.4,
            backgroundColor: '#234567',
            tableColor: '#345678',
            fov: 72,
          },
        },
      }),
    )

    expect(loadSettings().lookSettings).toEqual({
      ...DEFAULT_LOOK_SETTINGS,
      toneMapping: 'agx',
      exposure: 1.7,
      shine: 1.4,
      backgroundColor: '#234567',
      tableColor: '#345678',
      ambientIntensity: 0.7,
      hemisphereIntensity: 1.1,
      pointLightIntensity: 200,
      lightColor: '#123456',
    })
    expect(loadSettings()).toMatchObject({
      cameraFov: 72,
      isAutomaticCameraFov: false,
    })
  })

  it('round-trips changed values and writes only differences', () => {
    const changed = {
      ...SETTINGS_DEFAULTS,
      graphicsTier: 'high' as const,
      isOrthoCam: false,
      cameraFov: 74,
      isAutomaticCameraFov: false,
      isShowActionLog: false,
      useHighQualityForPicture: true,
      isShowPdfBuriedMarks: true,
      isShowPdfPieceLegend: true,
      isShow2DExportBuriedMarks: true,
      isShow2DExportLevelLogoLiveText: true,
      lightPositions: { key: [1, 2, 3] as [number, number, number] },
      genericSolidCapColor: '#123456',
      genericSolidSideColor: '#234567',
      genericFluidCapColor: '#345678',
      genericFluidSideColor: '#456789',
      rememberedMapAuthor: 'Map Builder',
      lookSettings: {
        ...DEFAULT_LOOK_SETTINGS,
        toneMapping: 'agx' as const,
        exposure: 2.2,
        lightingPreset: 'custom' as const,
        keyDirection: [-0.5, 0.75, 0.25] as const,
        keyColor: '#123abc',
        keyIntensity: 1.7,
        skyColor: '#abcdef',
        groundColor: '#fedcba',
        fillIntensity: 1.1,
        shine: 1.4,
        transparentPictureBackground: true,
      },
      hotkeyOverrides: { cycleNextPieceRotation: ['shift+q'] },
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: {
        isOrthoCam: false,
        cameraFov: 74,
        isAutomaticCameraFov: false,
        useHighQualityForPicture: true,
        graphicsTier: 'high' as const,
        isShowActionLog: false,
        isShowPdfBuriedMarks: true,
        isShowPdfPieceLegend: true,
        isShow2DExportBuriedMarks: true,
        isShow2DExportLevelLogoLiveText: true,
        lightPositions: { key: [1, 2, 3] },
        genericSolidCapColor: '#123456',
        genericSolidSideColor: '#234567',
        genericFluidCapColor: '#345678',
        genericFluidSideColor: '#456789',
        rememberedMapAuthor: 'Map Builder',
        lookSettings: changed.lookSettings,
        hotkeyOverrides: { cycleNextPieceRotation: ['shift+q'] },
      },
    })
    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings()).toEqual(changed)
  })

  it('persists the perspective default with newly saved settings', () => {
    expect(
      serializeSettings({ ...SETTINGS_DEFAULTS, graphicsTier: 'high' }),
    ).toEqual({
      v: 1,
      values: { graphicsTier: 'high', isOrthoCam: false },
    })
  })

  it('ignores a stale start-zone visibility setting without rewriting it', () => {
    const staleSettings = JSON.stringify({
      v: 1,
      values: { isShowStartZones: false },
    })
    storage.setItem(LS_KEYS.settings, staleSettings)

    expect(loadSettings()).toEqual({
      ...SETTINGS_DEFAULTS,
      isOrthoCam: true,
    })
    expect(values.get(LS_KEYS.settings)).toBe(staleSettings)
  })

  it("reads a saved constraint source of 'none' as the map's own sets", () => {
    localStorage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { terrainConstraintSource: 'none' } }),
    )
    expect(loadSettings().terrainConstraintSource).toBe('setsUsed')
  })

  it('ignores the retired transparent-glyph-spaces setting', () => {
    const staleSettings = JSON.stringify({
      v: 1,
      values: { isTransparentGlyphSpaces: true },
    })
    storage.setItem(LS_KEYS.settings, staleSettings)

    expect(loadSettings()).toEqual({
      ...SETTINGS_DEFAULTS,
      isOrthoCam: true,
    })
    expect(loadSettings()).not.toHaveProperty('isTransparentGlyphSpaces')
  })

  it('ignores the retired high-quality render setting', () => {
    const staleSettings = JSON.stringify({
      v: 1,
      values: {
        isHighQualityRender: true,
        useHighQualityForPicture: true,
      },
    })
    storage.setItem(LS_KEYS.settings, staleSettings)

    expect(loadSettings()).toMatchObject({
      graphicsTier: 'low',
      isLightsAndShadowsRender: true,
      useHighQualityForPicture: true,
    })
    expect(values.get(LS_KEYS.settings)).toBe(staleSettings)
  })

  it('ignores the removed marker and glyph rotation setting', () => {
    const staleSettings = JSON.stringify({
      v: 1,
      values: {
        markerGlyphRotation: 45,
        isOrthoCam: false,
      },
    })
    storage.setItem(LS_KEYS.settings, staleSettings)

    expect(loadSettings()).toMatchObject({
      ...SETTINGS_DEFAULTS,
      isOrthoCam: false,
    })
    expect(values.get(LS_KEYS.settings)).toBe(staleSettings)
  })

  it('sanitizes look settings by defaulting invalid values and clamping numbers', () => {
    expect(
      sanitizeLookSettings({
        toneMapping: 'unknown',
        exposure: 10,
        ambientIntensity: -1,
        hemisphereIntensity: 1.25,
        pointLightIntensity: Number.NaN,
        lightColor: 'red',
        shine: 0.1,
        backgroundColor: '#abc',
        tableColor: '#123456',
        transparentPictureBackground: true,
        fov: 100,
        ignored: 'value',
      }),
    ).toEqual({
      ...DEFAULT_LOOK_SETTINGS,
      exposure: 3,
      ambientIntensity: 0,
      hemisphereIntensity: 1.25,
      shine: 0.5,
      tableColor: '#123456',
      transparentPictureBackground: true,
    })
    expect(sanitizeLookSettings({ toneMapping: 'neutral' })).not.toHaveProperty(
      'fov',
    )
  })

  it('marks changed preset-controlled values Custom', () => {
    const customized = sanitizeLookSettings({
      ...DEFAULT_LOOK_SETTINGS,
      keyIntensity: 2.75,
    })

    expect(customized).toMatchObject({
      lightingPreset: 'custom',
      keyIntensity: 2.75,
    })
  })

  it('falls back to Midday for an invalid saved preset', () => {
    expect(
      sanitizeLookSettings({
        ...DEFAULT_LOOK_SETTINGS,
        lightingPreset: 'invalid',
        keyIntensity: 4.5,
        keyColor: '#123456',
      }),
    ).toMatchObject({
      lightingPreset: 'midday',
      ...LIGHTING_PRESETS.midday,
    })
  })

  it('clamps the final roughness after applying the shine multiplier', () => {
    expect(clampLookRoughness(0.1, 0.5)).toBe(0.05)
    expect(clampLookRoughness(0.02, 0.5)).toBe(0.04)
    expect(clampLookRoughness(0.8, 2)).toBe(1)
  })

  it('returns null when all settings equal their defaults', () => {
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()
  })

  it('resets only the Generic colors without changing other settings', () => {
    const changed = {
      ...SETTINGS_DEFAULTS,
      isOrthoCam: false,
      graphicsTier: 'high' as const,
      genericSolidCapColor: '#123456',
      genericSolidSideColor: '#234567',
      genericFluidCapColor: '#345678',
      genericFluidSideColor: '#456789',
    }

    expect(resetGenericTerrainColorSettings(changed)).toMatchObject({
      isOrthoCam: false,
      graphicsTier: 'high',
      genericSolidCapColor: SETTINGS_DEFAULTS.genericSolidCapColor,
      genericSolidSideColor: SETTINGS_DEFAULTS.genericSolidSideColor,
      genericFluidCapColor: SETTINGS_DEFAULTS.genericFluidCapColor,
      genericFluidSideColor: SETTINGS_DEFAULTS.genericFluidSideColor,
    })
  })

  it('defaults the PDF ladder overlay off and persists it as a difference', () => {
    expect(SETTINGS_DEFAULTS.isShowPdfLadderOverlay).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = { ...SETTINGS_DEFAULTS, isShowPdfLadderOverlay: true }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: { isShowPdfLadderOverlay: true, isOrthoCam: false },
    })

    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings().isShowPdfLadderOverlay).toBe(true)
  })

  it('ignores removed settings in saved data', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          isSvgColorBorders: false,
          isHideHeightsOnGlyphs: true,
          isPdfColorBorders: true,
        },
      }),
    )

    expect(loadSettings().isPdfColorBorders).toBe(true)
    expect(loadSettings()).not.toHaveProperty('isSvgColorBorders')
    expect(loadSettings()).not.toHaveProperty('isHideHeightsOnGlyphs')
  })

  it('defaults marker text billboarding off and resets the persisted setting', () => {
    expect(SETTINGS_DEFAULTS.isObjectiveMarkerNumbersFaceCamera).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = {
      ...SETTINGS_DEFAULTS,
      isObjectiveMarkerNumbersFaceCamera: true,
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: { isObjectiveMarkerNumbersFaceCamera: true, isOrthoCam: false },
    })
    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings().isObjectiveMarkerNumbersFaceCamera).toBe(true)

    expect(resetSettings()).toBe(true)
    expect(loadSettings().isObjectiveMarkerNumbersFaceCamera).toBe(false)
  })

  it('defaults overlay following on and persists it as a difference', () => {
    expect(SETTINGS_DEFAULTS.isOverlayPiecesFollowLand).toBe(true)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = {
      ...SETTINGS_DEFAULTS,
      isOverlayPiecesFollowLand: false,
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: { isOverlayPiecesFollowLand: false, isOrthoCam: false },
    })

    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings().isOverlayPiecesFollowLand).toBe(false)
    expect(resetSettings()).toBe(true)
    expect(loadSettings().isOverlayPiecesFollowLand).toBe(true)
  })

  it('defaults Include VC Content off and persists it across reload', () => {
    expect(SETTINGS_DEFAULTS.includeVCContent).toBe(false)
    expect(serializeSettings(SETTINGS_DEFAULTS)).toBeNull()

    const changed = {
      ...SETTINGS_DEFAULTS,
      includeVCContent: true,
    }
    const serialized = serializeSettings(changed)
    expect(serialized).toEqual({
      v: 1,
      values: { includeVCContent: true, isOrthoCam: false },
    })
    storage.setItem(LS_KEYS.settings, JSON.stringify(serialized))
    expect(loadSettings().includeVCContent).toBe(true)

    expect(resetSettings()).toBe(true)
    expect(loadSettings().includeVCContent).toBe(false)
  })

  it('ignores a non-boolean PDF ladder overlay value', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { isShowPdfLadderOverlay: 'yes' } }),
    )
    expect(loadSettings().isShowPdfLadderOverlay).toBe(false)
  })

  it('removes the settings key on reset', () => {
    storage.setItem(LS_KEYS.settings, JSON.stringify({ v: 1, values: {} }))
    expect(resetSettings()).toBe(true)
    expect(values.has(LS_KEYS.settings)).toBe(false)
    expect(loadSettings()).toEqual(SETTINGS_DEFAULTS)
  })

  it('validates each key independently and ignores unknown keys', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          isOrthoCam: false,
          graphicsTier: 'fast',
          isShowPdfBuriedMarks: 'yes',
          isShow2DExportBuriedMarks: 1,
          pdfRenderFormat: 'invalid',
          terrainConstraintSource: 'invalid',
          lastPenMode: 5,
          lastPenSize: Number.POSITIVE_INFINITY,
          lightPositions: { bad: [1, Number.NaN, 3] },
          genericSolidCapColor: 'pink',
          rememberedMapAuthor: 42,
          customConstraintInventory: {
            g1: 1.9,
            g2: -4,
            unknown: 20,
          },
          customConstraintInventoryFileName: 'valid.csv',
          unknownSetting: true,
        },
      }),
    )

    expect(loadSettings()).toMatchObject({
      isOrthoCam: false,
      pdfRenderFormat: SETTINGS_DEFAULTS.pdfRenderFormat,
      terrainConstraintSource: SETTINGS_DEFAULTS.terrainConstraintSource,
      lastPenMode: SETTINGS_DEFAULTS.lastPenMode,
      lastPenSize: SETTINGS_DEFAULTS.lastPenSize,
      lightPositions: {},
      genericSolidCapColor: SETTINGS_DEFAULTS.genericSolidCapColor,
      rememberedMapAuthor: SETTINGS_DEFAULTS.rememberedMapAuthor,
      customConstraintInventory: {
        ...blankPieceInventory,
        g1: 1,
        g2: 0,
      },
      customConstraintInventoryFileName: 'valid.csv',
    })
  })

  it('sanitizes persisted hotkey overrides', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          hotkeyOverrides: {
            cycleNextPieceRotation: ['shift+q'],
            togglePenModeRock: ['not a key'],
            unknownAction: ['x'],
          },
        },
      }),
    )

    expect(loadSettings().hotkeyOverrides).toEqual({
      cycleNextPieceRotation: ['shift+q'],
    })
  })

  it('normalizes a saved custom constraint inventory', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: { customConstraintInventory: { r3: 2.5 } },
      }),
    )
    expect(loadSettings().customConstraintInventory).toEqual({
      ...blankPieceInventory,
      r3: 2,
    })
  })

  it('uses defaults for corrupted JSON and an unsupported version', () => {
    storage.setItem(LS_KEYS.settings, '{')
    expect(loadSettings()).toEqual(SETTINGS_DEFAULTS)

    storage.setItem(LS_KEYS.settings, JSON.stringify({ v: 2, values: {} }))
    expect(loadSettings()).toEqual(SETTINGS_DEFAULTS)
  })

  it('migrates the old default FOV to automatic and custom FOVs to manual', () => {
    expect(
      migrateSettings({
        v: 1,
        values: { lookSettings: { fov: CAMERA_FOV } },
      }),
    ).toEqual({
      v: 1,
      values: {
        isOrthoCam: true,
        lookSettings: {},
        cameraFov: CAMERA_FOV,
        isAutomaticCameraFov: true,
      },
    })
    expect(
      migrateSettings({
        v: 1,
        values: { lookSettings: { fov: 72 } },
      }),
    ).toEqual({
      v: 1,
      values: {
        isOrthoCam: true,
        lookSettings: {},
        cameraFov: 72,
        isAutomaticCameraFov: false,
      },
    })
  })

  it('preserves saved orthographic and perspective camera choices', () => {
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({ v: 1, values: { graphicsTier: 'high' } }),
    )
    expect(loadSettings()).toMatchObject({
      isOrthoCam: true,
      graphicsTier: 'high',
    })

    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: { graphicsTier: 'high', isOrthoCam: false },
      }),
    )
    expect(loadSettings()).toMatchObject({
      isOrthoCam: false,
      graphicsTier: 'high',
    })
  })

  it('resets only camera settings', async () => {
    vi.resetModules()
    const { default: store } = await import('../store/store')
    store.setState({
      isOrthoCam: false,
      cameraFov: 34,
      isAutomaticCameraFov: false,
      graphicsTier: 'high',
      isShowActionLog: false,
      lookSettings: {
        ...store.getState().lookSettings,
        exposure: 2,
      },
    })

    store.getState().resetCameraSettings()

    expect(store.getState()).toMatchObject({
      isOrthoCam: false,
      cameraFov: CAMERA_FOV,
      isAutomaticCameraFov: true,
      graphicsTier: 'high',
      isShowActionLog: false,
      lookSettings: { exposure: 2 },
    })
  })

  it.each([false, true])(
    'migrates constraint values from an old map (wrapped=%s)',
    (wrapped) => {
      const legacy = {
        terrainConstraintSource: 'inventoryFile',
        customConstraintInventory: { g1: 2.4, unknown: 4 },
        customConstraintInventoryFileName: 'inventory.csv',
      }
      const savedMap = {
        boardPieces: [],
        hexMap: {},
        ...legacy,
      }
      storage.setItem(
        LS_KEYS.lastMap,
        JSON.stringify(wrapped ? { state: savedMap } : savedMap),
      )

      expect(loadSettings()).toMatchObject({
        ...legacy,
        customConstraintInventory: {
          ...blankPieceInventory,
          g1: 2,
        },
      })
      expect(safeGetJSON(LS_KEYS.settings)).toMatchObject({
        v: 1,
        values: {
          terrainConstraintSource: 'inventoryFile',
          customConstraintInventory: { g1: 2 },
          customConstraintInventoryFileName: 'inventory.csv',
        },
      })
    },
  )

  it('debounces settings changes, ignores unrelated state, and flushes now', () => {
    vi.useFakeTimers()
    const writes: (string | null)[] = []
    const writer = createSettingsWriter(
      {
        setItem: (_key, value) => {
          writes.push(value)
          return true
        },
        removeItem: () => {
          writes.push(null)
          return true
        },
      },
      300,
    )
    const initial = { ...SETTINGS_DEFAULTS }
    const unrelated = {
      ...initial,
      hoveredPieceID: 'hovered',
      currentDialog: 'dialog',
      selectedPieceIDs: ['piece'],
    }
    if (settingsChanged(initial, unrelated)) {
      writer.schedule(pickSettings(unrelated))
    }
    vi.advanceTimersByTime(500)
    expect(writes).toEqual([])

    const firstChange = { ...initial, isOrthoCam: true }
    if (settingsChanged(initial, firstChange)) {
      writer.schedule(firstChange)
    }
    vi.advanceTimersByTime(299)
    expect(writes).toEqual([])
    vi.advanceTimersByTime(1)
    expect(writes).toHaveLength(1)

    const nextChange = { ...firstChange, isPdfColorBorders: true }
    const finalChange = { ...nextChange, isPdfColorBorders: false }
    writer.schedule(nextChange)
    vi.advanceTimersByTime(100)
    writer.schedule(finalChange)
    vi.advanceTimersByTime(299)
    expect(writes).toHaveLength(1)
    writer.flush()
    expect(writes).toHaveLength(2)
    expect(JSON.parse(writes[1] ?? '')).toEqual({
      v: 1,
      values: { isOrthoCam: true },
    })
  })

  it('switches camera mode without changing the Free projection or lighting', async () => {
    const [
      { default: createMapSlice },
      { default: createUISlice },
      { default: createActionLogSlice },
    ] = await Promise.all([
      import('../store/map-slice'),
      import('../store/ui-slice'),
      import('../store/action-log-slice'),
    ])
    const store = createStore<AppState>()((...args) => ({
      ...createMapSlice(...args),
      ...createUISlice(...args),
      ...createActionLogSlice(...args),
    }))
    store.setState({
      viewingLevel: 4,
      selectedPieceIDs: ['selected-piece'],
      isPdfOpen: true,
    })
    store.getState().toggleIsOrthoCam(false)
    store.getState().toggleIsLightsAndShadowsRender(false)
    store.getState().setCameraMode('birdsEye')
    expect(store.getState()).toMatchObject({
      cameraMode: 'birdsEye',
      isOrthoCam: false,
      isLightsAndShadowsRender: false,
      viewingLevel: 4,
      selectedPieceIDs: ['selected-piece'],
      isPdfOpen: false,
    })
    store.getState().setCameraMode('free')
    expect(store.getState()).toMatchObject({
      cameraMode: 'free',
      isOrthoCam: false,
      isLightsAndShadowsRender: false,
    })
    // An empty map has level 0 in 3D; 2D can't place anything there
    store.setState({ viewingLevel: 0 })
    store.getState().setCameraMode('birdsEye')
    expect(store.getState().viewingLevel).toBe(1)
  })

  it('classifies every store data key exactly once', async () => {
    const transientKeys = [
      'selectedPieceIDs',
      'selectedObjectiveMarkerUID',
      'hoveredObjectiveMarkerUID',
      'objectiveMarkerDraft',
      'objectiveMarkerDragPreview',
      'rotationPivot',
      'hoveredPieceID',
      'hoveredHex',
      'hoveredWorldPoint',
      'laurAddonAim',
      'piecePreviews',
      'isDraggingPiece',
      'dragPreview',
      'pendingUndoSelectionRestoreStack',
      'pendingRedoSelectionRestoreStack',
      'pendingUndoSelectionRestore',
      'currentDialog',
      'cropDialogReturnToEditMap',
      'isOpeningTerrainConstraints',
      'isTakingPicture',
      'actionLog',
      'actionLogUndoStack',
      'actionLogRedoStack',
      'pictureCaptureOptions',
      'isCameraDisabled',
      'isShowStartZones',
      'isShowGlyphs',
      'isBirdsEyeOnionSkin',
      'isTouchFirst',
      'isMovePiecesEnabled',
      'isPhoneMultiSelect',
      'touchBox',
      'isShowObjectiveMarkers',
      'isPdfOpen',
      'viewingLevel',
      'penMode',
      'resumePaintAfterPick',
      'pieceSize',
      'penModeRotation',
      'flatPieceSizes',
      'userPieceInventory',
      'isFrameloopDemand',
      'isAutosaveHeld',
      'mapLoadRevision',
      'unsupportedPieceUIDs',
      'effectiveGraphicsTier',
      'textureLoadStatus',
      'textureLoadProgress',
      'isLookSettingsDialogOpen',
      'currentCameraFov',
      'isPickingSymmetryCenter',
      'symmetryGuidePreviewCenter',
      'symmetryGuideCenterBeforePick',
    ]
    const mapStateKeys = [
      'boardHexes',
      'hexMap',
      'boardPieces',
      'savedSelections',
      'conflictedPieceUIDs',
      'mapPortraitBase64',
      'mapNotes',
    ]

    vi.resetModules()
    const [
      { default: createMapSlice },
      { default: createUISlice },
      { default: createActionLogSlice },
    ] = await Promise.all([
      import('../store/map-slice'),
      import('../store/ui-slice'),
      import('../store/action-log-slice'),
    ])
    const store = createStore<AppState>()((...args) => ({
      ...createMapSlice(...args),
      ...createUISlice(...args),
      ...createActionLogSlice(...args),
    }))
    const dataKeys = Object.entries(store.getState())
      .filter(([, value]) => typeof value !== 'function')
      .map(([key]) => key)
    for (const key of dataKeys) {
      const classifications = [
        SETTINGS_KEYS.includes(key as keyof SettingsValues),
        transientKeys.includes(key),
        mapStateKeys.includes(key),
      ].filter(Boolean)
      expect(classifications, `${key} classification`).toHaveLength(1)
    }
  })

  it('flushes a pending settings write on pagehide', async () => {
    vi.useFakeTimers()
    const handlers = new Map<string, (event?: Event) => void>()
    const eventTarget = {
      addEventListener: (type: string, listener: (event?: Event) => void) => {
        handlers.set(type, listener)
      },
    }
    vi.stubGlobal('window', eventTarget)
    vi.stubGlobal('document', {
      ...eventTarget,
      visibilityState: 'visible',
    })

    vi.resetModules()
    const { default: store } = await import('../store/store')
    store.getState().toggleIsOrthoCam(true)
    vi.advanceTimersByTime(299)
    expect(values.has(LS_KEYS.settings)).toBe(false)

    handlers.get('pagehide')?.()
    expect(safeGetJSON(LS_KEYS.settings)).toEqual({
      v: 1,
      values: { isOrthoCam: true },
    })
  })

  it.each(['setsUsed', 'personalInventory', 'inventoryFile'] as const)(
    'reconciles an unavailable remembered pen for %s constraints',
    async (terrainConstraintSource) => {
      vi.resetModules()
      const setID = Object.keys(terrainSetsByShortID).find(
        (id) => getAvailableLandPrefixesForSets([id]).size > 0,
      )
      if (!setID) throw new Error('Expected a terrain set with land pieces')
      const customConstraintInventory = { g1: 1 }
      storage.setItem(
        LS_KEYS.settings,
        JSON.stringify({
          v: 1,
          values: {
            terrainConstraintSource,
            customConstraintInventory,
            lastPenMode: 'unavailable',
            lastPenSize: 5,
          },
        }),
      )

      const { default: store } = await import('../store/store')
      const setsUsed = terrainConstraintSource === 'setsUsed' ? [setID] : []
      const hexMap = {
        id: 'constraints',
        name: 'Constraints',
        author: '',
        shape: 'rectangle',
        width: 3,
        length: 3,
        setsUsed,
      }
      if (terrainConstraintSource === 'personalInventory') {
        store.getState().updateUserPieceInventory({ g1: 1 })
        store.getState().syncTerrainConstraintPenMode()
      } else {
        store.getState().loadMap({
          hexMap,
          boardPieces: [],
          boardHexes: {},
        })
      }
      const available =
        terrainConstraintSource === 'setsUsed'
          ? getAvailableLandPrefixesForSets(setsUsed)
          : getAvailableLandPrefixesForInventory({ g1: 1 })
      expect(available.has(store.getState().lastPenMode)).toBe(true)
      expect(store.getState().lastPenMode).not.toBe('unavailable')
    },
  )

  it('preserves an allowed remembered pen mode and size when loading a map', async () => {
    vi.resetModules()
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          terrainConstraintSource: 'inventoryFile',
          customConstraintInventory: { g1: 1 },
          lastPenMode: 'g',
          lastPenSize: 3,
        },
      }),
    )
    const { default: store } = await import('../store/store')
    store.getState().loadMap({
      hexMap: {
        id: 'constraints',
        name: 'Constraints',
        author: '',
        shape: 'rectangle',
        width: 3,
        length: 3,
      },
      boardPieces: [],
      boardHexes: {},
    })
    expect(store.getState().lastPenMode).toBe('g')
    expect(store.getState().lastPenSize).toBe(3)
  })

  it('remembers the active painting mode and size across a reload', async () => {
    vi.useFakeTimers()
    vi.resetModules()
    const { default: store } = await import('../store/store')
    store.getState().togglePenMode('r')
    store.getState().togglePieceSize(3)
    store.getState().togglePenMode('select')
    vi.advanceTimersByTime(300)

    expect(safeGetJSON(LS_KEYS.settings)).toMatchObject({
      v: 1,
      values: { lastPenMode: 'r', lastPenSize: 3 },
    })

    vi.resetModules()
    const { default: reloadedStore } = await import('../store/store')
    expect(reloadedStore.getState().penMode).toBe('select')
    expect(reloadedStore.getState().lastPenMode).toBe('r')
    expect(reloadedStore.getState().lastPenSize).toBe(3)
  })

  it('resets every settings value and removes the stored settings blob', async () => {
    vi.useFakeTimers()
    vi.resetModules()
    storage.setItem(
      LS_KEYS.settings,
      JSON.stringify({
        v: 1,
        values: {
          isOrthoCam: false,
          lightPositions: { 'front-left': [1, 2, 3] },
        },
      }),
    )
    const { default: store } = await import('../store/store')
    store.getState().updateLightPosition('back-left', [3, 4, 5])
    const historyLength = store.temporal.getState().pastStates.length
    expect(store.temporal.getState().pastStates).toHaveLength(historyLength)
    store.getState().toggleIsShowObjectiveMarkers(false)
    store.getState().toggleIsShowPdfLadderOverlay(true)
    expect(store.getState().isShowPdfLadderOverlay).toBe(true)
    store.getState().resetSettings()
    expect(store.getState().isShowPdfLadderOverlay).toBe(false)
    expect(store.getState().isOrthoCam).toBe(false)
    expect(pickSettings(store.getState())).toEqual(SETTINGS_DEFAULTS)
    expect(store.getState().isShowObjectiveMarkers).toBe(false)
    expect(values.has(LS_KEYS.settings)).toBe(false)
    vi.advanceTimersByTime(300)
    expect(values.has(LS_KEYS.settings)).toBe(false)
  })
})

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ControlsWidthContextProvider } from './useControlWidth'
import LookSettingsDialog from '../layout/LookSettingsDialog'
import { Button, IconButton } from '@/components/ui/button'
import { Checkbox, ControlLabel, Switch } from '@/components/ui/checkbox'
import { Collapse, Spinner } from '@/components/ui/misc'
import { SelectField } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { TouchHelp } from '@/components/ui/touch-help'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useSnackbar } from 'notistack'
import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { FcSettings } from 'react-icons/fc'
import { MdClose } from 'react-icons/md'
import HotkeysDialog from '../layout/HotkeysDialog'
import { isLookSettingsAvailable } from '../layout/lookSettingsVisibility'
import type { GraphicsTier } from '../local-storage/settings'
import useBoundStore, { setSymmetryGuideWithoutUndo } from '../store/store'
import { PHONE_DOCK_QUERY } from './buildDock/layout'
import {
  type DockLayout,
  resetDockLayouts,
  useDockLayout,
} from './buildDock/useDockLayout'
import { useIsTerrainLimited } from './buildDock/useDockStock'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import {
  PDF_FORMAT_DESCRIPTIONS,
  PDF_FORMAT_LABELS,
  PDF_RENDER_FORMATS,
} from '../utils/constants'
import { ControlTabsListItemButton } from './ControlTabsListItemButton'
import { VCContentSetting } from '../layout/VCContentSetting'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import {
  getLandHexesBySurface,
  getMissingSymmetryHexCount,
  getSymmetryGuideSettingsForMap,
  nearestAllowedSymmetryCenter,
  type SymmetryLayout,
} from '../data/symmetryGuide'
import { CAMERA_FOV_RANGE } from '../data/cameraLens'
import { mapTableHexes } from '../data/fitMapToPieces'

const GENERIC_PIECE_COLORS_TOOLTIP =
  'The cap colors are also used in 2D, PDF and SVG. The side colors show only in 3D.'
const COVERED_MARKS_HELP =
  '* = the top of this tile will be covered. † = its sides will be covered. Both = fully hidden, so any piece of the same size and kind (solid for solid, fluid for fluid) works.'
const HIDDEN_WHILE_BUILDING_HELP =
  'Only for 2D and 3D. PDF and SVG always have them. Turns back on every time you open the app.'
const LEVEL_LOGOS_HELP = 'The picture with the level number above each level.'
const TILE_LETTERS_HELP =
  'Letters on the tiles of each level, to tell the terrain without color.'
const PIECE_KEY_HELP =
  'A list of the pieces used, drawn like in the official map books. This switch is for PDF and SVG.'
const SETTINGS_HELP_TEXT = {
  legacy: 'Draws start zones as circles in the classic colors.',
  scrollWheelRotation:
    'While placing a piece or with pieces selected, the wheel rotates them. Hold Ctrl (Cmd on Mac) to zoom.',
  followLand:
    'When land changes, the glyphs, objective markers and start zones on it move up or down with it.',
  graphicsTier:
    'Low is the fastest and has no textures. Medium adds textures. High adds surface detail, and turns on lights and shadows.',
  look: 'Lighting, shine and colors of the 3D view.',
  outlines: 'Dark lines around land pieces.',
  hexHeights: 'The height of each hex where a unit can stand.',
  objectiveText: 'Turns the numbers on objective markers to face you.',
  higherLevels: 'Levels above the one you are viewing show faintly.',
  colorBorders: 'The border of a land tile shows its number of hexes.',
  pdfInventory: 'A page that lists all the pieces.',
  pdfOverlay: 'A last level that shows only start zones and glyphs.',
  pdfPlacedOverlay:
    'Draws start zones and glyphs on the levels where they stand.',
  pdfLadderOverlay: 'Shows how many ladders are in each stack.',
  pdfGridLines: 'Draws hex lines on the pieces below the current level.',
  pdfLevelLogo: `${LEVEL_LOGOS_HELP} When off, the level is plain text.`,
  svgOverlay:
    'A last level with start zones, glyphs and objective markers. They are then left out of the other levels.',
  svgLiveText:
    'For designers who have the Proxima Nova font. In Illustrator, select all, then Type > Create Outlines and Object > Expand Appearance, so the logo scales cleanly.',
} as const
const tabs = ['General', '2D / 3D', 'PDF', 'SVG'] as const

/** One on/off setting. The help is a tooltip, and a "?" button on touch. */
function SettingSwitch({
  label,
  help,
  checked,
  onChange,
}: {
  label: string
  help?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    // Its own line, however short
    <div>
      <TouchHelp label={label} text={help}>
        <ControlLabel
          label={label}
          title={help}
          control={
            <Switch
              size="sm"
              checked={checked}
              onChange={(event) => onChange(event.target.checked)}
            />
          }
        />
      </TouchHelp>
    </div>
  )
}

function SettingGroup({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <fieldset className="space-y-3 rounded-lg border border-border px-3 pb-3">
      <legend className="px-1 font-semibold text-sm">{title}</legend>
      {children}
    </fieldset>
  )
}

/** A phone's dock has no room for the switch that the desktop dock has. */
function PhoneDockLayoutSetting() {
  const limited = useIsTerrainLimited()
  const { layout, setLayout } = useDockLayout(limited)
  return (
    <SelectField
      label={limited ? 'Dock, on maps limited to terrain sets' : 'Dock'}
      value={layout}
      onValueChange={(next: DockLayout) => setLayout(next)}
      options={[
        { value: 'categories', label: 'Categories' },
        { value: 'all', label: 'All pieces' },
        { value: 'condensed', label: 'All pieces, condensed' },
      ]}
    />
  )
}

export default function SettingsPanel({ onClose }: { onClose: () => void }) {
  const panelRef = React.useRef(null)
  const closeRef = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
  }, [])
  const [tab, setTab] = React.useState<string>('General')
  const theme = useBoundStore((s) => s.theme)
  const setTheme = useBoundStore((s) => s.setTheme)
  const legacy = useBoundStore((s) => s.useLegacyStartZones)
  const setLegacy = useBoundStore((s) => s.toggleUseLegacyStartZones)
  const scrollWheelRotatesPieces = useBoundStore(
    (s) => s.isScrollWheelRotatesPieces,
  )
  const setScrollWheelRotatesPieces = useBoundStore(
    (s) => s.toggleIsScrollWheelRotatesPieces,
  )
  const vibrationEnabled = useBoundStore((s) => s.isVibrationEnabled)
  const setVibrationEnabled = useBoundStore((s) => s.toggleIsVibrationEnabled)
  const leftHandedLayout = useBoundStore((s) => s.isLeftHandedLayout)
  const setLeftHandedLayout = useBoundStore((s) => s.toggleIsLeftHandedLayout)
  const isOverlayPiecesFollowLand = useBoundStore(
    (s) => s.isOverlayPiecesFollowLand,
  )
  const toggleIsOverlayPiecesFollowLand = useBoundStore(
    (s) => s.toggleIsOverlayPiecesFollowLand,
  )
  const isShowActionLog = useBoundStore((s) => s.isShowActionLog)
  const toggleIsShowActionLog = useBoundStore((s) => s.toggleIsShowActionLog)
  const savedSymmetryGuide = useBoundStore((s) => s.symmetryGuide)
  const startSymmetryCenterPick = useBoundStore(
    (s) => s.startSymmetryCenterPick,
  )
  const finishSymmetryCenterPick = useBoundStore(
    (s) => s.finishSymmetryCenterPick,
  )
  const hexMap = useBoundStore((s) => s.hexMap)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const is3D = cameraMode !== 'birdsEye'
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const symmetryGuide = React.useMemo(
    () => getSymmetryGuideSettingsForMap(savedSymmetryGuide, hexMap),
    [savedSymmetryGuide, hexMap],
  )
  const symmetryBoardBounds = React.useMemo(() => {
    if (hexMap.shape === 'infinite') return undefined
    return new Set(
      [...mapTableHexes(hexMap)].map((id) => {
        const [, q, r] = id.split('~')
        return `${Number(q)}~${Number(r)}`
      }),
    )
  }, [hexMap])
  const symmetryLandSurfaces = React.useMemo(
    () =>
      symmetryGuide.isOn
        ? getLandHexesBySurface(boardHexes, viewingLevel, is3D)
        : [],
    [boardHexes, is3D, symmetryGuide.isOn, viewingLevel],
  )
  const missingSymmetryHexCount = React.useMemo(() => {
    if (!symmetryGuide.isOn) return 0
    return getMissingSymmetryHexCount(
      symmetryLandSurfaces,
      symmetryGuide.layout,
      symmetryGuide.center,
      symmetryBoardBounds,
    )
  }, [symmetryBoardBounds, symmetryGuide, symmetryLandSurfaces])
  const isPhone = useMediaQuery(PHONE_DOCK_QUERY)
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const resetSettings = useBoundStore((s) => s.resetSettings)
  const [hotkeys, setHotkeys] = React.useState(false)
  const showHotkeyHints = useHotkeyHintVisibility()
  return (
    <section
      ref={panelRef}
      id="editor-settings"
      aria-label="Settings"
      className="settings-panel"
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node)
        ) {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <div className="flex items-center justify-between px-4 pt-2">
        <h2 className="text-lg font-semibold">Settings</h2>
        <IconButton
          ref={closeRef}
          aria-label="Close settings"
          onClick={onClose}
        >
          <MdClose />
        </IconButton>
      </div>
      <ControlsWidthContextProvider containerRef={panelRef}>
        <Tabs
          value={tab}
          onValueChange={setTab}
          className="min-h-0 flex-1 gap-0"
        >
          <TabsList aria-label="Settings tabs" className="shrink-0 px-2">
            {tabs.map((label) => (
              <TabsTrigger
                key={label}
                value={label}
                className="flex-1 px-1 text-xs"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <div
            className="min-h-0 overflow-y-auto overscroll-contain p-4"
            key={tab}
          >
            <TabsContent value="General" className="space-y-4">
              <fieldset className="space-y-3 rounded-lg border border-border px-3 pb-3">
                <legend className="px-1 font-semibold text-sm">Symmetry</legend>
                <ControlLabel
                  label="Show the guide"
                  control={
                    <Switch
                      size="sm"
                      checked={symmetryGuide.isOn}
                      onChange={(event) =>
                        setSymmetryGuideWithoutUndo({
                          ...symmetryGuide,
                          isOn: event.target.checked,
                        })
                      }
                    />
                  }
                />
                {symmetryGuide.isOn && (
                  <>
                    <SelectField
                      label="Layout"
                      value={symmetryGuide.layout}
                      onValueChange={(layout: SymmetryLayout) =>
                        setSymmetryGuideWithoutUndo({
                          ...symmetryGuide,
                          layout,
                          center: nearestAllowedSymmetryCenter(
                            symmetryGuide.center,
                            layout,
                          ),
                        })
                      }
                      options={[
                        { value: 'halfTurn', label: 'Half turn' },
                        {
                          value: 'leftRight',
                          label: 'Mirror, left and right',
                        },
                        {
                          value: 'topBottom',
                          label: 'Mirror, top and bottom',
                        },
                        { value: 'bothMirrors', label: 'Both mirrors' },
                        { value: 'thirdTurns', label: 'Third turns' },
                        { value: 'sixthTurns', label: 'Sixth turns' },
                      ]}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-muted-foreground">
                        {symmetryLandSurfaces.length === 0
                          ? 'No land on the visible levels yet'
                          : missingSymmetryHexCount > 0
                            ? `${missingSymmetryHexCount} ${missingSymmetryHexCount === 1 ? 'hex' : 'hexes'} left to match`
                            : symmetryGuide.layout === 'thirdTurns' ||
                                symmetryGuide.layout === 'sixthTurns' ||
                                symmetryGuide.layout === 'bothMirrors'
                              ? 'All sides match'
                              : 'Both sides match'}
                      </span>
                      <Button
                        variant="outline"
                        onClick={() => {
                          onClose()
                          startSymmetryCenterPick()
                          enqueueSnackbar(
                            isTouchFirst
                              ? 'Drag the center mark'
                              : 'Click to set the center',
                            {
                              key: 'symmetry-guide-center',
                              persist: true,
                              action: (
                                <Button
                                  size="sm"
                                  variant="plain-outline"
                                  onClick={() => {
                                    finishSymmetryCenterPick()
                                    closeSnackbar('symmetry-guide-center')
                                  }}
                                >
                                  Done
                                </Button>
                              ),
                            },
                          )
                        }}
                      >
                        Move center
                      </Button>
                    </div>
                  </>
                )}
              </fieldset>
              <SelectField
                label="Theme"
                value={theme}
                onValueChange={setTheme}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                ]}
              />
              <SettingSwitch
                label="Scroll wheel rotates pieces"
                help={SETTINGS_HELP_TEXT.scrollWheelRotation}
                checked={scrollWheelRotatesPieces}
                onChange={setScrollWheelRotatesPieces}
              />
              {typeof navigator !== 'undefined' &&
                typeof navigator.vibrate === 'function' && (
                  <SettingSwitch
                    label="Vibration"
                    checked={vibrationEnabled}
                    onChange={setVibrationEnabled}
                  />
                )}
              {isPhone && <PhoneDockLayoutSetting />}
              {isPhone && (
                <SettingSwitch
                  label="Left-handed layout"
                  checked={leftHandedLayout}
                  onChange={setLeftHandedLayout}
                />
              )}
              <SettingSwitch
                label="Glyphs, markers and start zones follow land"
                help={SETTINGS_HELP_TEXT.followLand}
                checked={isOverlayPiecesFollowLand}
                onChange={toggleIsOverlayPiecesFollowLand}
              />
              <SettingSwitch
                label="Classic start zones"
                help={SETTINGS_HELP_TEXT.legacy}
                checked={legacy}
                onChange={setLegacy}
              />
              <SettingSwitch
                label="Action log"
                checked={isShowActionLog}
                onChange={toggleIsShowActionLog}
              />
              <VCContentSetting />
              <GenericTerrainColorsForm />
              <div className="flex flex-wrap gap-2">
                {showHotkeyHints && (
                  <Button variant="outline" onClick={() => setHotkeys(true)}>
                    Hotkeys
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    resetSettings()
                    resetDockLayouts()
                    enqueueSnackbar('Settings reset to defaults', {
                      variant: 'success',
                    })
                  }}
                >
                  Reset all settings
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="2D / 3D" className="space-y-4">
              <MapViewSettings />
            </TabsContent>
            <TabsContent value="PDF">
              <PdfSettings />
            </TabsContent>
            <TabsContent value="SVG">
              <SvgSettings />
            </TabsContent>
          </div>
        </Tabs>
        <HotkeysDialog open={hotkeys} onClose={() => setHotkeys(false)} />
      </ControlsWidthContextProvider>
    </section>
  )
}

const GenericTerrainColorsForm = () => {
  const solidCap = useBoundStore((s) => s.genericSolidCapColor)
  const solidSide = useBoundStore((s) => s.genericSolidSideColor)
  const fluidCap = useBoundStore((s) => s.genericFluidCapColor)
  const fluidSide = useBoundStore((s) => s.genericFluidSideColor)
  const setSolidCap = useBoundStore((s) => s.setGenericSolidCapColor)
  const setSolidSide = useBoundStore((s) => s.setGenericSolidSideColor)
  const setFluidCap = useBoundStore((s) => s.setGenericFluidCapColor)
  const setFluidSide = useBoundStore((s) => s.setGenericFluidSideColor)
  const resetColors = useBoundStore((s) => s.resetGenericTerrainColors)

  const colors = [
    ['Solid cap', solidCap, setSolidCap],
    ['Solid side', solidSide, setSolidSide],
    ['Fluid cap', fluidCap, setFluidCap],
    ['Fluid side', fluidSide, setFluidSide],
  ] as const

  return (
    <TouchHelp label="Generic piece colors" text={GENERIC_PIECE_COLORS_TOOLTIP}>
      <fieldset className="grid grid-cols-2 gap-1 rounded-lg border border-border px-3 pb-3">
        <SimpleTooltip title={GENERIC_PIECE_COLORS_TOOLTIP} describeChild>
          <legend className="px-1 font-semibold text-sm">
            Generic piece colors
          </legend>
        </SimpleTooltip>
        {colors.map(([label, color, setColor]) => (
          <label
            key={label}
            style={{
              alignItems: 'center',
              display: 'flex',
              fontSize: '0.8rem',
              gap: 6,
            }}
          >
            <input
              aria-label={`Generic ${label.toLowerCase()} color`}
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
            {label}
          </label>
        ))}
        <Button
          onClick={resetColors}
          size="sm"
          className="col-span-full justify-self-start"
        >
          Reset generic colors
        </Button>
      </fieldset>
    </TouchHelp>
  )
}

const CameraSettingsForm = () => {
  const isOrthoCam = useBoundStore((state) => state.isOrthoCam)
  const toggleIsOrthoCam = useBoundStore((state) => state.toggleIsOrthoCam)
  const cameraFov = useBoundStore((state) => state.cameraFov)
  const currentCameraFov = useBoundStore((state) => state.currentCameraFov)
  const isAutomaticCameraFov = useBoundStore(
    (state) => state.isAutomaticCameraFov,
  )
  const setCameraFov = useBoundStore((state) => state.setCameraFov)
  const setAutomaticCameraFov = useBoundStore(
    (state) => state.setAutomaticCameraFov,
  )
  const resetCameraSettings = useBoundStore(
    (state) => state.resetCameraSettings,
  )
  const fov = isAutomaticCameraFov ? currentCameraFov : cameraFov

  return (
    <fieldset className="space-y-3 rounded-lg border border-border px-3 pb-3">
      <legend className="px-1 font-semibold text-sm">3D camera</legend>
      <SettingSwitch
        label="Perspective"
        checked={!isOrthoCam}
        onChange={(checked) => toggleIsOrthoCam(!checked)}
      />
      {!isOrthoCam && (
        <>
          <SettingSwitch
            label="Automatic lens"
            checked={isAutomaticCameraFov}
            onChange={setAutomaticCameraFov}
          />
          <div>
            <p className="m-0 text-sm">Lens: {Math.round(fov)}°</p>
            <Slider
              aria-label="Lens"
              value={fov}
              min={CAMERA_FOV_RANGE.min}
              max={CAMERA_FOV_RANGE.max}
              step={CAMERA_FOV_RANGE.step}
              onValueChange={setCameraFov}
            />
          </div>
        </>
      )}
      <Button size="sm" variant="outline" onClick={resetCameraSettings}>
        Reset camera settings
      </Button>
    </fieldset>
  )
}

const MapViewSettings = () => {
  const s = useBoundStore(
    useShallow((state) => ({
      isShowGridLines: state.isShowGridLines,
      toggleIsShowGridLines: state.toggleIsShowGridLines,
      isShowStartZones: state.isShowStartZones,
      toggleIsShowStartZones: state.toggleIsShowStartZones,
      isShowGlyphs: state.isShowGlyphs,
      toggleIsShowGlyphs: state.toggleIsShowGlyphs,
      isShowObjectiveMarkers: state.isShowObjectiveMarkers,
      toggleIsShowObjectiveMarkers: state.toggleIsShowObjectiveMarkers,
      birdsEyeLook: state.birdsEyeLook,
      setBirdsEyeLook: state.setBirdsEyeLook,
      isShowBirdsEyeColorBorders: state.isShowBirdsEyeColorBorders,
      toggleIsShowBirdsEyeColorBorders: state.toggleIsShowBirdsEyeColorBorders,
      isBirdsEyeOnionSkin: state.isBirdsEyeOnionSkin,
      setBirdsEyeOnionSkin: state.setBirdsEyeOnionSkin,
      isTopOutlinedInterlockHexes: state.isTopOutlinedInterlockHexes,
      toggleIsTopOutlinedInterlockHexes:
        state.toggleIsTopOutlinedInterlockHexes,
      isLightsAndShadowsRender: state.isLightsAndShadowsRender,
      toggleIsLightsAndShadowsRender: state.toggleIsLightsAndShadowsRender,
      isDisplayCapHeights: state.isDisplayCapHeights,
      toggleIsDisplayCapHeights: state.toggleIsDisplayCapHeights,
      isObjectiveMarkerNumbersFaceCamera:
        state.isObjectiveMarkerNumbersFaceCamera,
      toggleIsObjectiveMarkerNumbersFaceCamera:
        state.toggleIsObjectiveMarkerNumbersFaceCamera,
    })),
  )
  return (
    <>
      <SettingGroup title="Show on the map">
        <SettingSwitch
          label="Grid lines"
          checked={s.isShowGridLines}
          onChange={s.toggleIsShowGridLines}
        />
        <SettingSwitch
          label="Start zones"
          help={HIDDEN_WHILE_BUILDING_HELP}
          checked={s.isShowStartZones}
          onChange={s.toggleIsShowStartZones}
        />
        <SettingSwitch
          label="Glyphs"
          help={HIDDEN_WHILE_BUILDING_HELP}
          checked={s.isShowGlyphs}
          onChange={s.toggleIsShowGlyphs}
        />
        <SettingSwitch
          label="Objective markers"
          help={HIDDEN_WHILE_BUILDING_HELP}
          checked={s.isShowObjectiveMarkers}
          onChange={s.toggleIsShowObjectiveMarkers}
        />
      </SettingGroup>
      <SettingGroup title="2D">
        <SelectField
          label="Pieces"
          value={s.birdsEyeLook}
          onValueChange={s.setBirdsEyeLook}
          options={[
            { value: 'flatTiles', label: 'Flat tiles' },
            { value: 'models', label: '3D models from above' },
          ]}
        />
        {s.birdsEyeLook === 'flatTiles' && (
          <SettingSwitch
            label="Color borders by piece size"
            help={SETTINGS_HELP_TEXT.colorBorders}
            checked={s.isShowBirdsEyeColorBorders}
            onChange={s.toggleIsShowBirdsEyeColorBorders}
          />
        )}
        <SettingSwitch
          label="Higher levels"
          help={SETTINGS_HELP_TEXT.higherLevels}
          checked={s.isBirdsEyeOnionSkin}
          onChange={s.setBirdsEyeOnionSkin}
        />
      </SettingGroup>
      <SettingGroup title="3D">
        <GraphicsSettings />
        <SettingSwitch
          label="Lights and shadows"
          checked={s.isLightsAndShadowsRender}
          onChange={s.toggleIsLightsAndShadowsRender}
        />
        <SettingSwitch
          label="Piece outlines"
          help={SETTINGS_HELP_TEXT.outlines}
          checked={s.isTopOutlinedInterlockHexes}
          onChange={s.toggleIsTopOutlinedInterlockHexes}
        />
        <SettingSwitch
          label="Hex heights"
          help={SETTINGS_HELP_TEXT.hexHeights}
          checked={s.isDisplayCapHeights}
          onChange={s.toggleIsDisplayCapHeights}
        />
        <SettingSwitch
          label="Marker numbers face the camera"
          help={SETTINGS_HELP_TEXT.objectiveText}
          checked={s.isObjectiveMarkerNumbersFaceCamera}
          onChange={s.toggleIsObjectiveMarkerNumbersFaceCamera}
        />
      </SettingGroup>
      <CameraSettingsForm />
    </>
  )
}

const GraphicsSettings = () => {
  const graphicsTier = useBoundStore((s) => s.graphicsTier)
  const effectiveGraphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  const setGraphicsTier = useBoundStore((s) => s.setGraphicsTier)
  const setIsLookSettingsDialogOpen = useBoundStore(
    (s) => s.setIsLookSettingsDialogOpen,
  )
  const textureLoadStatus = useBoundStore((s) => s.textureLoadStatus)
  const textureLoadProgress = useBoundStore((s) => s.textureLoadProgress)
  return (
    <div className="flex flex-col gap-2">
      <TouchHelp label="Graphics" text={SETTINGS_HELP_TEXT.graphicsTier}>
        <div title={SETTINGS_HELP_TEXT.graphicsTier}>
          <SelectField
            label="Graphics"
            data-testid="graphics-tier-select"
            value={graphicsTier}
            onValueChange={(value: GraphicsTier) => {
              void setGraphicsTier(value)
            }}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
          />
        </div>
      </TouchHelp>
      {textureLoadStatus === 'loading' && (
        <div
          aria-live="polite"
          data-testid="graphics-texture-status"
          className="flex items-center gap-2"
        >
          <Spinner aria-label="Loading textures" size={16} />
          <span>
            Loading textures ({textureLoadProgress.loaded}/
            {textureLoadProgress.total})
          </span>
        </div>
      )}
      {textureLoadStatus === 'ready' && (
        <span
          aria-live="polite"
          data-testid="graphics-texture-status"
          className="text-xs"
        >
          Textures ready
        </span>
      )}
      {textureLoadStatus === 'fallback' && (
        <span
          aria-live="polite"
          data-testid="graphics-texture-status"
          className="text-xs"
        >
          High could not load, so you see Medium
        </span>
      )}
      {isLookSettingsAvailable(graphicsTier, effectiveGraphicsTier) && (
        <TouchHelp label="3D look" text={SETTINGS_HELP_TEXT.look}>
          <Button
            variant="outline"
            onClick={() => setIsLookSettingsDialogOpen(true)}
            size="sm"
            className="justify-self-start"
            title={SETTINGS_HELP_TEXT.look}
          >
            <FcSettings />
            3D look
          </Button>
        </TouchHelp>
      )}
      <LookSettingsDialog />
    </div>
  )
}

const PdfSettings = () => {
  const s = useBoundStore(
    useShallow((state) => ({
      pdfRenderFormat: state.pdfRenderFormat,
      setPdfRenderFormat: state.setPdfRenderFormat,
      isShowPDFInventory: state.isShowPDFInventory,
      toggleIsShowPDFInventory: state.toggleIsShowPDFInventory,
      isPdfColorBorders: state.isPdfColorBorders,
      toggleIsPdfColorBorders: state.toggleIsPdfColorBorders,
      isShowPdfOverlayLayer: state.isShowPdfOverlayLayer,
      toggleIsShowPdfOverlayLayer: state.toggleIsShowPdfOverlayLayer,
      isShowPdfOverlayOnPlacedLevel: state.isShowPdfOverlayOnPlacedLevel,
      toggleIsShowPdfOverlayOnPlacedLevel:
        state.toggleIsShowPdfOverlayOnPlacedLevel,
      isShowPdfLadderOverlay: state.isShowPdfLadderOverlay,
      toggleIsShowPdfLadderOverlay: state.toggleIsShowPdfLadderOverlay,
      isShowPdfGridLinesOverSublevels: state.isShowPdfGridLinesOverSublevels,
      toggleIsShowPdfGridLinesOverSublevels:
        state.toggleIsShowPdfGridLinesOverSublevels,
      isShowPdfLevelLogo: state.isShowPdfLevelLogo,
      toggleIsShowPdfLevelLogo: state.toggleIsShowPdfLevelLogo,
      isShowPdfTileLetters: state.isShowPdfTileLetters,
      toggleIsShowPdfTileLetters: state.toggleIsShowPdfTileLetters,
      isShowPdfBuriedMarks: state.isShowPdfBuriedMarks,
      toggleIsShowPdfBuriedMarks: state.toggleIsShowPdfBuriedMarks,
    })),
  )
  return (
    <div className="space-y-3">
      <TouchHelp
        label="Layout"
        text={PDF_FORMAT_DESCRIPTIONS[s.pdfRenderFormat]}
      >
        <div title={PDF_FORMAT_DESCRIPTIONS[s.pdfRenderFormat]}>
          <SelectField
            label="Layout"
            value={s.pdfRenderFormat}
            onValueChange={s.setPdfRenderFormat}
            options={[
              PDF_RENDER_FORMATS.COVERSHEET,
              PDF_RENDER_FORMATS.CONDENSED_COVERSHEET,
              PDF_RENDER_FORMATS.SHORT_HEADER,
            ].map((format) => ({
              value: format,
              label: PDF_FORMAT_LABELS[format],
            }))}
          />
        </div>
      </TouchHelp>
      <ExportPaddingSetting />
      <SettingSwitch
        label="Print inventory page"
        help={SETTINGS_HELP_TEXT.pdfInventory}
        checked={s.isShowPDFInventory}
        onChange={s.toggleIsShowPDFInventory}
      />
      <PieceKeySetting />
      <SettingSwitch
        label="Level logos"
        help={SETTINGS_HELP_TEXT.pdfLevelLogo}
        checked={s.isShowPdfLevelLogo}
        onChange={s.toggleIsShowPdfLevelLogo}
      />
      <SettingSwitch
        label="Start zones and glyphs on each level"
        help={SETTINGS_HELP_TEXT.pdfPlacedOverlay}
        checked={s.isShowPdfOverlayOnPlacedLevel}
        onChange={s.toggleIsShowPdfOverlayOnPlacedLevel}
      />
      <SettingSwitch
        label="Extra level for start zones and glyphs"
        help={SETTINGS_HELP_TEXT.pdfOverlay}
        checked={s.isShowPdfOverlayLayer}
        onChange={s.toggleIsShowPdfOverlayLayer}
      />
      <SettingSwitch
        label="Extra levels for ladders"
        help={SETTINGS_HELP_TEXT.pdfLadderOverlay}
        checked={s.isShowPdfLadderOverlay}
        onChange={s.toggleIsShowPdfLadderOverlay}
      />
      <SettingSwitch
        label="Grid lines on lower levels"
        help={SETTINGS_HELP_TEXT.pdfGridLines}
        checked={s.isShowPdfGridLinesOverSublevels}
        onChange={s.toggleIsShowPdfGridLinesOverSublevels}
      />
      <SettingSwitch
        label="Color borders by piece size"
        help={SETTINGS_HELP_TEXT.colorBorders}
        checked={s.isPdfColorBorders}
        onChange={s.toggleIsPdfColorBorders}
      />
      <SettingSwitch
        label="Tile letters"
        help={TILE_LETTERS_HELP}
        checked={s.isShowPdfTileLetters}
        onChange={s.toggleIsShowPdfTileLetters}
      />
      <SettingSwitch
        label="Covered tile marks (* †)"
        help={COVERED_MARKS_HELP}
        checked={s.isShowPdfBuriedMarks}
        onChange={s.toggleIsShowPdfBuriedMarks}
      />
    </div>
  )
}

/** One setting for PDF and SVG, so it stands in both tabs. */
const ExportPaddingSetting = () => {
  const padding = useBoundStore((s) => s.exportPaddingHexes)
  const setPadding = useBoundStore((s) => s.setExportPaddingHexes)
  return (
    <SelectField
      label="Space around the map (PDF and SVG)"
      value={String(padding)}
      onValueChange={(value) => setPadding(Number(value))}
      options={[0, 1, 2, 3].map((value) => ({
        value: String(value),
        label: value === 0 ? 'None' : value === 1 ? '1 hex' : `${value} hexes`,
      }))}
    />
  )
}

/** One setting for PDF and SVG, so it stands in both tabs. */
const PieceKeySetting = () => {
  const checked = useBoundStore((s) => s.isShowPdfPieceLegend)
  const onChange = useBoundStore((s) => s.toggleIsShowPdfPieceLegend)
  return (
    <SettingSwitch
      label="Piece key (PDF and SVG)"
      help={PIECE_KEY_HELP}
      checked={checked}
      onChange={onChange}
    />
  )
}

const SvgSettings = () => {
  const s = useBoundStore(
    useShallow((state) => ({
      is2DOverlayLevelEnabled: state.is2DOverlayLevelEnabled,
      toggleIs2DOverlayLevelEnabled: state.toggleIs2DOverlayLevelEnabled,
      isShow2DExportLevelLogo: state.isShow2DExportLevelLogo,
      toggleIsShow2DExportLevelLogo: state.toggleIsShow2DExportLevelLogo,
      isShow2DExportLevelLogoLiveText: state.isShow2DExportLevelLogoLiveText,
      toggleIsShow2DExportLevelLogoLiveText:
        state.toggleIsShow2DExportLevelLogoLiveText,
      isShow2DExportTileLetters: state.isShow2DExportTileLetters,
      toggleIsShow2DExportTileLetters: state.toggleIsShow2DExportTileLetters,
      isShow2DExportBuriedMarks: state.isShow2DExportBuriedMarks,
      toggleIsShow2DExportBuriedMarks: state.toggleIsShow2DExportBuriedMarks,
    })),
  )
  return (
    <div className="space-y-3">
      <ExportPaddingSetting />
      <PieceKeySetting />
      <SettingSwitch
        label="Level logos"
        help={LEVEL_LOGOS_HELP}
        checked={s.isShow2DExportLevelLogo}
        onChange={s.toggleIsShow2DExportLevelLogo}
      />
      {s.isShow2DExportLevelLogo && (
        <SettingSwitch
          label="Level logos as editable text"
          help={SETTINGS_HELP_TEXT.svgLiveText}
          checked={s.isShow2DExportLevelLogoLiveText}
          onChange={s.toggleIsShow2DExportLevelLogoLiveText}
        />
      )}
      <SettingSwitch
        label="Extra level for start zones, glyphs and markers"
        help={SETTINGS_HELP_TEXT.svgOverlay}
        checked={s.is2DOverlayLevelEnabled}
        onChange={s.toggleIs2DOverlayLevelEnabled}
      />
      <SettingSwitch
        label="Tile letters"
        help={TILE_LETTERS_HELP}
        checked={s.isShow2DExportTileLetters}
        onChange={s.toggleIsShow2DExportTileLetters}
      />
      <SettingSwitch
        label="Covered tile marks (* †)"
        help={COVERED_MARKS_HELP}
        checked={s.isShow2DExportBuriedMarks}
        onChange={s.toggleIsShow2DExportBuriedMarks}
      />
    </div>
  )
}

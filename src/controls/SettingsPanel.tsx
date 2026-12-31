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
import { FcOldTimeCamera, FcSettings } from 'react-icons/fc'
import { MdClose, MdExpandLess, MdExpandMore } from 'react-icons/md'
import useEvent from '../hooks/useEvent'
import HotkeysDialog from '../layout/HotkeysDialog'
import { isLookSettingsAvailable } from '../layout/lookSettingsVisibility'
import type { GraphicsTier } from '../local-storage/settings'
import useBoundStore, { setSymmetryGuideWithoutUndo } from '../store/store'
import { PHONE_DOCK_QUERY } from './buildDock/layout'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { EVENTS } from '../utils/constants'
import {
  PDF_FORMAT_DESCRIPTIONS,
  PDF_FORMAT_LABELS,
  PDF_RENDER_FORMATS,
} from '../utils/constants'
import {
  type PictureCaptureOptions,
  resolvePictureCaptureOptions,
} from '../world/camera/pictureCaptureOptions'
import { captureWithOptionalHighQuality } from '../world/camera/pictureQuality'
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
  'Cap colors also drive SVG/PDF; 2D sub-level shades are derived automatically. Side colors affect only 3D.'
const BURIED_MARKS_TOOLTIP =
  '* = the top of this tile will be covered. † = its sides will be covered. Both = fully hidden, so any piece of the same size and kind (solid for solid, fluid for fluid) works.'
const SETTINGS_HELP_TEXT = {
  legacy:
    'Enable/disable rendering start zones as circles and with classic colors',
  scrollWheelRotation:
    'While placing a piece or with pieces selected, the wheel rotates them. Hold Ctrl (Cmd on Mac) to zoom.',
  pictureOptions: 'Open picture capture options',
  birdsEyeColorBorders:
    'Enable showing a different colored border around different sized terrain pieces',
  graphicsTier:
    'Low uses the classic look with no textures. Medium uses diffuse textures. High adds PBR normal and ORM maps, enables lights and shadows, and uses alternate cap images.',
  look: 'Adjust scene lighting, tone mapping, shine, and colors',
  outlines:
    'Enable/disable black borders around land pieces and seams between neighboring pieces',
  lights: 'Enable/disable lights and shadows in the 3D view',
  tableTop:
    'Show/hide the table plane in 3D view, only available when lights and shadows are enabled',
  infiniteGrid: 'Preview the world-aligned infinite hex grid in the 3D view',
  hexHeights: "Show/hide each hex's height, if a unit can be on that hex",
  startZones:
    'Hides start zones in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.',
  glyphs:
    'Hides glyphs in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.',
  objectiveMarkers:
    'Hides objective markers in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.',
  followLand:
    'Move glyphs, objective markers and start zones with the land below them after land changes.',
  objectiveText:
    'Turns objective marker numbers to face the camera in 3D. 2D and PDF exports are not affected.',
  pdfInventory:
    'Enable/disable a piece inventory on the PDF build instructions',
  pdfColorBorders:
    'Enable/disable hex-count based color borders for land tiles in PDF output',
  pdfOverlay: 'Enable/disable a final level for start zones and glyphs',
  pdfLadderOverlay:
    'Add level(s) to the PDF showing how many ladders are in each ladder stack',
  pdfPlacedOverlay:
    'Enable/disable rendering start zones and glyphs on their placed map levels in PDF',
  pdfGridLines:
    'Enable/disable rendering the grid lines on top of sublevel pieces in PDF',
  pdfLevelLogo:
    'Enable/disable the illustrated level plaque above each level in PDF, when disabled a plain text label is used instead',
  pdfTileLetters:
    'Enable/disable terrain tile letters on current-level land in PDF output',
  pdfBuriedMarks:
    'Mark land tiles whose tops or sides will be covered in PDF output',
  pieceKey:
    'Add an official-style key of the pieces used in the map to SVG and PDF exports',
  svgOverlay:
    'Enable/disable an overlay level of the map with startzones, objectives, and glyphs (they will not be shown on their placed levels)',
  svgLevelLogo:
    'Enable/disable the illustrated level plaque added above the map when downloading SVGs',
  svgLiveText:
    'For designers with Proxima Nova installed. In Illustrator, select all, then Type > Create Outlines and Object > Expand Appearance, so the logo scales cleanly.',
  svgTileLetters:
    'Enable/disable terrain tile letters on current-level land in SVG output',
  svgBuriedMarks:
    'Mark land tiles whose tops or sides will be covered in SVG output',
} as const
const PICTURE_CAPTURE_TOOLTIP_COPY = {
  defaults:
    'These saved options are used when you choose Take picture. Other picture actions apply their option only to that capture.',
  take: 'Takes a picture using your saved background and graphics options.',
  transparent:
    'Takes one picture with no background, without changing your saved preference.',
  highQuality:
    'Takes one picture with High Quality graphics, then restores your previous graphics and lighting settings.',
  transparentAndHighQuality:
    'Takes one picture with a transparent background and High Quality graphics, then restores your saved options and previous graphics settings.',
  highUnavailable:
    'High Quality textures are loading or unavailable. Try again when texture loading has finished.',
} as const

const tabs = ['General', '3D View', '2D / SVG', 'PDF Export'] as const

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
              <TouchHelp
                label="Scroll wheel rotates pieces"
                text={SETTINGS_HELP_TEXT.scrollWheelRotation}
              >
                <SimpleTooltip
                  title={SETTINGS_HELP_TEXT.scrollWheelRotation}
                  describeChild
                >
                  <ControlLabel
                    label="Scroll wheel rotates pieces"
                    title={SETTINGS_HELP_TEXT.scrollWheelRotation}
                    control={
                      <Switch
                        size="sm"
                        checked={scrollWheelRotatesPieces}
                        onChange={(e) =>
                          setScrollWheelRotatesPieces(e.target.checked)
                        }
                      />
                    }
                  />
                </SimpleTooltip>
              </TouchHelp>
              {typeof navigator !== 'undefined' &&
                typeof navigator.vibrate === 'function' && (
                  <ControlLabel
                    label="Vibration"
                    control={
                      <Switch
                        size="sm"
                        checked={vibrationEnabled}
                        onChange={(e) => setVibrationEnabled(e.target.checked)}
                      />
                    }
                  />
                )}
              {isPhone && (
                <div>
                  <ControlLabel
                    label="Left-handed layout"
                    control={
                      <Switch
                        size="sm"
                        checked={leftHandedLayout}
                        onChange={(e) => setLeftHandedLayout(e.target.checked)}
                      />
                    }
                  />
                </div>
              )}
              <TouchHelp
                label="Use Legacy Start Zones"
                text={SETTINGS_HELP_TEXT.legacy}
              >
                <ControlLabel
                  label="Use Legacy Start Zones"
                  title={SETTINGS_HELP_TEXT.legacy}
                  control={
                    <Switch
                      size="sm"
                      checked={legacy}
                      onChange={(e) => setLegacy(e.target.checked)}
                    />
                  }
                />
              </TouchHelp>
              <VCContentSetting />
              <GenericTerrainColorsForm />
              {showHotkeyHints && (
                <Button variant="outline" onClick={() => setHotkeys(true)}>
                  Hotkeys
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  resetSettings()
                  enqueueSnackbar('Settings reset to defaults', {
                    variant: 'success',
                  })
                }}
              >
                Reset settings
              </Button>
            </TabsContent>
            <TabsContent value="3D View" className="space-y-4">
              <CameraSettingsForm />
              <ViewPreferencesSwitchForm />
              {is3D && <PictureControls />}
            </TabsContent>
            <TabsContent value="2D / SVG">
              <SVGPreferencesSwitchForm />
            </TabsContent>
            <TabsContent value="PDF Export">
              <PdfPreferencesSwitchForm />
            </TabsContent>
          </div>
        </Tabs>
        <HotkeysDialog open={hotkeys} onClose={() => setHotkeys(false)} />
      </ControlsWidthContextProvider>
    </section>
  )
}

function PictureControls() {
  const { enqueueSnackbar } = useSnackbar()
  const { publish } = useEvent()
  const toggleIsTakingPicture = useBoundStore((s) => s.toggleIsTakingPicture)
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const setPictureCaptureOptions = useBoundStore(
    (s) => s.setPictureCaptureOptions,
  )
  const lookSettings = useBoundStore((s) => s.lookSettings)
  const setLookSettings = useBoundStore((s) => s.setLookSettings)
  const useHighQualityForPicture = useBoundStore(
    (s) => s.useHighQualityForPicture,
  )
  const toggleUseHighQualityForPicture = useBoundStore(
    (s) => s.toggleUseHighQualityForPicture,
  )
  const textureLoadStatus = useBoundStore((s) => s.textureLoadStatus)
  const isHighQualityCaptureUnavailable =
    textureLoadStatus === 'loading' ||
    textureLoadStatus === 'fallback' ||
    textureLoadStatus === 'error'
  const [isTakingPictureOptionsOpen, setIsTakingPictureOptionsOpen] =
    React.useState(false)
  // this timeout gives the World enough time to re-render without empty hexes etc.
  const takePictureTimeout = React.useRef<number>()
  const waitForSettledFrames = async () => {
    for (let frame = 0; frame < 3; frame += 1) {
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => resolve()),
      )
    }
  }
  // effect: clear the timeout after we take a picture
  React.useEffect(() => {
    if (!isTakingPicture) {
      clearTimeout(takePictureTimeout.current)
      takePictureTimeout.current = undefined
      setPictureCaptureOptions(null)
    }
  }, [isTakingPicture, setPictureCaptureOptions])

  React.useEffect(
    () => () => {
      if (takePictureTimeout.current !== undefined) {
        clearTimeout(takePictureTimeout.current)
        takePictureTimeout.current = undefined
        toggleIsTakingPicture(false)
        setPictureCaptureOptions(null)
      }
    },
    [setPictureCaptureOptions, toggleIsTakingPicture],
  )

  const handleTakeAMapPicture = (
    overrides: Partial<PictureCaptureOptions> = {},
  ) => {
    if (useBoundStore.getState().isTakingPicture) return
    const current = useBoundStore.getState()
    const captureOptions = resolvePictureCaptureOptions(
      {
        transparentBackground:
          current.lookSettings.transparentPictureBackground,
        highQuality: current.useHighQualityForPicture,
      },
      overrides,
    )
    setPictureCaptureOptions(captureOptions)
    toggleIsTakingPicture(true)
    takePictureTimeout.current = window.setTimeout(() => {
      takePictureTimeout.current = undefined
      void captureWithOptionalHighQuality({
        enabled: captureOptions.highQuality,
        getSettings: () => {
          const current = useBoundStore.getState()
          return {
            graphicsTier: current.graphicsTier,
            lights: current.isLightsAndShadowsRender,
          }
        },
        setGraphicsTier: (tier) =>
          useBoundStore.getState().setGraphicsTier(tier),
        setLights: (enabled) =>
          useBoundStore.getState().toggleIsLightsAndShadowsRender(enabled),
        isHighReady: () => {
          const current = useBoundStore.getState()
          return (
            current.effectiveGraphicsTier === 'high' &&
            current.textureLoadStatus === 'ready'
          )
        },
        waitForSettledFrames,
        capture: () => {
          const { isPdfOpen: showPdf } = useBoundStore.getState()
          return !showPdf && publish(EVENTS.savePng)
        },
        warn: () =>
          enqueueSnackbar(
            'High-quality textures could not be loaded. The picture was captured in the current mode.',
            { variant: 'warning' },
          ),
      })
        .then((published) => {
          if (!published) toggleIsTakingPicture(false)
        })
        .catch((error: unknown) => {
          enqueueSnackbar('Could not capture the map picture', {
            variant: 'error',
          })
          console.error(error)
        })
        .finally(() => {
          toggleIsTakingPicture(false)
          setPictureCaptureOptions(null)
        })
    }, 100)
  }
  return (
    <div className="mt-4">
      {/* Take map picture */}
      <TouchHelp
        label="Take map picture"
        text={SETTINGS_HELP_TEXT.pictureOptions}
      >
        <ControlTabsListItemButton
          title={SETTINGS_HELP_TEXT.pictureOptions}
          primary="Take map picture"
          onClick={() =>
            setIsTakingPictureOptionsOpen(!isTakingPictureOptionsOpen)
          }
          icon={<FcOldTimeCamera />}
          endIcon={
            isTakingPictureOptionsOpen ? <MdExpandLess /> : <MdExpandMore />
          }
        />
      </TouchHelp>
      <Collapse open={isTakingPictureOptionsOpen}>
        <div>
          <div className="flex flex-col px-4 py-1">
            <TouchHelp
              label="Transparent background by default"
              text={PICTURE_CAPTURE_TOOLTIP_COPY.defaults}
            >
              <SimpleTooltip
                title={PICTURE_CAPTURE_TOOLTIP_COPY.defaults}
                describeChild
              >
                <ControlLabel
                  control={
                    <Checkbox
                      size="sm"
                      checked={lookSettings.transparentPictureBackground}
                      disabled={isTakingPicture}
                      onChange={(event) =>
                        setLookSettings({
                          transparentPictureBackground: event.target.checked,
                        })
                      }
                    />
                  }
                  label="Transparent background by default"
                />
              </SimpleTooltip>
            </TouchHelp>
            <TouchHelp
              label="High Quality graphics by default"
              text={
                isHighQualityCaptureUnavailable
                  ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                  : PICTURE_CAPTURE_TOOLTIP_COPY.defaults
              }
            >
              <SimpleTooltip
                title={
                  isHighQualityCaptureUnavailable
                    ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                    : PICTURE_CAPTURE_TOOLTIP_COPY.defaults
                }
                describeChild
              >
                <ControlLabel
                  control={
                    <Checkbox
                      size="sm"
                      checked={useHighQualityForPicture}
                      disabled={
                        isTakingPicture || isHighQualityCaptureUnavailable
                      }
                      onChange={(event) =>
                        toggleUseHighQualityForPicture(event.target.checked)
                      }
                    />
                  }
                  label="High Quality graphics by default"
                />
              </SimpleTooltip>
            </TouchHelp>
          </div>
          <TouchHelp
            label="Take picture"
            text={PICTURE_CAPTURE_TOOLTIP_COPY.take}
          >
            <ControlTabsListItemButton
              title={PICTURE_CAPTURE_TOOLTIP_COPY.take}
              primary="Take picture"
              onClick={() => handleTakeAMapPicture()}
              icon={<FcOldTimeCamera />}
              disabled={isTakingPicture}
            />
          </TouchHelp>
          <TouchHelp
            label="With transparent background"
            text={PICTURE_CAPTURE_TOOLTIP_COPY.transparent}
          >
            <ControlTabsListItemButton
              title={PICTURE_CAPTURE_TOOLTIP_COPY.transparent}
              primary="With transparent background"
              onClick={() =>
                handleTakeAMapPicture({ transparentBackground: true })
              }
              icon={<FcOldTimeCamera />}
              disabled={isTakingPicture}
            />
          </TouchHelp>
          <TouchHelp
            label="With High Quality graphics"
            text={
              isHighQualityCaptureUnavailable
                ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                : PICTURE_CAPTURE_TOOLTIP_COPY.highQuality
            }
          >
            <SimpleTooltip
              title={
                isHighQualityCaptureUnavailable
                  ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                  : PICTURE_CAPTURE_TOOLTIP_COPY.highQuality
              }
              describeChild
            >
              <span className="block">
                <ControlTabsListItemButton
                  title={PICTURE_CAPTURE_TOOLTIP_COPY.highQuality}
                  primary="With High Quality graphics"
                  onClick={() => handleTakeAMapPicture({ highQuality: true })}
                  icon={<FcOldTimeCamera />}
                  disabled={isTakingPicture || isHighQualityCaptureUnavailable}
                />
              </span>
            </SimpleTooltip>
          </TouchHelp>
          <TouchHelp
            label="With transparent background and High Quality graphics"
            text={
              isHighQualityCaptureUnavailable
                ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                : PICTURE_CAPTURE_TOOLTIP_COPY.transparentAndHighQuality
            }
          >
            <SimpleTooltip
              title={
                isHighQualityCaptureUnavailable
                  ? PICTURE_CAPTURE_TOOLTIP_COPY.highUnavailable
                  : PICTURE_CAPTURE_TOOLTIP_COPY.transparentAndHighQuality
              }
              describeChild
            >
              <span className="block">
                <ControlTabsListItemButton
                  title={PICTURE_CAPTURE_TOOLTIP_COPY.transparentAndHighQuality}
                  primary="With transparent background and High Quality graphics"
                  onClick={() =>
                    handleTakeAMapPicture({
                      transparentBackground: true,
                      highQuality: true,
                    })
                  }
                  icon={<FcOldTimeCamera />}
                  disabled={isTakingPicture || isHighQualityCaptureUnavailable}
                />
              </span>
            </SimpleTooltip>
          </TouchHelp>
        </div>
      </Collapse>
    </div>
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
      <fieldset className="m-0 grid grid-cols-2 gap-1 border border-border px-2 pb-2">
        <SimpleTooltip title={GENERIC_PIECE_COLORS_TOOLTIP} describeChild>
          <legend className="px-1 text-muted-foreground">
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
      <legend className="px-1 font-semibold text-sm">Camera</legend>
      <ControlLabel
        label="Perspective"
        control={
          <Switch
            size="sm"
            checked={!isOrthoCam}
            onChange={(event) => toggleIsOrthoCam(!event.target.checked)}
          />
        }
      />
      {!isOrthoCam && (
        <>
          <ControlLabel
            label="Automatic"
            control={
              <Switch
                size="sm"
                checked={isAutomaticCameraFov}
                onChange={(event) =>
                  setAutomaticCameraFov(event.target.checked)
                }
              />
            }
          />
          <div>
            <p className="m-0 text-sm">Lens: {Math.round(fov)}°</p>
            <Slider
              aria-label="Lens"
              value={fov}
              min={CAMERA_FOV_RANGE.min}
              max={CAMERA_FOV_RANGE.max}
              step={CAMERA_FOV_RANGE.step}
              disabled={isAutomaticCameraFov}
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

const ViewPreferencesSwitchForm = () => {
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const setCameraMode = useBoundStore((s) => s.setCameraMode)
  const birdsEyeLook = useBoundStore((s) => s.birdsEyeLook)
  const setBirdsEyeLook = useBoundStore((s) => s.setBirdsEyeLook)
  const isShowBirdsEyeColorBorders = useBoundStore(
    (s) => s.isShowBirdsEyeColorBorders,
  )
  const toggleIsShowBirdsEyeColorBorders = useBoundStore(
    (s) => s.toggleIsShowBirdsEyeColorBorders,
  )
  const isBirdsEyeOnionSkin = useBoundStore((s) => s.isBirdsEyeOnionSkin)
  const setBirdsEyeOnionSkin = useBoundStore((s) => s.setBirdsEyeOnionSkin)
  const graphicsTier = useBoundStore((s) => s.graphicsTier)
  const effectiveGraphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  const setGraphicsTier = useBoundStore((s) => s.setGraphicsTier)
  const setIsLookSettingsDialogOpen = useBoundStore(
    (s) => s.setIsLookSettingsDialogOpen,
  )
  const showLookSettings = isLookSettingsAvailable(
    graphicsTier,
    effectiveGraphicsTier,
  )
  const textureLoadStatus = useBoundStore((s) => s.textureLoadStatus)
  const textureLoadProgress = useBoundStore((s) => s.textureLoadProgress)
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const toggleIsLightsAndShadowsRender = useBoundStore(
    (s) => s.toggleIsLightsAndShadowsRender,
  )
  const handleChangeLightsAndRender = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsLightsAndShadowsRender(event.target.checked)
  }

  const isTopOutlinedInterlockHexes = useBoundStore(
    (s) => s.isTopOutlinedInterlockHexes,
  )
  const toggleIsTopOutlinedInterlockHexes = useBoundStore(
    (s) => s.toggleIsTopOutlinedInterlockHexes,
  )
  const handleChangeShowOutlinedInterlockHexes = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsTopOutlinedInterlockHexes(event.target.checked)
  }
  const isDisplayCapHeights = useBoundStore((s) => s.isDisplayCapHeights)
  const toggleIsDisplayCapHeights = useBoundStore(
    (s) => s.toggleIsDisplayCapHeights,
  )
  const handleChangeDisplayCapHeights = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsDisplayCapHeights(event.target.checked)
  }
  const isHideTableTop = useBoundStore((s) => s.isHideTableTop)
  const toggleIsHideTableTop = useBoundStore((s) => s.toggleIsHideTableTop)
  const isShowInfiniteGrid = useBoundStore((s) => s.isShowInfiniteGrid)
  const toggleIsShowInfiniteGrid = useBoundStore(
    (s) => s.toggleIsShowInfiniteGrid,
  )
  const handleChangeHideTableTop = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsHideTableTop(event.target.checked)
  }
  const isShowStartZones = useBoundStore((s) => s.isShowStartZones)
  const toggleIsShowStartZones = useBoundStore((s) => s.toggleIsShowStartZones)
  const isShowGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const toggleIsShowGlyphs = useBoundStore((s) => s.toggleIsShowGlyphs)
  const isShowObjectiveMarkers = useBoundStore((s) => s.isShowObjectiveMarkers)
  const toggleIsShowObjectiveMarkers = useBoundStore(
    (s) => s.toggleIsShowObjectiveMarkers,
  )
  const isOverlayPiecesFollowLand = useBoundStore(
    (s) => s.isOverlayPiecesFollowLand,
  )
  const toggleIsOverlayPiecesFollowLand = useBoundStore(
    (s) => s.toggleIsOverlayPiecesFollowLand,
  )
  const isObjectiveMarkerNumbersFaceCamera = useBoundStore(
    (s) => s.isObjectiveMarkerNumbersFaceCamera,
  )
  const toggleIsObjectiveMarkerNumbersFaceCamera = useBoundStore(
    (s) => s.toggleIsObjectiveMarkerNumbersFaceCamera,
  )
  const isShowActionLog = useBoundStore((s) => s.isShowActionLog)
  const toggleIsShowActionLog = useBoundStore((s) => s.toggleIsShowActionLog)
  const handleChangeShowStartZones = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowStartZones(event.target.checked)
  }
  // const isFrameloopDemand = useBoundStore((s) => s.isFrameloopDemand)
  // const toggleIsFrameloopDemand = useBoundStore((s) => s.toggleIsFrameloopDemand)
  // const handleChangeFrameloopDemand = (event: React.ChangeEvent<HTMLInputElement>) => {
  //   toggleIsFrameloopDemand(event.target.checked)
  // }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="sr-only">3D View options:</legend>
      <div className="flex flex-col">
        <SelectField
          label="Camera mode"
          value={cameraMode}
          onValueChange={setCameraMode}
          options={[
            { value: 'free', label: 'Free camera' },
            { value: 'birdsEye', label: "Bird's eye" },
          ]}
        />
        {cameraMode === 'birdsEye' && (
          <SelectField
            label="Bird's eye look"
            value={birdsEyeLook}
            onValueChange={setBirdsEyeLook}
            options={[
              { value: 'models', label: 'Models' },
              { value: 'flatTiles', label: 'Flat tiles' },
            ]}
          />
        )}
        {cameraMode === 'birdsEye' && birdsEyeLook === 'flatTiles' && (
          <TouchHelp
            label="Show Birds Eye Color Borders"
            text={SETTINGS_HELP_TEXT.birdsEyeColorBorders}
          >
            <SimpleTooltip
              title={SETTINGS_HELP_TEXT.birdsEyeColorBorders}
              describeChild
            >
              <ControlLabel
                control={
                  <Switch
                    size="sm"
                    checked={isShowBirdsEyeColorBorders}
                    onChange={(event) =>
                      toggleIsShowBirdsEyeColorBorders(event.target.checked)
                    }
                  />
                }
                label="Show Birds Eye Color Borders"
              />
            </SimpleTooltip>
          </TouchHelp>
        )}
        {cameraMode === 'birdsEye' && (
          <>
            <p className="mb-2 text-muted-foreground text-xs">
              Bird's eye places pieces on the viewing level.
            </p>
            <ControlLabel
              control={
                <Switch
                  size="sm"
                  checked={isBirdsEyeOnionSkin}
                  onChange={(event) =>
                    setBirdsEyeOnionSkin(event.target.checked)
                  }
                />
              }
              label="Show higher levels (onion skin)"
            />
          </>
        )}
        <TouchHelp label="Graphics" text={SETTINGS_HELP_TEXT.graphicsTier}>
          <div className="flex flex-col gap-1">
            <SimpleTooltip title={SETTINGS_HELP_TEXT.graphicsTier}>
              <label
                id="graphics-tier-label"
                htmlFor="graphics-tier-select"
                className="text-muted-foreground"
              >
                Graphics
              </label>
            </SimpleTooltip>
            <SelectField
              id="graphics-tier-select"
              aria-label="Graphics"
              data-testid="graphics-tier-select"
              size="sm"
              value={graphicsTier}
              onValueChange={(value: GraphicsTier) => {
                void setGraphicsTier(value)
              }}
              options={[
                { value: 'low', label: 'Low (classic look)' },
                { value: 'medium', label: 'Medium (diffuse textures)' },
                { value: 'high', label: 'High (PBR textures)' },
              ]}
            />
          </div>
        </TouchHelp>
        <div className="flex flex-col gap-1">
          {showLookSettings && (
            <TouchHelp
              label="3D look"
              text={SETTINGS_HELP_TEXT.look}
              className="mt-1"
            >
              <Button
                onClick={() => setIsLookSettingsDialogOpen(true)}
                size="sm"
                className="uppercase"
                title={SETTINGS_HELP_TEXT.look}
              >
                <FcSettings />
                3D look...
              </Button>
            </TouchHelp>
          )}
          <LookSettingsDialog />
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
              style={{ fontSize: '0.75rem' }}
            >
              Textures ready
            </span>
          )}
          {textureLoadStatus === 'fallback' && (
            <span
              aria-live="polite"
              data-testid="graphics-texture-status"
              style={{ fontSize: '0.75rem' }}
            >
              High PBR unavailable; using Medium textures
            </span>
          )}
        </div>
        <TouchHelp
          label="Show piece outlines"
          text={SETTINGS_HELP_TEXT.outlines}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isTopOutlinedInterlockHexes}
                onChange={handleChangeShowOutlinedInterlockHexes}
                title={SETTINGS_HELP_TEXT.outlines}
              />
            }
            title={SETTINGS_HELP_TEXT.outlines}
            label="Show piece outlines"
          />
        </TouchHelp>
        <TouchHelp
          label="Render Lights and Shadows"
          text={SETTINGS_HELP_TEXT.lights}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isLightsAndShadowsRender}
                onChange={handleChangeLightsAndRender}
              />
            }
            title={SETTINGS_HELP_TEXT.lights}
            label="Render Lights and Shadows"
          />
        </TouchHelp>

        {isLightsAndShadowsRender && (
          <TouchHelp label="Hide TableTop" text={SETTINGS_HELP_TEXT.tableTop}>
            <ControlLabel
              control={
                <Switch
                  size="sm"
                  checked={isHideTableTop}
                  onChange={handleChangeHideTableTop}
                />
              }
              title={SETTINGS_HELP_TEXT.tableTop}
              label="Hide TableTop"
            />
          </TouchHelp>
        )}
        <TouchHelp
          label="Show infinite grid"
          text={SETTINGS_HELP_TEXT.infiniteGrid}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowInfiniteGrid}
                onChange={(event) =>
                  toggleIsShowInfiniteGrid(event.target.checked)
                }
              />
            }
            title={SETTINGS_HELP_TEXT.infiniteGrid}
            label="Show infinite grid"
          />
        </TouchHelp>
        <TouchHelp
          label="Display Hex Heights"
          text={SETTINGS_HELP_TEXT.hexHeights}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isDisplayCapHeights}
                onChange={handleChangeDisplayCapHeights}
              />
            }
            title={SETTINGS_HELP_TEXT.hexHeights}
            label="Display Hex Heights"
          />
        </TouchHelp>
        {/* <ControlLabel
          control={<Switch checked={isFrameloopDemand} onChange={handleChangeFrameloopDemand} />}
          label="Frameloop Demand"
        /> */}
        <TouchHelp
          label="Show Start Zones"
          text={SETTINGS_HELP_TEXT.startZones}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowStartZones}
                onChange={handleChangeShowStartZones}
                title={SETTINGS_HELP_TEXT.startZones}
              />
            }
            label="Show Start Zones"
            title={SETTINGS_HELP_TEXT.startZones}
          />
        </TouchHelp>
        <TouchHelp label="Show Glyphs" text={SETTINGS_HELP_TEXT.glyphs}>
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowGlyphs}
                onChange={(event) => toggleIsShowGlyphs(event.target.checked)}
                title={SETTINGS_HELP_TEXT.glyphs}
              />
            }
            label="Show Glyphs"
            title={SETTINGS_HELP_TEXT.glyphs}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Objective Markers"
          text={SETTINGS_HELP_TEXT.objectiveMarkers}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowObjectiveMarkers}
                onChange={(event) =>
                  toggleIsShowObjectiveMarkers(event.target.checked)
                }
                title={SETTINGS_HELP_TEXT.objectiveMarkers}
              />
            }
            label="Show Objective Markers"
            title={SETTINGS_HELP_TEXT.objectiveMarkers}
          />
        </TouchHelp>
        <TouchHelp
          label="Glyphs, markers and start zones follow land"
          text={SETTINGS_HELP_TEXT.followLand}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isOverlayPiecesFollowLand}
                onChange={(event) =>
                  toggleIsOverlayPiecesFollowLand(event.target.checked)
                }
              />
            }
            label="Glyphs, markers and start zones follow land"
            title={SETTINGS_HELP_TEXT.followLand}
          />
        </TouchHelp>
        <TouchHelp
          label="Objective text follow camera"
          text={SETTINGS_HELP_TEXT.objectiveText}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isObjectiveMarkerNumbersFaceCamera}
                onChange={(event) =>
                  toggleIsObjectiveMarkerNumbersFaceCamera(event.target.checked)
                }
              />
            }
            label="Objective text follow camera"
            title={SETTINGS_HELP_TEXT.objectiveText}
          />
        </TouchHelp>
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowActionLog}
              onChange={(event) => toggleIsShowActionLog(event.target.checked)}
            />
          }
          label="Show action log"
        />
      </div>
    </fieldset>
  )
}
const PdfPreferencesSwitchForm = () => {
  const isShowPDFInventory = useBoundStore((s) => s.isShowPDFInventory)
  const toggleIsShowPDFInventory = useBoundStore(
    (s) => s.toggleIsShowPDFInventory,
  )
  const isPdfColorBorders = useBoundStore((s) => s.isPdfColorBorders)
  const toggleIsPdfColorBorders = useBoundStore(
    (s) => s.toggleIsPdfColorBorders,
  )
  const isShowPdfOverlayLayer = useBoundStore((s) => s.isShowPdfOverlayLayer)
  const toggleIsShowPdfOverlayLayer = useBoundStore(
    (s) => s.toggleIsShowPdfOverlayLayer,
  )
  const isShowPdfOverlayOnPlacedLevel = useBoundStore(
    (s) => s.isShowPdfOverlayOnPlacedLevel,
  )
  const toggleIsShowPdfOverlayOnPlacedLevel = useBoundStore(
    (s) => s.toggleIsShowPdfOverlayOnPlacedLevel,
  )
  const isShowPdfGridLinesOverSublevels = useBoundStore(
    (s) => s.isShowPdfGridLinesOverSublevels,
  )
  const toggleIsShowPdfGridLinesOverSublevels = useBoundStore(
    (s) => s.toggleIsShowPdfGridLinesOverSublevels,
  )
  const isShowPdfLevelLogo = useBoundStore((s) => s.isShowPdfLevelLogo)
  const toggleIsShowPdfLevelLogo = useBoundStore(
    (s) => s.toggleIsShowPdfLevelLogo,
  )
  const isShowPdfTileLetters = useBoundStore((s) => s.isShowPdfTileLetters)
  const toggleIsShowPdfTileLetters = useBoundStore(
    (s) => s.toggleIsShowPdfTileLetters,
  )
  const isShowPdfBuriedMarks = useBoundStore((s) => s.isShowPdfBuriedMarks)
  const toggleIsShowPdfBuriedMarks = useBoundStore(
    (s) => s.toggleIsShowPdfBuriedMarks,
  )
  const isShowPdfPieceLegend = useBoundStore((s) => s.isShowPdfPieceLegend)
  const isShowPdfLadderOverlay = useBoundStore((s) => s.isShowPdfLadderOverlay)
  const toggleIsShowPdfLadderOverlay = useBoundStore(
    (s) => s.toggleIsShowPdfLadderOverlay,
  )
  const toggleIsShowPdfPieceLegend = useBoundStore(
    (s) => s.toggleIsShowPdfPieceLegend,
  )
  const pdfRenderFormat = useBoundStore((s) => s.pdfRenderFormat)
  const setPdfRenderFormat = useBoundStore((s) => s.setPdfRenderFormat)
  const handleChangeShowPDFInventory = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPDFInventory(event.target.checked)
  }
  const handleChangePdfColorBorders = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsPdfColorBorders(event.target.checked)
  }
  const handleChangeShowPdfOverlayLayer = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfOverlayLayer(event.target.checked)
  }
  const handleChangeShowPdfOverlayOnPlacedLevel = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfOverlayOnPlacedLevel(event.target.checked)
  }
  const handleChangeShowPdfGridLinesOverSublevels = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfGridLinesOverSublevels(event.target.checked)
  }
  const handleChangeShowPdfLevelLogo = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfLevelLogo(event.target.checked)
  }
  const handleChangeShowPdfTileLetters = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfTileLetters(event.target.checked)
  }
  const handleChangeShowPdfBuriedMarks = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowPdfBuriedMarks(event.target.checked)
  }
  const handleChangePdfRenderFormat = (
    format: 'coversheet' | 'shortHeader' | 'condensedCoversheet',
  ) => {
    setPdfRenderFormat(format)
  }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="sr-only">PDF options:</legend>
      <div className="flex flex-col">
        <ExportPaddingSetting />
        <TouchHelp
          label="PDF Layout Format"
          text={PDF_FORMAT_DESCRIPTIONS[pdfRenderFormat]}
        >
          <div
            title={PDF_FORMAT_DESCRIPTIONS[pdfRenderFormat]}
            className="mb-2"
          >
            <SelectField
              label="PDF Layout Format"
              size="sm"
              value={pdfRenderFormat}
              onValueChange={handleChangePdfRenderFormat}
              options={[
                PDF_RENDER_FORMATS.COVERSHEET,
                PDF_RENDER_FORMATS.SHORT_HEADER,
                PDF_RENDER_FORMATS.CONDENSED_COVERSHEET,
              ].map((format) => ({
                value: format,
                label: PDF_FORMAT_LABELS[format],
              }))}
            />
          </div>
        </TouchHelp>
        <TouchHelp
          label="PDF piece inventory"
          text={SETTINGS_HELP_TEXT.pdfInventory}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPDFInventory}
                onChange={handleChangeShowPDFInventory}
              />
            }
            label="PDF piece inventory"
            title={SETTINGS_HELP_TEXT.pdfInventory}
          />
        </TouchHelp>
        <TouchHelp
          label="PDF Color Borders"
          text={SETTINGS_HELP_TEXT.pdfColorBorders}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isPdfColorBorders}
                onChange={handleChangePdfColorBorders}
              />
            }
            label="PDF Color Borders"
            title={SETTINGS_HELP_TEXT.pdfColorBorders}
          />
        </TouchHelp>
        <TouchHelp
          label="Show StartZones/Glyphs on last level"
          text={SETTINGS_HELP_TEXT.pdfOverlay}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfOverlayLayer}
                onChange={handleChangeShowPdfOverlayLayer}
              />
            }
            label="Show StartZones/Glyphs on last level"
            title={SETTINGS_HELP_TEXT.pdfOverlay}
          />
        </TouchHelp>
        <TouchHelp
          label="Show ladder overlay"
          text={SETTINGS_HELP_TEXT.pdfLadderOverlay}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfLadderOverlay}
                onChange={(event) =>
                  toggleIsShowPdfLadderOverlay(event.target.checked)
                }
              />
            }
            label="Show ladder overlay"
            title={SETTINGS_HELP_TEXT.pdfLadderOverlay}
          />
        </TouchHelp>
        <TouchHelp
          label="Show StartZones/Glyphs on placed level"
          text={SETTINGS_HELP_TEXT.pdfPlacedOverlay}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfOverlayOnPlacedLevel}
                onChange={handleChangeShowPdfOverlayOnPlacedLevel}
              />
            }
            label="Show StartZones/Glyphs on placed level"
            title={SETTINGS_HELP_TEXT.pdfPlacedOverlay}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Grid Lines over Sublevels"
          text={SETTINGS_HELP_TEXT.pdfGridLines}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfGridLinesOverSublevels}
                onChange={handleChangeShowPdfGridLinesOverSublevels}
              />
            }
            label="Show Grid Lines over Sublevels"
            title={SETTINGS_HELP_TEXT.pdfGridLines}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Level Logo"
          text={SETTINGS_HELP_TEXT.pdfLevelLogo}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfLevelLogo}
                onChange={handleChangeShowPdfLevelLogo}
              />
            }
            label="Show Level Logo"
            title={SETTINGS_HELP_TEXT.pdfLevelLogo}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Tile Letters"
          text={SETTINGS_HELP_TEXT.pdfTileLetters}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfTileLetters}
                onChange={handleChangeShowPdfTileLetters}
              />
            }
            label="Show Tile Letters"
            title={SETTINGS_HELP_TEXT.pdfTileLetters}
          />
        </TouchHelp>
        <TouchHelp label="Show Buried-Tile Marks" text={BURIED_MARKS_TOOLTIP}>
          <SimpleTooltip title={BURIED_MARKS_TOOLTIP} describeChild>
            <ControlLabel
              control={
                <Switch
                  size="sm"
                  checked={isShowPdfBuriedMarks}
                  onChange={handleChangeShowPdfBuriedMarks}
                  aria-label={`Show Buried-Tile Marks. ${BURIED_MARKS_TOOLTIP}`}
                />
              }
              label="Show Buried-Tile Marks"
              title={SETTINGS_HELP_TEXT.pdfBuriedMarks}
            />
          </SimpleTooltip>
        </TouchHelp>
        <TouchHelp
          label="Include piece key in SVG and PDF"
          text={SETTINGS_HELP_TEXT.pieceKey}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShowPdfPieceLegend}
                onChange={(event) =>
                  toggleIsShowPdfPieceLegend(event.target.checked)
                }
              />
            }
            label="Include piece key in SVG and PDF"
            title={SETTINGS_HELP_TEXT.pieceKey}
          />
        </TouchHelp>
      </div>
    </fieldset>
  )
}

const ExportPaddingSetting = () => {
  const padding = useBoundStore((s) => s.exportPaddingHexes)
  const setPadding = useBoundStore((s) => s.setExportPaddingHexes)
  return (
    <SelectField
      label="Padding (hexes)"
      size="sm"
      value={String(padding)}
      onValueChange={(value) => setPadding(Number(value))}
      options={[0, 1, 2, 3].map((value) => ({
        value: String(value),
        label: String(value),
      }))}
    />
  )
}

const SVGPreferencesSwitchForm = () => {
  const is2DOverlayLevelEnabled = useBoundStore(
    (s) => s.is2DOverlayLevelEnabled,
  )
  const toggleIs2DOverlayLevelEnabled = useBoundStore(
    (s) => s.toggleIs2DOverlayLevelEnabled,
  )
  const isShow2DExportLevelLogo = useBoundStore(
    (s) => s.isShow2DExportLevelLogo,
  )
  const toggleIsShow2DExportLevelLogo = useBoundStore(
    (s) => s.toggleIsShow2DExportLevelLogo,
  )
  const isShow2DExportLevelLogoLiveText = useBoundStore(
    (s) => s.isShow2DExportLevelLogoLiveText,
  )
  const toggleIsShow2DExportLevelLogoLiveText = useBoundStore(
    (s) => s.toggleIsShow2DExportLevelLogoLiveText,
  )
  const isShow2DExportTileLetters = useBoundStore(
    (s) => s.isShow2DExportTileLetters,
  )
  const toggleIsShow2DExportTileLetters = useBoundStore(
    (s) => s.toggleIsShow2DExportTileLetters,
  )
  const isShow2DExportBuriedMarks = useBoundStore(
    (s) => s.isShow2DExportBuriedMarks,
  )
  const toggleIsShow2DExportBuriedMarks = useBoundStore(
    (s) => s.toggleIsShow2DExportBuriedMarks,
  )
  const handleChangeis2DOverlayLevelEnabled = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIs2DOverlayLevelEnabled(event.target.checked)
  }
  const handleChangeShow2DExportLevelLogo = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShow2DExportLevelLogo(event.target.checked)
  }
  const handleChangeShow2DExportLevelLogoLiveText = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShow2DExportLevelLogoLiveText(event.target.checked)
  }
  const handleChangeShow2DExportTileLetters = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShow2DExportTileLetters(event.target.checked)
  }
  const handleChangeShow2DExportBuriedMarks = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShow2DExportBuriedMarks(event.target.checked)
  }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="sr-only">2D/SVG options:</legend>
      <div className="flex flex-col">
        <ExportPaddingSetting />
        <TouchHelp
          label="Show Overlay Level"
          text={SETTINGS_HELP_TEXT.svgOverlay}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={is2DOverlayLevelEnabled}
                onChange={handleChangeis2DOverlayLevelEnabled}
              />
            }
            label="Show Overlay Level"
            title={SETTINGS_HELP_TEXT.svgOverlay}
          />
        </TouchHelp>
        <TouchHelp
          label="Add Level Logo to SVG Exports"
          text={SETTINGS_HELP_TEXT.svgLevelLogo}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShow2DExportLevelLogo}
                onChange={handleChangeShow2DExportLevelLogo}
              />
            }
            label="Add Level Logo to SVG Exports"
            title={SETTINGS_HELP_TEXT.svgLevelLogo}
          />
        </TouchHelp>
        <TouchHelp
          label="Level logo as live Proxima Nova text (for designers who have the font)"
          text={SETTINGS_HELP_TEXT.svgLiveText}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShow2DExportLevelLogoLiveText}
                onChange={handleChangeShow2DExportLevelLogoLiveText}
              />
            }
            label="Level logo as live Proxima Nova text (for designers who have the font)"
            title={SETTINGS_HELP_TEXT.svgLiveText}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Tile Letters"
          text={SETTINGS_HELP_TEXT.svgTileLetters}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShow2DExportTileLetters}
                onChange={handleChangeShow2DExportTileLetters}
              />
            }
            label="Show Tile Letters"
            title={SETTINGS_HELP_TEXT.svgTileLetters}
          />
        </TouchHelp>
        <TouchHelp
          label="Show Buried-Tile Marks"
          text={SETTINGS_HELP_TEXT.svgBuriedMarks}
        >
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isShow2DExportBuriedMarks}
                onChange={handleChangeShow2DExportBuriedMarks}
              />
            }
            label="Show Buried-Tile Marks"
            title={SETTINGS_HELP_TEXT.svgBuriedMarks}
          />
        </TouchHelp>
        <p className="-mt-1 mb-2 ml-10 text-muted-foreground text-xs">
          * = the top of this tile will be covered. † = its sides will be
          covered. Both = fully hidden, so any piece of the same size and kind
          (solid for solid, fluid for fluid) works.
        </p>
      </div>
    </fieldset>
  )
}

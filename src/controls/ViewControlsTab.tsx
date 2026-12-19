import { Button } from '@/components/ui/button'
import { Checkbox, ControlLabel, Switch } from '@/components/ui/checkbox'
import { Collapse, Spinner } from '@/components/ui/misc'
import { SelectField } from '@/components/ui/select'
import { SimpleTooltip } from '@/components/ui/tooltip'
import type { CameraControls } from '@react-three/drei'
import { useImportantSnackbar } from '@/utils/snackbar'
import React from 'react'
import {
  FcCollect,
  FcLock,
  FcOldTimeCamera,
  FcSettings,
  FcSwitchCamera,
  FcSynchronize,
  FcTodoList,
  FcUnlock,
} from 'react-icons/fc'
import { MdExpandLess, MdExpandMore } from 'react-icons/md'
import type { Group, Object3DEventMap } from 'three'
import useEvent from '../hooks/useEvent'
import HotkeysDialog from '../layout/HotkeysDialog'
import { DIALOGS } from '../layout/dialogNames'
import { isLookSettingsAvailable } from '../layout/lookSettingsVisibility'
import type { GraphicsTier } from '../local-storage/settings'
import useBoundStore from '../store/store'
import { zoomToMap } from '../utils/camera-utils'
import { EVENTS } from '../utils/constants'
import {
  PDF_FORMAT_DESCRIPTIONS,
  PDF_FORMAT_LABELS,
  PDF_RENDER_FORMATS,
} from '../utils/constants'
import { getBoardHexesRectangularMapDimensions } from '../utils/map-utils'
import {
  type PictureCaptureOptions,
  resolvePictureCaptureOptions,
} from '../world/camera/pictureCaptureOptions'
import { captureWithOptionalHighQuality } from '../world/camera/pictureQuality'
import { ControlTabsListItemButton } from './ControlTabsListItemButton'
import { HotkeyText } from './HotKeyText'
import { useHotkeyConfig } from './useHotkeyConfig'
import { getViewMode } from './viewMode'

const GENERIC_PIECE_COLORS_TOOLTIP =
  'Cap colors also drive SVG/PDF; 2D sub-level shades are derived automatically. Side colors affect only 3D.'
const BURIED_MARKS_TOOLTIP =
  '* = the top of this tile will be covered. † = its sides will be covered. Both = fully hidden, so any piece of the same size and kind (solid for solid, fluid for fluid) works.'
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

export default function ViewControlsTab({
  cameraControlsRef,
  mapGroupRef,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  mapGroupRef: React.RefObject<Group<Object3DEventMap>>
}) {
  // const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const { enqueueSnackbar, enqueueImportantSnackbar } = useImportantSnackbar()
  const { publish } = useEvent()
  const resetSettings = useBoundStore((s) => s.resetSettings)
  const isCamerDisabled = useBoundStore((s) => s.isCameraDisabled)
  const toggleIsCameraDisabled = useBoundStore((s) => s.toggleIsCameraDisabled)
  const toggleIsOrthoCam = useBoundStore((s) => s.toggleIsOrthoCam)
  const isOrthoCam = useBoundStore((s) => s.isOrthoCam)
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
  const [isHotkeysDialogOpen, setIsHotkeysDialogOpen] = React.useState(false)
  const currentDialog = useBoundStore((s) => s.currentDialog)
  const toggleCurrentDialog = useBoundStore((s) => s.toggleCurrentDialog)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const { hotkeyLookup } = useHotkeyConfig()
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const is2DOpen = useBoundStore((s) => s.is2DOpen) && !isPdfOpen
  const is3DOpen = getViewMode(is2DOpen, isPdfOpen) === '3d'
  const { width, length } = getBoardHexesRectangularMapDimensions(boardHexes)
  // const onClickDisableCamera = (e: any) => {
  //   const targetId = e?.nativeEvent?.target?.id ?? ''
  //   const classList = Array.from(e?.nativeEvent?.target?.classList ?? [])
  //   if (targetId === id1 || targetId === id2 || classList.includes("MuiFab-primary")) {
  //     toggleIsCameraDisabled(!isCamerDisabled)
  //   }
  //   setOpen(false)
  // }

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
    } else if (!is3DOpen) {
      clearTimeout(takePictureTimeout.current)
      takePictureTimeout.current = undefined
      toggleIsTakingPicture(false)
      setPictureCaptureOptions(null)
    }
  }, [
    is3DOpen,
    isTakingPicture,
    setPictureCaptureOptions,
    toggleIsTakingPicture,
  ])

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

  const id1 = 'camera-unlock-icon'
  const id2 = 'camera-lock-icon'
  const resetCamera = () => {
    cameraControlsRef?.current?.reset(true)
  }
  const handleToggleOrthoCam = () => {
    toggleIsOrthoCam(!isOrthoCam)
  }
  const handleResetSettings = () => {
    resetSettings()
    enqueueSnackbar('Settings reset to defaults', { variant: 'success' })
  }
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
          const { is2DOpen: show2D, isPdfOpen: showPdf } =
            useBoundStore.getState()
          return !show2D && !showPdf && publish(EVENTS.savePng)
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
          enqueueImportantSnackbar('Could not capture the map picture', {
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
    <div className="h-full w-full" role="presentation">
      <div
        style={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 0,
        }}
      >
        <div className="py-2">
          <ControlTabsListItemButton
            title="View and edit keyboard shortcuts"
            primary="Hotkeys"
            onClick={() => setIsHotkeysDialogOpen(true)}
            icon={<FcSettings />}
          />
          <ControlTabsListItemButton
            title="View set combinations that can build this map"
            primary="Sets to build this map"
            onClick={() =>
              toggleCurrentDialog(
                currentDialog === DIALOGS.setsToBuildMap
                  ? ''
                  : DIALOGS.setsToBuildMap,
              )
            }
            icon={<FcTodoList />}
          />
        </div>
        {is3DOpen && (
          <div className="py-2">
            {/* Center map in camera view */}
            <ControlTabsListItemButton
              title="Center the camera on entire map"
              primary="Zoom to map"
              onClick={() =>
                zoomToMap(mapGroupRef, cameraControlsRef, width, length)
              }
              icon={<FcCollect />}
              endIcon={<HotkeyText text={hotkeyLookup.zoomToMap} />}
            />

            {/* Lock Camera Controls */}
            <ControlTabsListItemButton
              title={
                isCamerDisabled
                  ? 'Unlock camera controls'
                  : 'Lock camera controls'
              }
              primary={isCamerDisabled ? 'Unlock camera' : 'Lock camera'}
              onClick={() => toggleIsCameraDisabled(!isCamerDisabled)}
              icon={
                isCamerDisabled ? <FcUnlock id={id2} /> : <FcLock id={id1} />
              }
              endIcon={
                <HotkeyText text={hotkeyLookup.handleToggleIsCameraDisabled} />
              }
            />

            {/* Reset camera defaults */}
            <ControlTabsListItemButton
              title={'Reset camera defaults'}
              primary="Reset camera"
              onClick={resetCamera}
              icon={<FcSynchronize />}
            />

            {/* Switch camera orthographic/perspective */}
            <ControlTabsListItemButton
              title={
                isOrthoCam
                  ? 'Switch to perspective camera'
                  : 'Switch to orthographic camera'
              }
              primary={
                isOrthoCam
                  ? 'Use perspective camera'
                  : 'Use orthographic camera'
              }
              onClick={handleToggleOrthoCam}
              icon={<FcSwitchCamera />}
              endIcon={
                <HotkeyText text={hotkeyLookup.handleToggleIsOrthoCam} />
              }
            />

            {/* Take map picture */}
            <ControlTabsListItemButton
              title="Open picture capture options"
              primary="Take map picture"
              onClick={() =>
                setIsTakingPictureOptionsOpen(!isTakingPictureOptionsOpen)
              }
              icon={<FcOldTimeCamera />}
              endIcon={
                isTakingPictureOptionsOpen ? <MdExpandLess /> : <MdExpandMore />
              }
            />
            <Collapse open={isTakingPictureOptionsOpen}>
              <div>
                <div className="flex flex-col px-4 py-1">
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
                              transparentPictureBackground:
                                event.target.checked,
                            })
                          }
                        />
                      }
                      label="Transparent background by default"
                    />
                  </SimpleTooltip>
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
                </div>
                <ControlTabsListItemButton
                  title={PICTURE_CAPTURE_TOOLTIP_COPY.take}
                  primary="Take picture"
                  onClick={() => handleTakeAMapPicture()}
                  icon={<FcOldTimeCamera />}
                  disabled={isTakingPicture}
                />
                <ControlTabsListItemButton
                  title={PICTURE_CAPTURE_TOOLTIP_COPY.transparent}
                  primary="With transparent background"
                  onClick={() =>
                    handleTakeAMapPicture({ transparentBackground: true })
                  }
                  icon={<FcOldTimeCamera />}
                  disabled={isTakingPicture}
                />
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
                      onClick={() =>
                        handleTakeAMapPicture({ highQuality: true })
                      }
                      icon={<FcOldTimeCamera />}
                      disabled={
                        isTakingPicture || isHighQualityCaptureUnavailable
                      }
                    />
                  </span>
                </SimpleTooltip>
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
                      title={
                        PICTURE_CAPTURE_TOOLTIP_COPY.transparentAndHighQuality
                      }
                      primary="With transparent background and High Quality graphics"
                      onClick={() =>
                        handleTakeAMapPicture({
                          transparentBackground: true,
                          highQuality: true,
                        })
                      }
                      icon={<FcOldTimeCamera />}
                      disabled={
                        isTakingPicture || isHighQualityCaptureUnavailable
                      }
                    />
                  </span>
                </SimpleTooltip>
              </div>
            </Collapse>
          </div>
        )}
      </div>
      <HotkeysDialog
        open={isHotkeysDialogOpen}
        onClose={() => setIsHotkeysDialogOpen(false)}
      />
      <div className="flex flex-col gap-2">
        {is3DOpen && <ViewPreferencesSwitchForm />}
        {isPdfOpen && <PdfPreferencesSwitchForm />}
        {is2DOpen && <SVGPreferencesSwitchForm />}
        <GeneralContentSettings />
        <GenericTerrainColorsForm />
        <Button
          onClick={handleResetSettings}
          size="sm"
          title="Restore default settings"
          variant="outline"
        >
          Reset settings
        </Button>
      </div>
    </div>
  )
}

const GeneralContentSettings = () => {
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )

  return (
    <SimpleTooltip
      title="Show community custom (VC) units and content."
      describeChild
    >
      <ControlLabel
        control={
          <Switch
            checked={includeVCContent}
            onChange={(event) => toggleIncludeVCContent(event.target.checked)}
            aria-label="Include VC unit/terrain data"
            size="sm"
          />
        }
        label="Include VC unit/terrain data"
      />
    </SimpleTooltip>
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
  )
}

const ViewPreferencesSwitchForm = () => {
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
  const isShowLightControls = useBoundStore((s) => s.isShowLightControls)
  const toggleIsShowLightControls = useBoundStore(
    (s) => s.toggleIsShowLightControls,
  )
  const resetLightPositions = useBoundStore((s) => s.resetLightPositions)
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
  const handleChangeHideTableTop = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsHideTableTop(event.target.checked)
  }
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const toggleUseLegacyStartZones = useBoundStore(
    (s) => s.toggleUseLegacyStartZones,
  )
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
  const handleChangeUseLegacyStartZones = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleUseLegacyStartZones(event.target.checked)
  }
  const handleChangeShowStartZones = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleIsShowStartZones(event.target.checked)
  }
  const showStartZonesTooltip =
    'Hides start zones in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.'
  const showGlyphsTooltip =
    'Hides glyphs in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.'
  const showObjectiveMarkersTooltip =
    'Hides objective markers in the 3D view only. 2D and PDF exports are not affected. Turns back on every time you open the app.'
  // const isFrameloopDemand = useBoundStore((s) => s.isFrameloopDemand)
  // const toggleIsFrameloopDemand = useBoundStore((s) => s.toggleIsFrameloopDemand)
  // const handleChangeFrameloopDemand = (event: React.ChangeEvent<HTMLInputElement>) => {
  //   toggleIsFrameloopDemand(event.target.checked)
  // }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="p-0 text-muted-foreground">3D View options:</legend>
      <div className="flex flex-col">
        <div className="flex flex-col gap-1">
          <SimpleTooltip title="Low uses the classic look with no textures. Medium uses diffuse textures. High adds PBR normal and ORM maps, enables lights and shadows, and uses alternate cap images.">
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
          {showLookSettings && (
            <Button
              onClick={() => setIsLookSettingsDialogOpen(true)}
              size="sm"
              className="uppercase"
              title="Adjust scene lighting, tone mapping, shine, and colors"
            >
              <FcSettings />
              3D look...
            </Button>
          )}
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
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isTopOutlinedInterlockHexes}
              onChange={handleChangeShowOutlinedInterlockHexes}
              title="Enable/disable a black border around the top of land pieces, to help distinguish them from eachother"
            />
          }
          title="Enable/disable a black border around the top of land pieces, to help distinguish them from eachother"
          label="Show piece outlines"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isLightsAndShadowsRender}
              onChange={handleChangeLightsAndRender}
            />
          }
          title="Enable/disable lights and shadows in the 3D view"
          label="Render Lights and Shadows"
        />

        {isLightsAndShadowsRender && (
          <div className="flex items-center">
            <ControlLabel
              control={
                <Switch
                  size="sm"
                  checked={isShowLightControls}
                  onChange={(event) =>
                    toggleIsShowLightControls(event.target.checked)
                  }
                />
              }
              title="Show/hide the handles used to reposition lights"
              label="Show Light Controls"
            />
            <Button
              size="sm"
              className="uppercase"
              onClick={resetLightPositions}
            >
              Reset lights
            </Button>
          </div>
        )}

        {isLightsAndShadowsRender && (
          <ControlLabel
            control={
              <Switch
                size="sm"
                checked={isHideTableTop}
                onChange={handleChangeHideTableTop}
              />
            }
            title="Show/hide the table plane in 3D view, only available when lights and shadows are enabled"
            label="Hide TableTop"
          />
        )}
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isDisplayCapHeights}
              onChange={handleChangeDisplayCapHeights}
            />
          }
          title="Show/hide each hex's height, if a unit can be on that hex"
          label="Display Hex Heights"
        />
        {/* <ControlLabel
          control={<Switch checked={isFrameloopDemand} onChange={handleChangeFrameloopDemand} />}
          label="Frameloop Demand"
        /> */}
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={useLegacyStartZones}
              onChange={handleChangeUseLegacyStartZones}
            />
          }
          label="Use Legacy Start Zones"
          title="Enable/disable rendering start zones as circles and with classic colors"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowStartZones}
              onChange={handleChangeShowStartZones}
              title={showStartZonesTooltip}
            />
          }
          label="Show Start Zones"
          title={showStartZonesTooltip}
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowGlyphs}
              onChange={(event) => toggleIsShowGlyphs(event.target.checked)}
              title={showGlyphsTooltip}
            />
          }
          label="Show Glyphs"
          title={showGlyphsTooltip}
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowObjectiveMarkers}
              onChange={(event) =>
                toggleIsShowObjectiveMarkers(event.target.checked)
              }
              title={showObjectiveMarkersTooltip}
            />
          }
          label="Show Objective Markers"
          title={showObjectiveMarkersTooltip}
        />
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
          title="Move glyphs, objective markers and start zones with the land below them after land changes."
        />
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
          title="Turns objective marker numbers to face the camera in 3D. 2D and PDF exports are not affected."
        />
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
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const toggleUseLegacyStartZones = useBoundStore(
    (s) => s.toggleUseLegacyStartZones,
  )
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
  const handleChangeUseLegacyStartZones = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleUseLegacyStartZones(event.target.checked)
  }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="p-0 text-muted-foreground">PDF options:</legend>
      <div className="flex flex-col">
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPDFInventory}
              onChange={handleChangeShowPDFInventory}
            />
          }
          label="PDF piece inventory"
          title="Enable/disable a piece inventory on the PDF build instructions"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isPdfColorBorders}
              onChange={handleChangePdfColorBorders}
            />
          }
          label="PDF Color Borders"
          title="Enable/disable hex-count based color borders for land tiles in PDF output"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPdfOverlayLayer}
              onChange={handleChangeShowPdfOverlayLayer}
            />
          }
          label="Show StartZones/Glyphs on last level"
          title="Enable/disable a final level for start zones and glyphs"
        />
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
          title="Add level(s) to the PDF showing how many ladders are in each ladder stack"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPdfOverlayOnPlacedLevel}
              onChange={handleChangeShowPdfOverlayOnPlacedLevel}
            />
          }
          label="Show StartZones/Glyphs on placed level"
          title="Enable/disable rendering start zones and glyphs on their placed map levels in PDF"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPdfGridLinesOverSublevels}
              onChange={handleChangeShowPdfGridLinesOverSublevels}
            />
          }
          label="Show Grid Lines over Sublevels"
          title="Enable/disable rendering the grid lines on top of sublevel pieces in PDF"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPdfLevelLogo}
              onChange={handleChangeShowPdfLevelLogo}
            />
          }
          label="Show Level Logo"
          title="Enable/disable the illustrated level plaque above each level in PDF, when disabled a plain text label is used instead"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShowPdfTileLetters}
              onChange={handleChangeShowPdfTileLetters}
            />
          }
          label="Show Tile Letters"
          title="Enable/disable terrain tile letters on current-level land in PDF output"
        />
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
            title="Mark land tiles whose tops or sides will be covered in PDF output"
          />
        </SimpleTooltip>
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
          title="Add an official-style key of the pieces used in the map to SVG and PDF exports"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={useLegacyStartZones}
              onChange={handleChangeUseLegacyStartZones}
            />
          }
          label="Use Legacy Start Zones"
          title="Enable/disable rendering start zones as circles and with classic colors"
        />
        <div title={PDF_FORMAT_DESCRIPTIONS[pdfRenderFormat]} className="mt-2">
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
      </div>
    </fieldset>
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
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const toggleUseLegacyStartZones = useBoundStore(
    (s) => s.toggleUseLegacyStartZones,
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
  const handleChangeUseLegacyStartZones = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    toggleUseLegacyStartZones(event.target.checked)
  }

  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="p-0 text-muted-foreground">2D/SVG options:</legend>
      <div className="flex flex-col">
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={is2DOverlayLevelEnabled}
              onChange={handleChangeis2DOverlayLevelEnabled}
            />
          }
          label="Show Overlay Level"
          title="Enable/disable an overlay level of the map with startzones, objectives, and glyphs (they will not be shown on their placed levels)"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShow2DExportLevelLogo}
              onChange={handleChangeShow2DExportLevelLogo}
            />
          }
          label="Add Level Logo to SVG Exports"
          title="Enable/disable the illustrated level plaque added above the map when downloading SVGs (it is never shown in the 2D view itself)"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShow2DExportLevelLogoLiveText}
              onChange={handleChangeShow2DExportLevelLogoLiveText}
            />
          }
          label="Level logo as live Proxima Nova text (for designers who have the font)"
          title="For designers with Proxima Nova installed. In Illustrator, select all, then Type > Create Outlines and Object > Expand Appearance, so the logo scales cleanly."
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShow2DExportTileLetters}
              onChange={handleChangeShow2DExportTileLetters}
            />
          }
          label="Show Tile Letters"
          title="Enable/disable terrain tile letters on current-level land in SVG output"
        />
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={isShow2DExportBuriedMarks}
              onChange={handleChangeShow2DExportBuriedMarks}
            />
          }
          label="Show Buried-Tile Marks"
          title="Mark land tiles whose tops or sides will be covered in SVG output"
        />
        <p className="-mt-1 mb-2 ml-10 text-muted-foreground text-xs">
          * = the top of this tile will be covered. † = its sides will be
          covered. Both = fully hidden, so any piece of the same size and kind
          (solid for solid, fluid for fluid) works.
        </p>
        <ControlLabel
          control={
            <Switch
              size="sm"
              checked={useLegacyStartZones}
              onChange={handleChangeUseLegacyStartZones}
            />
          }
          label="Use Legacy Start Zones"
          title="Enable/disable rendering start zones as circles and with classic colors"
        />
      </div>
    </fieldset>
  )
}

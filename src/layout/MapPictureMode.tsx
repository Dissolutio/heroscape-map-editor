import { Button, ButtonGroup, IconButton } from '@/components/ui/button'
import { Checkbox, ControlLabel, Switch } from '@/components/ui/checkbox'
import { SelectField } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import type { CameraControls } from '@react-three/drei'
import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import {
  MdAdd,
  MdClose,
  MdCrop,
  MdDownload,
  MdFitScreen,
  MdRemove,
  MdShare,
  MdTune,
} from 'react-icons/md'
import { TbAngle, TbCameraBolt, TbCopy } from 'react-icons/tb'
import { useSnackbar } from 'notistack'
import {
  LIGHTING_PRESET_OPTIONS,
  LIGHTING_PRESETS,
} from '../data/lightingPresets'
import { CAMERA_FOV_RANGE } from '../data/cameraLens'
import type { useApplyHotkeys } from '../controls/useApplyHotkeys'
import useBoundStore from '../store/store'
import { getTopViewLevel } from '../utils/map-utils'
import {
  getMapPictureFilename,
  resolveMapPictureFormat,
} from './mapPictureFile'

const PICTURE_ANGLES = [
  { name: 'Above', polar: 0.08 },
  { name: 'Tilted', polar: Math.PI / 4 },
  { name: 'Low', polar: 1.25 },
] as const

async function pictureBlob(
  picture: string,
  format: 'jpg' | 'png',
): Promise<Blob> {
  if (format === 'png') {
    const response = await fetch(picture)
    return response.blob()
  }

  const image = new Image()
  image.src = picture
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create a download canvas')
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not encode the map picture'))
      },
      'image/jpeg',
      0.92,
    )
  })
}

function picturePngBlob(picture: string) {
  const base64 = picture.slice(picture.indexOf(',') + 1)
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new Blob([bytes], { type: 'image/png' })
}

function downloadPicture(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = filename
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PictureLevel({
  actions,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  const level = useBoundStore((s) => s.viewingLevel)
  const maxLevel = useBoundStore((s) =>
    getTopViewLevel(s.boardPieces, s.boardHexes, s.hexMap.objectiveMarkers),
  )
  if (maxLevel === 0) return null
  return (
    <fieldset className="picture-mode-level" data-below-top={level < maxLevel}>
      <legend className="sr-only">Viewing level</legend>
      <IconButton
        aria-label="Level Down"
        title="View one level down"
        disabled={!actions.canDecrementViewingLevel}
        onClick={actions.decrementViewingLevel}
      >
        <MdRemove />
      </IconButton>
      <output aria-label="Viewing level">
        Level {level} of {maxLevel}
      </output>
      <IconButton
        aria-label="Level Up"
        title="View one level up"
        disabled={!actions.canIncrementViewingLevel}
        onClick={actions.incrementViewingLevel}
      >
        <MdAdd />
      </IconButton>
    </fieldset>
  )
}

export default function MapPictureMode({
  step,
  picture,
  mapName,
  isTouch,
  leftHanded,
  useAsMapPicture,
  onUseAsMapPictureChange,
  cameraControlsRef,
  onTakePicture,
  onFitMap,
  levelActions,
  onClose,
  onRetake,
  onDone,
  onCrop,
  onHighQualityChange,
}: {
  step: 'framing' | 'review'
  picture: string
  mapName: string
  isTouch: boolean
  leftHanded: boolean
  useAsMapPicture: boolean
  onUseAsMapPictureChange: (use: boolean) => void
  cameraControlsRef: RefObject<CameraControls>
  onTakePicture: () => void
  onFitMap: () => void
  levelActions: ReturnType<typeof useApplyHotkeys>
  onClose: () => void
  onRetake: () => void
  onDone: () => void
  onCrop: () => void
  onHighQualityChange: (enabled: boolean) => void
}) {
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [selectedAngle, setSelectedAngle] = useState<number | null>(null)
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg')
  const [copyMessage, setCopyMessage] = useState('')
  const { enqueueSnackbar } = useSnackbar()
  const pictureCaptureOptions = useBoundStore((s) => s.pictureCaptureOptions)
  const setPictureCaptureOptions = useBoundStore(
    (s) => s.setPictureCaptureOptions,
  )
  const lookSettings = useBoundStore((s) => s.lookSettings)
  const setLookSettings = useBoundStore((s) => s.setLookSettings)
  const isOrthoCam = useBoundStore((s) => s.isOrthoCam)
  const toggleIsOrthoCam = useBoundStore((s) => s.toggleIsOrthoCam)
  const cameraFov = useBoundStore((s) => s.cameraFov)
  const currentCameraFov = useBoundStore((s) => s.currentCameraFov)
  const isAutomaticCameraFov = useBoundStore((s) => s.isAutomaticCameraFov)
  const setCameraFov = useBoundStore((s) => s.setCameraFov)
  const setAutomaticCameraFov = useBoundStore((s) => s.setAutomaticCameraFov)
  const useHighQualityForPicture = useBoundStore(
    (s) => s.useHighQualityForPicture,
  )
  const toggleUseHighQualityForPicture = useBoundStore(
    (s) => s.toggleUseHighQualityForPicture,
  )
  const textureLoadStatus = useBoundStore((s) => s.textureLoadStatus)
  const lights = useBoundStore((s) => s.isLightsAndShadowsRender)
  const toggleLights = useBoundStore((s) => s.toggleIsLightsAndShadowsRender)
  const isHighQualityUnavailable =
    textureLoadStatus === 'loading' ||
    textureLoadStatus === 'fallback' ||
    textureLoadStatus === 'error'
  const transparent =
    pictureCaptureOptions?.transparentBackground ??
    lookSettings.transparentPictureBackground
  const highQuality =
    pictureCaptureOptions?.highQuality ?? useHighQualityForPicture
  const fov = isAutomaticCameraFov ? currentCameraFov : cameraFov
  const downloadFormat = resolveMapPictureFormat(transparent, format)
  const canCopy =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard?.write) &&
    typeof ClipboardItem !== 'undefined'
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    if (!isTouch || typeof navigator === 'undefined') {
      setCanShare(false)
      return
    }
    try {
      const file = new File([], 'map.png', { type: 'image/png' })
      setCanShare(
        typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] }),
      )
    } catch {
      setCanShare(false)
    }
  }, [isTouch])

  useEffect(() => {
    if (
      step !== 'framing' ||
      !highQuality ||
      (textureLoadStatus !== 'fallback' && textureLoadStatus !== 'error')
    ) {
      return
    }
    toggleUseHighQualityForPicture(false)
    setPictureCaptureOptions({
      transparentBackground: transparent,
      highQuality: false,
    })
    onHighQualityChange(false)
    enqueueSnackbar(
      'High-quality textures could not be loaded. The picture will use the current graphics quality.',
      { variant: 'warning' },
    )
  }, [
    enqueueSnackbar,
    highQuality,
    onHighQualityChange,
    setPictureCaptureOptions,
    step,
    textureLoadStatus,
    toggleUseHighQualityForPicture,
    transparent,
  ])

  const changeTransparent = (enabled: boolean) => {
    setLookSettings({ transparentPictureBackground: enabled })
    setPictureCaptureOptions({
      transparentBackground: enabled,
      highQuality,
    })
  }

  const changeLightingPreset = (preset: string) => {
    if (
      preset === 'custom' ||
      !Object.prototype.hasOwnProperty.call(LIGHTING_PRESETS, preset)
    )
      return
    const selected = LIGHTING_PRESETS[preset as keyof typeof LIGHTING_PRESETS]
    setLookSettings({
      lightingPreset: preset as keyof typeof LIGHTING_PRESETS,
      ...selected,
    })
  }

  const changeAngle = (index: number) => {
    const controls = cameraControlsRef.current
    if (!controls) return
    const angle = PICTURE_ANGLES[index]
    controls.rotateTo(controls.azimuthAngle, angle.polar, true)
    setSelectedAngle(index)
  }

  const stepAngle = () => {
    const controls = cameraControlsRef.current
    if (!controls) return
    const closestAngle =
      selectedAngle ??
      PICTURE_ANGLES.reduce(
        (closest, angle, index) =>
          Math.abs(angle.polar - controls.polarAngle) <
          Math.abs(PICTURE_ANGLES[closest].polar - controls.polarAngle)
            ? index
            : closest,
        0,
      )
    changeAngle((closestAngle + 1) % PICTURE_ANGLES.length)
  }

  const copyPicture = async () => {
    setCopyMessage('')
    try {
      const item = new ClipboardItem({
        'image/png': fetch(picture).then((response) => response.blob()),
      })
      await navigator.clipboard.write([item])
      setCopyMessage('Picture copied.')
    } catch {
      setCopyMessage('Could not copy the picture.')
    }
  }

  const sharePicture = () => {
    try {
      const file = new File(
        [picturePngBlob(picture)],
        getMapPictureFilename(mapName, 'png'),
        { type: 'image/png' },
      )
      if (!navigator.canShare?.({ files: [file] })) {
        throw new Error('File sharing is unavailable')
      }
      void navigator.share({ files: [file] }).catch((error: unknown) => {
        // Closing the share menu is no failure
        if (error instanceof DOMException && error.name === 'AbortError') return
        enqueueSnackbar('Could not share the map picture', { variant: 'error' })
      })
    } catch {
      enqueueSnackbar('Could not share the map picture', { variant: 'error' })
    }
  }

  const savePicture = async () => {
    try {
      const blob = await pictureBlob(picture, downloadFormat)
      downloadPicture(blob, getMapPictureFilename(mapName, downloadFormat))
    } catch (error) {
      console.error('Could not download the map picture', error)
      enqueueSnackbar('Could not download the map picture', {
        variant: 'error',
      })
    }
  }

  const changeHighQuality = (enabled: boolean) => {
    toggleUseHighQualityForPicture(enabled)
    setPictureCaptureOptions({
      transparentBackground: transparent,
      highQuality: enabled,
    })
    onHighQualityChange(enabled)
  }

  if (step === 'review') {
    return (
      <section
        className="picture-review"
        aria-label="Review map picture"
        data-left-handed={leftHanded}
      >
        <IconButton
          aria-label="Close picture mode"
          className="picture-mode-close"
          title="Close picture mode"
          onClick={onClose}
        >
          <MdClose />
        </IconButton>
        <div className="picture-review-image">
          <img src={picture} alt="Rendered map" />
        </div>
        <aside className="picture-review-panel">
          <h1>Your picture</h1>
          <div className="picture-download-row">
            <Button variant="default" size="lg" onClick={savePicture}>
              <MdDownload />
              Download
            </Button>
            <SelectField
              aria-label="Download format"
              value={downloadFormat}
              onValueChange={setFormat}
              options={[
                { value: 'jpg', label: 'JPG', disabled: transparent },
                { value: 'png', label: 'PNG' },
              ]}
              disabled={transparent}
              size="sm"
              className="picture-format"
            />
          </div>
          {canCopy && (
            <Button variant="outline" onClick={copyPicture}>
              <TbCopy />
              Copy
            </Button>
          )}
          {canShare && (
            <Button variant="outline" onClick={sharePicture}>
              <MdShare />
              Share
            </Button>
          )}
          <div className="picture-review-pair">
            <Button variant="outline" onClick={onCrop}>
              <MdCrop />
              Crop
            </Button>
            <Button variant="outline" onClick={onRetake}>
              <TbCameraBolt />
              Retake
            </Button>
          </div>
          <ControlLabel
            className="picture-save-checkbox"
            label="Use as this map's picture"
            control={
              <Checkbox
                checked={useAsMapPicture}
                onChange={(event) =>
                  onUseAsMapPictureChange(event.target.checked)
                }
              />
            }
          />
          <Button variant="outline" size="lg" onClick={onDone}>
            Done
          </Button>
          <p className="picture-copy-message" aria-live="polite">
            {copyMessage}
          </p>
        </aside>
      </section>
    )
  }

  return (
    <section
      className="picture-framing"
      aria-label="Frame map picture"
      data-left-handed={leftHanded}
      data-options-open={optionsOpen}
    >
      <IconButton
        aria-label="Close picture mode"
        className="picture-mode-close"
        title="Close picture mode"
        onClick={onClose}
      >
        <MdClose />
      </IconButton>
      <PictureLevel actions={levelActions} />
      <div className="picture-mode-toolbar">
        <div className="picture-mode-angle-desktop">
          <ButtonGroup aria-label="Picture angle">
            {PICTURE_ANGLES.map(({ name }, index) => (
              <Button
                key={name}
                size="sm"
                variant={selectedAngle === index ? 'default' : 'plain'}
                aria-pressed={selectedAngle === index}
                onClick={() => changeAngle(index)}
              >
                {name}
              </Button>
            ))}
          </ButtonGroup>
        </div>
        <Button
          className="picture-mode-angle-phone"
          variant="plain-outline"
          aria-label={
            selectedAngle === null
              ? 'Angle'
              : `Angle: ${PICTURE_ANGLES[selectedAngle].name}`
          }
          onClick={stepAngle}
        >
          <TbAngle aria-hidden="true" />
          {selectedAngle === null
            ? 'Angle'
            : PICTURE_ANGLES[selectedAngle].name}
        </Button>
        <Button variant="plain-outline" onClick={onFitMap}>
          <MdFitScreen aria-hidden="true" />
          Fit map
        </Button>
        <div className="picture-mode-settings">
          <div className="picture-mode-camera-settings">
            <ControlLabel
              className="picture-setting-inline"
              label="Perspective"
              control={
                <Switch
                  size="sm"
                  checked={!isOrthoCam}
                  onChange={(event) => toggleIsOrthoCam(!event.target.checked)}
                />
              }
            />
            <div className="picture-lens-setting">
              <label htmlFor="picture-lens">Lens: {Math.round(fov)}°</label>
              <Slider
                id="picture-lens"
                aria-label="Lens"
                value={fov}
                min={CAMERA_FOV_RANGE.min}
                max={CAMERA_FOV_RANGE.max}
                step={CAMERA_FOV_RANGE.step}
                disabled={isOrthoCam}
                onValueChange={setCameraFov}
              />
            </div>
            <Button
              size="sm"
              variant={isAutomaticCameraFov ? 'default' : 'plain-outline'}
              aria-pressed={isAutomaticCameraFov}
              disabled={isOrthoCam}
              onClick={() => setAutomaticCameraFov(!isAutomaticCameraFov)}
            >
              Auto
            </Button>
            <ControlLabel
              className="picture-setting-inline"
              label="Transparent"
              control={
                <Switch
                  size="sm"
                  checked={transparent}
                  onChange={(event) => changeTransparent(event.target.checked)}
                />
              }
            />
            <ControlLabel
              className="picture-setting-inline"
              label={
                <>
                  High quality
                  {isHighQualityUnavailable && (
                    <span className="picture-quality-reason">
                      {textureLoadStatus === 'loading'
                        ? 'Textures are loading'
                        : 'Textures unavailable'}
                    </span>
                  )}
                </>
              }
              control={
                <Switch
                  size="sm"
                  checked={highQuality}
                  disabled={isHighQualityUnavailable}
                  onChange={(event) => changeHighQuality(event.target.checked)}
                />
              }
            />
          </div>
          <div className="picture-mode-light-settings">
            <ControlLabel
              className="picture-setting-inline"
              label="Lights and shadows"
              control={
                <Switch
                  size="sm"
                  checked={lights}
                  onChange={(event) => toggleLights(event.target.checked)}
                />
              }
            />
            <SelectField
              aria-label="Lighting preset"
              value={lookSettings.lightingPreset}
              onValueChange={changeLightingPreset}
              options={LIGHTING_PRESET_OPTIONS}
              size="sm"
            />
          </div>
        </div>
        <Button
          className="picture-mode-options"
          variant="plain-outline"
          aria-expanded={optionsOpen}
          onClick={() => setOptionsOpen(!optionsOpen)}
        >
          <MdTune aria-hidden="true" />
          Options
        </Button>
        <Button
          className="picture-mode-shutter"
          variant="default"
          size="lg"
          aria-label="Take picture"
          disabled={textureLoadStatus === 'loading'}
          onClick={onTakePicture}
        >
          <TbCameraBolt />
          <span>Take picture</span>
        </Button>
      </div>
    </section>
  )
}

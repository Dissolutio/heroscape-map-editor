import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { ReactCrop, type Crop, type PixelCrop } from 'react-image-crop'
import { MdCloudUpload } from 'react-icons/md'
import { useSnackbar } from 'notistack'
import 'react-image-crop/dist/ReactCrop.css'
import { canvasToMapPortrait } from '../utils/mapPortrait'
import useBoundStore, { saveMapPortraitWithoutUndo } from '../store/store'
import { notifyMustRead } from '../utils/notifyMustRead'
import { useMuiMediaQuery } from './useMuiMediaQuery'
import {
  cropRectToNaturalPixels,
  fullImageCrop,
  getCropResultDimensionsText,
  type ImageSize,
} from './cropMapPortrait'
import { DIALOGS } from './dialogNames'

function renderCroppedPortrait(
  image: HTMLImageElement,
  crop: { x: number; y: number; width: number; height: number },
  preserveAlpha: boolean,
  fullResolution = false,
) {
  const canvas = document.createElement('canvas')
  canvas.width = crop.width
  canvas.height = crop.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create a crop canvas')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    crop.width,
    crop.height,
  )
  return fullResolution
    ? canvas.toDataURL('image/png')
    : canvasToMapPortrait(canvas, crop.width, crop.height, preserveAlpha)
}

function imageSupportsAlpha(imageSrc: string) {
  return /^data:image\/(?:png|webp|gif|avif);/i.test(imageSrc)
}

export default function CropMapPortraitDialog({
  open,
  picture,
  onSave,
  onClose,
}: {
  open?: boolean
  picture?: string
  onSave?: (picture: string) => void
  onClose?: () => void
} = {}) {
  const isStoreOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.cropMapPortrait
  const storedPortrait = useBoundStore(
    (state) => state.hexMap.mapPortraitBase64 ?? '',
  )
  const isOpen = open ?? isStoreOpen
  const portrait = picture ?? storedPortrait
  const closeCropDialog = useBoundStore(
    (state) => state.closeCropMapPortraitDialog,
  )
  const closeDialog = onClose ?? closeCropDialog
  const { isLargeScreenWidth, isSmallScreenWidth } = useMuiMediaQuery()
  const { enqueueSnackbar } = useSnackbar()
  const imageRef = useRef<HTMLImageElement>(null)
  const [imageSrc, setImageSrc] = useState(portrait)
  const [crop, setCrop] = useState<Crop>(fullImageCrop())
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>()
  const [imageSize, setImageSize] = useState<ImageSize>()
  const [previewSrc, setPreviewSrc] = useState('')
  const [resultDimensions, setResultDimensions] = useState('')
  const [preserveAlpha, setPreserveAlpha] = useState(
    imageSupportsAlpha(portrait),
  )

  useEffect(() => {
    if (!isOpen) return
    setImageSrc(portrait)
    setCrop(fullImageCrop())
    setCompletedCrop(undefined)
    setImageSize(undefined)
    setPreviewSrc('')
    setResultDimensions('')
    setPreserveAlpha(imageSupportsAlpha(portrait))
  }, [isOpen, portrait])

  useEffect(() => {
    if (!isOpen || !imageSize || !completedCrop || !imageRef.current) return
    const timeout = window.setTimeout(() => {
      try {
        const naturalCrop = cropRectToNaturalPixels(completedCrop, imageSize)
        const image = imageRef.current
        if (!image) return
        setPreviewSrc(renderCroppedPortrait(image, naturalCrop, preserveAlpha))
        setResultDimensions(
          getCropResultDimensionsText(naturalCrop.width, naturalCrop.height),
        )
      } catch (error) {
        console.error('Failed to preview map picture crop', error)
        setPreviewSrc('')
      }
    }, 100)
    return () => window.clearTimeout(timeout)
  }, [isOpen, completedCrop, imageSize, preserveAlpha])

  const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget
    setPreserveAlpha(imageSupportsAlpha(imageSrc))
    setImageSize({
      displayWidth: image.width,
      displayHeight: image.height,
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
    })
    setCrop(fullImageCrop())
    setCompletedCrop({
      unit: 'px',
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    })
  }

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      setImageSrc(reader.result)
      setCrop(fullImageCrop())
      setCompletedCrop(undefined)
      setImageSize(undefined)
      setPreviewSrc('')
      setResultDimensions('')
      setPreserveAlpha(imageSupportsAlpha(reader.result))
    }
    reader.readAsDataURL(file)
  }

  const handleSave = (useFullPicture = false) => {
    const image = imageRef.current
    if (!image || !imageSize || (!useFullPicture && !completedCrop)) return
    try {
      let naturalCrop: {
        x: number
        y: number
        width: number
        height: number
      }
      if (useFullPicture) {
        naturalCrop = {
          x: 0,
          y: 0,
          width: image.naturalWidth,
          height: image.naturalHeight,
        }
      } else {
        if (!completedCrop) return
        naturalCrop = cropRectToNaturalPixels(completedCrop, imageSize)
      }
      const result = renderCroppedPortrait(
        image,
        naturalCrop,
        preserveAlpha,
        Boolean(onSave),
      )
      if (onSave) onSave(result)
      else saveMapPortraitWithoutUndo(result)
      closeDialog()
    } catch (error) {
      console.error('Failed to save map picture crop', error)
      notifyMustRead(
        enqueueSnackbar,
        'Could not save the map picture. Please try again.',
        'error',
        'map-save-error',
      )
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => !nextOpen && closeDialog()}
    >
      <DialogContent size="lg" fullWidth fullScreen={!isLargeScreenWidth}>
        <DialogHeader>
          <DialogTitle id="crop-map-picture-title">
            Crop map picture
          </DialogTitle>
        </DialogHeader>
        <DialogBody
          className={cn(
            'flex min-h-0 gap-4',
            isSmallScreenWidth ? 'flex-col' : 'flex-row',
          )}
        >
          <section
            aria-label="Original picture"
            className="min-w-0 flex-1 text-center"
          >
            <h2 className="mt-0 font-bold text-base">Original</h2>
            {imageSrc ? (
              <ReactCrop
                crop={crop}
                onChange={(_, percentCrop) => setCrop(percentCrop)}
                onComplete={(nextCrop) => setCompletedCrop(nextCrop)}
                minWidth={1}
                minHeight={1}
              >
                <img
                  ref={imageRef}
                  src={imageSrc}
                  alt="Original map portrait with adjustable crop"
                  onLoad={handleImageLoad}
                  style={{
                    display: 'block',
                    maxWidth: '100%',
                    maxHeight: isSmallScreenWidth ? '38vh' : '55vh',
                    objectFit: 'contain',
                  }}
                />
              </ReactCrop>
            ) : (
              <div className="py-8">No map picture available.</div>
            )}
            <Button
              // biome-ignore lint/a11y/noLabelWithoutControl: the file input is inside
              render={<label />}
              nativeButton={false}
              size="sm"
              className="mt-2"
            >
              <MdCloudUpload />
              Upload a different picture
              <input
                hidden
                type="file"
                accept="image/*"
                onChange={handleUpload}
              />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setCrop(fullImageCrop())
                if (imageRef.current && imageSize) {
                  setCompletedCrop({
                    unit: 'px',
                    x: 0,
                    y: 0,
                    width: imageRef.current.width,
                    height: imageRef.current.height,
                  })
                }
              }}
              disabled={!imageSize}
            >
              Reset crop
            </Button>
          </section>
          <section
            aria-label="Crop result preview"
            className={cn(
              'min-w-0 flex-1 text-center',
              !isSmallScreenWidth && 'border-border border-l pl-4',
            )}
          >
            <h2 className="mt-0 font-bold text-base">Result</h2>
            {previewSrc ? (
              <div
                className="inline-block"
                style={{
                  padding: preserveAlpha ? 8 : 0,
                  backgroundColor: preserveAlpha ? '#fff' : 'transparent',
                  backgroundImage: preserveAlpha
                    ? 'linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)'
                    : 'none',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
                }}
              >
                <img
                  src={previewSrc}
                  alt="Cropped result preview"
                  style={{
                    display: 'block',
                    maxWidth: '100%',
                    maxHeight: isSmallScreenWidth ? '30vh' : '45vh',
                    objectFit: 'contain',
                    margin: '0 auto',
                  }}
                />
              </div>
            ) : (
              <div className="py-8">Preview unavailable</div>
            )}
            <div aria-live="polite">
              {resultDimensions ? `${resultDimensions} px` : ''}
            </div>
          </section>
        </DialogBody>
        <DialogFooter>
          <Button onClick={closeDialog}>Cancel</Button>
          <Button onClick={() => handleSave(true)} disabled={!imageSize}>
            Use full picture
          </Button>
          <Button
            onClick={() => handleSave()}
            disabled={!imageSize || !completedCrop || !previewSrc}
            autoFocus
            variant="default"
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

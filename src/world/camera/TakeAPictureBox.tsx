import { Box } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useImportantSnackbar } from '@/utils/snackbar'
import { useEffect } from 'react'
import { Color } from 'three'
import useEvent from '../../hooks/useEvent'
import useBoundStore, { saveMapPortraitWithoutUndo } from '../../store/store'
import { EVENTS } from '../../utils/constants'
import { registerFeedbackScreenshot } from '../../utils/feedbackScreenshot'
import { canvasToMapPortrait } from '../../utils/mapPortrait'

const TakeAPictureBox = () => {
  const { gl, scene, camera } = useThree()
  const { subscribe, unsubscribe } = useEvent()
  const { enqueueSnackbar, enqueueImportantSnackbar } = useImportantSnackbar()
  const toggleIsTakingPicture = useBoundStore((s) => s.toggleIsTakingPicture)
  const openCropMapPortraitDialog = useBoundStore(
    (s) => s.openCropMapPortraitDialog,
  )

  useEffect(() => {
    if (typeof gl.domElement.toBlob !== 'function') return
    return registerFeedbackScreenshot(
      () =>
        new Promise<Blob>((resolve, reject) => {
          try {
            gl.render(scene, camera)
            gl.domElement.toBlob((blob) => {
              if (blob) {
                resolve(blob)
              } else {
                reject(new Error('Could not capture the 3D canvas'))
              }
            }, 'image/png')
          } catch (error) {
            reject(error)
          }
        }),
    )
  }, [camera, gl, scene])

  useEffect(() => {
    const handleTakeMapPicture = () => {
      let shouldOpenCropDialog = false
      const state = useBoundStore.getState()
      const preserveAlpha =
        state.pictureCaptureOptions?.transparentBackground ??
        state.lookSettings.transparentPictureBackground
      const previousBackground = scene.background
      const previousClearColor = gl.getClearColor(new Color()).clone()
      const previousClearAlpha = gl.getClearAlpha()
      try {
        if (preserveAlpha) {
          scene.background = null
          gl.setClearColor(0x000000, 0)
        }
        gl.render(scene, camera)
        const screenshot = canvasToMapPortrait(
          gl.domElement,
          gl.domElement.width,
          gl.domElement.height,
          preserveAlpha,
        )
        saveMapPortraitWithoutUndo(screenshot)
        shouldOpenCropDialog = true
        enqueueSnackbar({
          message: 'Map picture taken',
          variant: 'success',
        })
      } catch (error) {
        enqueueImportantSnackbar({
          message:
            'Sorry, map portrait failed! Maybe you can upload one in File tab',
          variant: 'error',
        })
        console.error(error)
      } finally {
        if (preserveAlpha) {
          scene.background = previousBackground
          gl.setClearColor(previousClearColor, previousClearAlpha)
        }
        toggleIsTakingPicture(false)
        if (shouldOpenCropDialog) openCropMapPortraitDialog()
      }
    }

    subscribe(EVENTS.savePng, handleTakeMapPicture)

    return () => {
      unsubscribe(EVENTS.savePng, handleTakeMapPicture)
    }
  }, [
    camera,
    gl,
    scene,
    toggleIsTakingPicture,
    subscribe,
    unsubscribe,
    openCropMapPortraitDialog,
    enqueueSnackbar,
    enqueueImportantSnackbar,
  ])

  return <Box args={[0, 0, 0]} />
}

export default TakeAPictureBox

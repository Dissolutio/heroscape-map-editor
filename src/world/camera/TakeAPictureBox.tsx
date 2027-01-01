import { Box } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useSnackbar } from 'notistack'
import { useEffect } from 'react'
import { Color } from 'three'
import useEvent from '../../hooks/useEvent'
import useBoundStore from '../../store/store'
import { EVENTS } from '../../utils/constants'
import { registerFeedbackScreenshot } from '../../utils/feedbackScreenshot'

const TakeAPictureBox = ({
  onPictureCaptured,
}: {
  onPictureCaptured: (picture: string) => void
}) => {
  const { gl, scene, camera } = useThree()
  const { subscribe, unsubscribe } = useEvent()
  const { enqueueSnackbar } = useSnackbar()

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
        onPictureCaptured(gl.domElement.toDataURL('image/png'))
      } catch (error) {
        enqueueSnackbar({
          message: 'Could not capture the map picture',
          variant: 'error',
        })
        console.error(error)
      } finally {
        if (preserveAlpha) {
          scene.background = previousBackground
          gl.setClearColor(previousClearColor, previousClearAlpha)
        }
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
    subscribe,
    unsubscribe,
    enqueueSnackbar,
    onPictureCaptured,
  ])

  return <Box args={[0, 0, 0]} />
}

export default TakeAPictureBox

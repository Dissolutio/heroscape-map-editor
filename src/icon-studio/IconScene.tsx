import { Canvas, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { memo, useEffect, useRef, useState } from 'react'
import type { Group } from 'three'
import {
  categoryScenes,
  landPictures,
  pictureFamilies,
} from '../data/pieceIcons'
import useBoundStore from '../store/store'
import { PiecePreviewModel } from '../world/PiecePreviewModel'
import { createWebGLRenderer } from '../world/webglContext'
import { loadTerrainTextureArrays } from '../world/textures/terrainTextureArrays'
import { CategoryScene } from './CategoryScene'
import { DRAWING_SIZE, IconRenderer } from './IconRenderer'

// The models read these from the app's store: lights on, and the textures of
// the High graphics tier. Changed in place, before anything subscribes, on
// purpose: setState would also save them as this browser's map settings.
Object.assign(useBoundStore.getState(), {
  isLightsAndShadowsRender: true,
  effectiveGraphicsTier: 'high',
  textureLoadStatus: 'ready',
  // No height rings or numbers.
  isTakingPicture: true,
})

const ids = [
  ...pictureFamilies.flatMap((family) => family.ids),
  ...landPictures,
  ...categoryScenes.map(({ id }) => id),
]

const hasMesh = (group: Group) => {
  let found = false
  group.traverse((object) => {
    if ((object as import('three').Mesh).isMesh) found = true
  })
  return found
}

function Pieces({ onReady }: { onReady: (renderer: IconRenderer) => void }) {
  const { gl, scene } = useThree()
  const groups = useRef(new Map<string, Group>())
  useEffect(() => {
    let renderer: IconRenderer | undefined
    let quietChecks = 0
    // Every model has loaded once nothing is in flight and nothing new has
    // appeared for a few checks (a model may start its own loads).
    const timer = setInterval(() => {
      const isQuiet =
        !useProgress.getState().active &&
        [...groups.current.values()].every(hasMesh)
      quietChecks = isQuiet ? quietChecks + 1 : 0
      if (quietChecks < 5) return
      clearInterval(timer)
      renderer = new IconRenderer(gl, scene, groups.current, pictureFamilies)
      onReady(renderer)
    }, 100)
    return () => {
      clearInterval(timer)
      renderer?.dispose()
    }
  }, [gl, scene, onReady])
  return ids.map((id) => (
    <group
      key={id}
      ref={(group) => {
        if (group) groups.current.set(id, group)
        else groups.current.delete(id)
      }}
    >
      {categoryScenes.some((scene) => scene.id === id) ? (
        <CategoryScene id={id} />
      ) : (
        <PiecePreviewModel id={id} />
      )}
    </group>
  ))
}

/** The off-screen canvas that every icon is drawn on. */
export const IconScene = memo(function IconScene({
  onReady,
}: {
  onReady: (renderer: IconRenderer) => void
}) {
  // Land takes its textures from this cache when it mounts.
  const [textures, setTextures] = useState<'loading' | 'ready' | Error>(
    'loading',
  )
  useEffect(() => {
    let isCurrent = true
    loadTerrainTextureArrays('medium').then((result) => {
      if (isCurrent) {
        setTextures(result.status === 'error' ? result.error : 'ready')
      }
    })
    return () => {
      isCurrent = false
    }
  }, [])
  if (textures instanceof Error) throw textures
  if (textures === 'loading') return null
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: -2 * DRAWING_SIZE,
        width: DRAWING_SIZE,
        height: DRAWING_SIZE,
      }}
    >
      <Canvas
        dpr={1}
        frameloop="never"
        gl={(canvas) => createWebGLRenderer(canvas)}
      >
        <Pieces onReady={onReady} />
      </Canvas>
    </div>
  )
})

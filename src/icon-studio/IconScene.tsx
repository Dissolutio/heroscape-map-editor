import { Canvas, useThree } from '@react-three/fiber'
import { useProgress } from '@react-three/drei'
import { memo, useEffect, useRef } from 'react'
import type { Group } from 'three'
import { pictureFamilies } from '../data/pieceIcons'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { type BoardHex, type BoardPiece, PiecePrefixes } from '../types'
import { MapBoardPiece3D } from '../world/MapBoardPiece3D'
import { MapHex3D } from '../world/maphex/MapHex3D'
import { createWebGLRenderer } from '../world/webglContext'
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

const noop = () => undefined
const origin = { q: 0, r: 0, s: 0 }

/** One piece, drawn by the same components as on the map. */
function PieceModel({ id }: { id: string }) {
  // Castle bases, walls and arches are drawn from their hex, the rest from
  // the board piece.
  if (
    [
      PiecePrefixes.castleBase,
      PiecePrefixes.castleWall,
      PiecePrefixes.castleArch,
    ].some((prefix) => id.startsWith(prefix))
  ) {
    const boardHex: BoardHex = {
      ...origin,
      id: `icon-${id}`,
      altitude: 1,
      terrain: piecesSoFar[id].terrain,
      pieceID: id,
      boardPieceUID: `icon-${id}`,
      inventoryID: id,
      pieceRotation: 0,
      isObstacleOrigin: true,
      obstacleHeight: piecesSoFar[id].height,
    }
    return (
      <MapHex3D boardHex={boardHex} forceVisible onPointerUpPaintPiece={noop} />
    )
  }
  const bp: BoardPiece = {
    uid: `icon-${id}`,
    inventoryID: id,
    altitude: 0,
    rotation: 0,
    pieceCoords: origin,
  }
  return <MapBoardPiece3D bp={bp} forceVisible onPointerUpPaintPiece={noop} />
}

const ids = pictureFamilies.flatMap((family) => family.ids)

const hasMesh = (group: Group) => {
  let found = false
  group.traverse((object) => {
    if (object.type === 'Mesh') found = true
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
      <PieceModel id={id} />
    </group>
  ))
}

/** The off-screen canvas that every icon is drawn on. */
export const IconScene = memo(function IconScene({
  onReady,
}: {
  onReady: (renderer: IconRenderer) => void
}) {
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

/**
 * The Active Piece preview (docs/icon-studio.md): icons on Low, and the
 * textured map model on Medium and High.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bounds, Center, useBounds } from '@react-three/drei'
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { type Group, PerspectiveCamera, Vector3 } from 'three'
import { shouldUseTexturedPieceModel } from '../data/pieceIcons'
import { piecesSoFar } from '../data/pieces'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
import { landPreviewSize } from '../world/LandPreviewModel'
import { PiecePreviewModel } from '../world/PiecePreviewModel'
import { createWebGLRenderer } from '../world/webglContext'

const SECONDS_PER_TURN = 20
/** Just under 1000 / 30, or a 60 Hz screen would draw every third frame. */
const FRAME_MS = 32
/** How often a model that stands still looks whether it may turn again. */
const WAIT_MS = 300
const FIRST_TURN = Math.PI / 6

export function ActivePieceModel({
  id,
  children,
}: {
  /** No ID: just the icon. */
  id?: string
  children: ReactNode
}) {
  if (!id) return children
  return (
    <LoadedModel key={id} id={id}>
      {children}
    </LoadedModel>
  )
}

function LoadedModel({ id, children }: { id: string; children: ReactNode }) {
  const effectiveGraphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  if (shouldUseTexturedPieceModel(id, effectiveGraphicsTier)) {
    return <TexturedModel id={id} />
  }
  return children
}

/** Whether something lies over the canvas, such as a dialog or the picker. */
function isCovered(
  canvas: HTMLCanvasElement,
  container: Element | null = canvas.parentElement,
) {
  const box = canvas.getBoundingClientRect()
  const top = document.elementFromPoint(
    box.x + box.width / 2,
    box.y + box.height / 2,
  )
  return !top || !container?.contains(top)
}

function TexturedModel({ id }: { id: string }) {
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  return (
    <div className="active-piece-preview" aria-hidden="true">
      <Canvas
        aria-hidden="true"
        className="active-piece-model"
        data-piece={id}
        dpr={1}
        frameloop="demand"
        gl={(canvas) => createWebGLRenderer(canvas)}
        camera={{ position: [2, 1.5, 2], fov: 35, near: 0.01, far: 100 }}
        style={{ opacity: ready ? 1 : 0, pointerEvents: 'none' }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      >
        <ambientLight intensity={1.25} />
        <directionalLight position={[2, 4, 3]} intensity={1.5} />
        {piecesSoFar[id]?.landPrefix ? (
          <TexturedLand id={id} onReady={onReady} />
        ) : (
          <Bounds fit clip observe margin={1.3} maxDuration={0.001}>
            <TexturedPiece id={id} onReady={onReady} />
          </Bounds>
        )}
      </Canvas>
    </div>
  )
}

/** Turns a textured model once it may be seen. */
function useSpin(group: RefObject<Group>, framed: boolean) {
  const { gl, invalidate } = useThree()
  const isStill = useMediaQuery('(prefers-reduced-motion: reduce)')
  const isDragging = useBoundStore(
    (s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview,
  )
  useEffect(() => {
    if (!framed || isStill || isDragging) return
    let frame = 0
    let timer = 0
    let last = 0
    let lastLook = 0
    let covered = true
    const step = (now: number) => {
      if (now - lastLook >= WAIT_MS) {
        lastLook = now
        covered = isCovered(
          gl.domElement,
          gl.domElement.closest('.active-piece-preview') ??
            gl.domElement.parentElement,
        )
      }
      if (document.hidden || covered) {
        last = 0
        timer = window.setTimeout(() => {
          frame = requestAnimationFrame(step)
        }, WAIT_MS)
        return
      }
      if (!last) last = now - FRAME_MS
      if (now - last >= FRAME_MS) {
        const seconds = Math.min(0.1, (now - last) / 1000)
        last = now
        if (group.current) {
          group.current.rotation.y += (seconds / SECONDS_PER_TURN) * Math.PI * 2
        }
        invalidate()
      }
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(step)
      }, FRAME_MS)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [group, framed, gl, invalidate, isStill, isDragging])
}

/** The camera's direction: the same as an obstacle's. */
const LAND_VIEW = new Vector3(2, 1.5, 2).normalize()
/** Narrow, so that a flat tile's near edge doesn't need much extra room. */
const LAND_FOV = 14
const LAND_MARGIN = 1.04

/**
 * How far away a camera sees the whole tile at every turn: each point of the
 * two circles its corners draw, top and bottom, has to be within the view.
 */
function landCameraDistance(id: string, aspect: number) {
  const { radius, height } = landPreviewSize(id)
  const right = new Vector3(0, 1, 0).cross(LAND_VIEW).normalize()
  const up = LAND_VIEW.clone().cross(right)
  const tanHeight = Math.tan((LAND_FOV * Math.PI) / 360)
  let distance = 0
  for (let step = 0; step < 48; step++) {
    const angle = (step / 24) * Math.PI
    const y = (step % 2 ? 1 : -1) * (height / 2)
    const point = new Vector3(
      Math.cos(angle) * radius,
      y,
      Math.sin(angle) * radius,
    ).multiplyScalar(LAND_MARGIN)
    distance = Math.max(
      distance,
      point.dot(LAND_VIEW) + Math.abs(point.dot(up)) / tanHeight,
      point.dot(LAND_VIEW) + Math.abs(point.dot(right)) / (tanHeight * aspect),
    )
  }
  return distance
}

function TexturedLand({ id, onReady }: { id: string; onReady: () => void }) {
  const group = useRef<Group>(null)
  const frames = useRef(0)
  const [framed, setFramed] = useState(false)
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const aspect = size.width / size.height
    camera.position
      .copy(LAND_VIEW)
      .multiplyScalar(landCameraDistance(id, aspect))
    camera.fov = LAND_FOV
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, id, invalidate, size])
  useFrame(() => {
    if (framed) return
    // The hexes are placed after the first render: show the one after that.
    frames.current += 1
    if (frames.current < 3) return invalidate()
    setFramed(true)
    onReady()
  })
  useSpin(group, framed)
  return (
    <group ref={group} rotation-y={FIRST_TURN}>
      <PiecePreviewModel id={id} />
    </group>
  )
}

function TexturedPiece({ id, onReady }: { id: string; onReady: () => void }) {
  const group = useRef<Group>(null)
  const fitFrames = useRef<number | null>(null)
  const bounds = useBounds()
  const { invalidate } = useThree()
  const [framed, setFramed] = useState(false)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const model = group.current
      if (!model) return
      let found = false
      model.traverse((object) => {
        if (object.type === 'Mesh') found = true
      })
      if (!found) return
      clearInterval(timer)
      bounds.refresh().fit()
      fitFrames.current = 0
      invalidate()
    }, 100)
    return () => clearInterval(timer)
  }, [bounds, invalidate])
  useFrame(() => {
    if (fitFrames.current === null) return
    fitFrames.current += 1
    // Bounds updates the camera over separate frames; keep it hidden through
    // the fit and the following render before revealing the spinning model.
    if (fitFrames.current < 3) return
    fitFrames.current = null
    if (group.current) group.current.rotation.y = FIRST_TURN
    setFramed(true)
    onReady()
  })
  useSpin(group, framed)
  return (
    <group ref={group}>
      <Center>
        <PiecePreviewModel id={id} />
      </Center>
    </group>
  )
}

/**
 * The Active Piece preview (docs/icon-studio.md): icons on Low, and the
 * textured map model on Medium and High.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bounds, Center, useBounds } from '@react-three/drei'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import type { Group } from 'three'
import { shouldUseTexturedPieceModel } from '../data/pieceMinis'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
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
        <Bounds fit clip observe margin={1.3} maxDuration={0.001}>
          <TexturedPiece id={id} onReady={onReady} />
        </Bounds>
      </Canvas>
    </div>
  )
}

function TexturedPiece({ id, onReady }: { id: string; onReady: () => void }) {
  const group = useRef<Group>(null)
  const fitFrames = useRef<number | null>(null)
  const bounds = useBounds()
  const { gl, invalidate } = useThree()
  const [framed, setFramed] = useState(false)
  const isStill = useMediaQuery('(prefers-reduced-motion: reduce)')
  const isDragging = useBoundStore(
    (s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview,
  )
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
  }, [framed, gl, invalidate, isStill, isDragging])
  return (
    <group ref={group}>
      <Center>
        <PiecePreviewModel id={id} />
      </Center>
    </group>
  )
}

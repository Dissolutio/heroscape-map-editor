/**
 * The Active Piece's turning model (docs/icon-studio.md). Low uses the
 * lightweight 2D mini; Medium and High use the textured map model.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bounds, Center, useBounds } from '@react-three/drei'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Group } from 'three'
import { landMini } from '../data/landMini'
import { type Mini, miniPainter } from '../data/pieceMini'
import {
  keptPieceMini,
  loadPieceMini,
  shouldUseTexturedPieceModel,
} from '../data/pieceMinis'
import { piecesSoFar } from '../data/pieces'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
import { isFluidTerrainHex } from '../utils/board-utils'
import { PiecePreviewModel } from '../world/PiecePreviewModel'
import { createWebGLRenderer } from '../world/webglContext'
import { footprint, usePieceColor } from './PieceFootprintPreview'

const SECONDS_PER_TURN = 20
/** Just under 1000 / 30, or a 60 Hz screen would draw every third frame. */
const FRAME_MS = 32
/** How often a model that stands still looks whether it may turn again. */
const WAIT_MS = 300
const FIRST_TURN = Math.PI / 6

/** Kept over remounts, so the model doesn't jump back. */
let turn = FIRST_TURN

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

function useMini(id: string): Mini | undefined {
  const isLand = !!piecesSoFar[id]?.landPrefix
  const color = usePieceColor(id)
  const land = useMemo(() => {
    if (!isLand) return undefined
    const { terrain } = piecesSoFar[id]
    return landMini(footprint(id, 0), color, isFluidTerrainHex(terrain))
  }, [id, isLand, color])
  const [loaded, setLoaded] = useState(() => keptPieceMini(id))
  useEffect(() => {
    if (isLand) return
    let isCurrent = true
    loadPieceMini(id).then(
      (mini) => {
        if (isCurrent) setLoaded(mini)
      },
      () => undefined, // the icon stays
    )
    return () => {
      isCurrent = false
    }
  }, [id, isLand])
  return isLand ? land : loaded
}

function LoadedModel({ id, children }: { id: string; children: ReactNode }) {
  const mini = useMini(id)
  const effectiveGraphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  if (shouldUseTexturedPieceModel(id, effectiveGraphicsTier)) {
    return (
      <TexturedModel
        id={id}
        fallback={mini ? <TurningModel mini={mini} id={id} /> : children}
      />
    )
  }
  return mini ? <TurningModel mini={mini} id={id} /> : children
}

/** Whether something lies over the canvas, such as a dialog or the picker. */
function isCovered(canvas: HTMLCanvasElement) {
  const box = canvas.getBoundingClientRect()
  const top = document.elementFromPoint(
    box.x + box.width / 2,
    box.y + box.height / 2,
  )
  return !top || !canvas.parentElement?.contains(top)
}

function TurningModel({ mini, id }: { mini: Mini; id: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const isStill = useMediaQuery('(prefers-reduced-motion: reduce)')
  const isDragging = useBoundStore(
    (s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview,
  )
  useEffect(() => {
    const canvas = ref.current
    // Draws on the CPU. On the GPU, filling these many small paths 30 times a
    // second beside the map crashed Chrome's WebGL on Linux.
    const context = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !context) return
    let painter: ReturnType<typeof miniPainter>
    const resize = () => {
      const ratio = Math.min(3, window.devicePixelRatio || 1)
      const width = Math.round(canvas.clientWidth * ratio)
      const height = Math.round(canvas.clientHeight * ratio)
      canvas.width = width
      canvas.height = height
      painter = miniPainter(mini, width, height)
      painter.paint(context, turn)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let frame = 0
    let timer = 0
    let last = 0
    let lastLook = 0
    let covered = true
    const wait = () => {
      canvas.dataset.spinning = 'false'
      last = 0
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(step)
      }, WAIT_MS)
    }
    const step = (now: number) => {
      if (now - lastLook >= WAIT_MS) {
        lastLook = now
        covered = isCovered(canvas)
      }
      if (document.hidden || covered) return wait()
      frame = requestAnimationFrame(step)
      canvas.dataset.spinning = 'true'
      if (!last) last = now - FRAME_MS
      if (now - last < FRAME_MS) return
      // A stalled page resumes where it was.
      const seconds = Math.min(0.1, (now - last) / 1000)
      last = now
      turn = (turn + (seconds / SECONDS_PER_TURN) * Math.PI * 2) % (Math.PI * 2)
      painter.paint(context, turn)
    }
    if (isStill || isDragging) canvas.dataset.spinning = 'false'
    else frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [mini, isStill, isDragging])
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas with no tabIndex takes no focus
    <canvas
      ref={ref}
      aria-hidden="true"
      className="active-piece-model"
      data-piece={id}
    />
  )
}

function TexturedModel({ id, fallback }: { id: string; fallback: ReactNode }) {
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  return (
    <div className="active-piece-preview" aria-hidden="true">
      {!ready && fallback}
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
        covered = isCovered(gl.domElement)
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

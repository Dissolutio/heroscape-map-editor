/**
 * The Active Piece's mini model, turning slowly (docs/icon-studio.md). It is
 * drawn on a 2D canvas: a phone already has the map's WebGL canvas. The icon
 * shows until the model has loaded, and stays where there is none.
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { landMini } from '../data/landMini'
import { type Mini, miniPainter } from '../data/pieceMini'
import { keptPieceMini, loadPieceMini } from '../data/pieceMinis'
import { piecesSoFar } from '../data/pieces'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
import { isFluidTerrainHex } from '../utils/board-utils'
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

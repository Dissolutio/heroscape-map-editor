import { Button } from '@/components/ui/button'
import { useRef } from 'react'
import { doubleTap, sample, type Tap } from '../../data/buildGestures'
import { isPaintOn } from '../../data/penMode'
import { piecesSoFar } from '../../data/pieces'
import {
  TOUCH_FIRST_MEDIA_QUERY,
  useMediaQuery,
} from '../../hooks/useMediaQuery'
import useBoundStore from '../../store/store'
import { SELECT_PEN_MODE } from '../../types'
import { pullPiece } from '../../world/drag/dragController'
import { ActivePieceModel } from '../ActivePieceModel'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { choosePiece, resumePainting } from './choosePiece'
import { dockLabel } from './dockLabels'
import type { DockStock } from './useDockStock'

export type TileProps = {
  id: string
  stock: DockStock
  activeID: string
  painting: boolean
  /** The Active Piece's own tile. */
  top?: boolean
  label?: string
  /** What the tile shows under its picture, if not the whole label. */
  caption?: string
  /**
   * The phone row scrolls sideways, so a piece is pulled upwards. The desktop
   * panel doesn't, so it can be pulled any way but down.
   */
  scroller?: () => HTMLElement | null
  tabIndex?: number
}

/** Choosing another piece leaves Paint mode as it is. */
const switchPiece = (id: string) =>
  choosePiece(id, isPaintOn(useBoundStore.getState()))

/** Dragging a piece out needs Select mode; painting returns on release. */
function pausePaintingForPull(id: string) {
  const paint = isPaintOn(useBoundStore.getState())
  choosePiece(id, false)
  if (!paint) return
  const release = () => {
    window.removeEventListener('pointerup', release)
    window.removeEventListener('pointercancel', release)
    // After the drop has been handled.
    window.setTimeout(() => {
      if (useBoundStore.getState().penMode === SELECT_PEN_MODE) resumePainting()
    })
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
}

/** One gesture history for all tiles, so a remounted tile still double-taps. */
export function useTapMemory() {
  return useRef<Tap & { switched: boolean }>()
}

export function DockTile({
  id,
  stock,
  activeID,
  painting,
  top = false,
  label = dockLabel(id),
  caption,
  scroller,
  tabIndex,
  taps,
}: TileProps & { taps: ReturnType<typeof useTapMemory> }) {
  const piece = piecesSoFar[id]
  const touch = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const activeLabel = top && painting ? `Painting ${label}` : label
  const left = stock.left(id)
  const count = left === undefined ? '' : ` · ${left} left`
  return (
    <Button
      variant="ghost"
      className="stock"
      data-stock={top ? undefined : id}
      disabled={left === 0 || !stock.ids.has(id)}
      tabIndex={tabIndex}
      aria-label={top ? `Active Piece ${activeLabel}` : label}
      title={`${label}${count} · Double-${touch ? 'tap' : 'click'} to ${top && painting ? 'stop painting' : 'paint'}`}
      aria-pressed={activeID === id}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return
        const start = e.nativeEvent
        const button = e.currentTarget
        button.setPointerCapture(e.pointerId)
        const cleanup = () => {
          button.onpointermove = null
          button.onpointerup = null
          button.onpointercancel = null
        }
        button.onpointercancel = cleanup
        button.onpointermove = (event) => {
          if (event.pointerId !== start.pointerId) return
          const dx = Math.abs(event.clientX - start.clientX),
            dy = event.clientY - start.clientY
          if (Math.max(dx, Math.abs(dy)) < 8) return
          cleanup()
          taps.current = undefined
          const row = scroller?.()
          if (row && dx > Math.abs(dy) && start.pointerType === 'mouse') {
            const offset = row.scrollLeft
            button.onpointermove = (move) => {
              row.scrollLeft = offset + start.clientX - move.clientX
            }
            button.onpointerup = cleanup
            button.onpointercancel = cleanup
            return
          }
          if (!piece) return
          if (!top) {
            const sideways = dx > Math.abs(dy)
            const down = dy > 0 && !sideways
            if (down || (scroller && (dy > 0 || sideways))) return
          }
          pausePaintingForPull(id)
          pullPiece(start, event, id)
        }
        button.onpointerup = () => {
          cleanup()
          const tap = { ...sample(start), id: top ? `active:${id}` : id }
          if (doubleTap(taps.current, tap)) {
            // A double-tap that also changes piece never stops painting.
            const stop = !taps.current?.switched && painting && activeID === id
            taps.current = undefined
            choosePiece(id, !stop)
          } else {
            taps.current = { ...tap, switched: id !== activeID }
            if (id !== activeID) switchPiece(id)
          }
        }
      }}
      onClick={(e) => {
        if (e.detail !== 0) return
        // Enter on a phone's tile is its double-tap. On desktop it only picks
        // the piece; the Paint button paints.
        if (scroller || top) choosePiece(id, !(painting && activeID === id))
        else if (id !== activeID) switchPiece(id)
      }}
    >
      <ActivePieceModel id={top ? id : undefined}>
        <PiecePickerIcon id={id} />
      </ActivePieceModel>
      <span>{caption ?? activeLabel}</span>
      {left !== undefined && <b>{left}</b>}
    </Button>
  )
}

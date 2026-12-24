import { Button } from '@/components/ui/button'
import { useRef } from 'react'
import { doubleTap, sample, type Tap } from '../../data/buildGestures'
import { piecesSoFar } from '../../data/pieces'
import {
  TOUCH_FIRST_MEDIA_QUERY,
  useMediaQuery,
} from '../../hooks/useMediaQuery'
import { pullPiece } from '../../world/drag/dragController'
import { ActivePieceModel } from '../ActivePieceModel'
import { PieceFootprintPreview } from '../PieceFootprintPreview'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { choosePiece } from './choosePiece'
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

/** One gesture history for all tiles, so a remounted tile still double-taps. */
export function useTapMemory() {
  return useRef<Tap>()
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
          choosePiece(id, false)
          pullPiece(start, event, id)
        }
        button.onpointerup = () => {
          cleanup()
          const tap = { ...sample(start), id: top ? `active:${id}` : id }
          if (doubleTap(taps.current, tap)) {
            taps.current = undefined
            choosePiece(id, !(painting && activeID === id))
          } else {
            taps.current = tap
            if (id !== activeID) choosePiece(id, false)
          }
        }
      }}
      onClick={(e) => {
        if (e.detail !== 0) return
        // Enter on a phone's tile is its double-tap. On desktop it only picks
        // the piece; the Paint button paints.
        if (scroller || top) choosePiece(id, !(painting && activeID === id))
        else if (id !== activeID) choosePiece(id, false)
      }}
    >
      <ActivePieceModel id={top ? id : undefined}>
        {piece?.landPrefix ? (
          <PieceFootprintPreview inventoryID={id} rotation={0} />
        ) : (
          <PiecePickerIcon id={id} />
        )}
      </ActivePieceModel>
      <span>{caption ?? activeLabel}</span>
      {left !== undefined && <b>{left}</b>}
    </Button>
  )
}

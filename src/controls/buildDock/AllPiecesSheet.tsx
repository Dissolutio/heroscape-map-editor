import { Button } from '@/components/ui/button'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { isPaintOn } from '../../data/penMode'
import { useBackButton } from '../../hooks/useBackButton'
import useBoundStore from '../../store/store'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { allPieceGroups } from './allPieceGroups'
import { choosePiece } from './choosePiece'
import { dockLabel } from './dockLabels'
import { MAP_MARKS } from './familyNames'
import type { DockStock } from './useDockStock'

/**
 * Phones: every piece over the map, to tap and not to pull, so scrolling and
 * dragging never get mixed up. The tapped piece becomes the Active Piece.
 */
export function AllPiecesSheet({
  stock,
  activeID,
  onMarks,
  onClose,
}: {
  stock: DockStock
  activeID: string
  onMarks: () => void
  onClose: () => void
}) {
  const close = useRef<HTMLButtonElement>(null)
  useBackButton(true, onClose)
  useEffect(() => close.current?.focus({ preventScroll: true }), [])
  return createPortal(
    <div
      className="all-pieces-sheet"
      role="dialog"
      aria-label="All pieces"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
    >
      <header>
        <h2>Tap a piece to use it</h2>
        <Button ref={close} variant="ghost" onClick={onClose}>
          Close
        </Button>
      </header>
      <div className="all-pieces-grid" data-counts={stock.constrained}>
        {allPieceGroups(stock).flatMap((group) =>
          group.ids.map((id) => {
            const left = stock.left(id)
            return (
              <Button
                key={id}
                variant="ghost"
                disabled={left === 0}
                aria-label={dockLabel(id)}
                aria-pressed={id === activeID}
                onClick={() => {
                  choosePiece(id, isPaintOn(useBoundStore.getState()))
                  onClose()
                }}
              >
                <PiecePickerIcon id={id} />
                {left !== undefined && <b>{left}</b>}
              </Button>
            )
          }),
        )}
        <Button
          variant="ghost"
          aria-label="Glyphs and objective markers"
          onClick={() => {
            onMarks()
            onClose()
          }}
        >
          <PiecePickerIcon id="" family={MAP_MARKS} />
        </Button>
      </div>
    </div>,
    document.body,
  )
}

import { Button } from '@/components/ui/button'
import { useRef, useState } from 'react'
import { pickerFamilyNames } from '../../data/buildPickerFamilies'
import { piecesSoFar } from '../../data/pieces'
import {
  TOUCH_FIRST_MEDIA_QUERY,
  useMediaQuery,
} from '../../hooks/useMediaQuery'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { dockLabel } from './dockLabels'
import { moveFocus } from './DockPanel'
import { DockTile } from './DockTile'
import { MAP_MARKS, TERRAIN_FAMILIES } from './familyNames'
import type { DockStock } from './useDockStock'

/** With fewer pieces than this, the tiles are larger. */
const ROOMY = 50

/**
 * Desktop: every piece at once, with only a gap between kinds. It scrolls up
 * and down for a mouse. Under a finger it scrolls sideways, as the phone row
 * does, so that a pull upwards still takes a piece out.
 */
export function DockAllPieces({
  stock,
  activeID,
  painting,
  condensed,
  hint,
  onMarks,
}: {
  stock: DockStock
  activeID: string
  painting: boolean
  condensed: boolean
  hint: string | null
  /** Glyphs and objective markers have their own panel. */
  onMarks: () => void
}) {
  const touch = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const scroller = useRef<HTMLDivElement>(null)
  const [pointed, setPointed] = useState('')
  const point = (target: EventTarget) =>
    setPointed(
      (target instanceof Element &&
        target.closest<HTMLElement>('[data-stock]')?.dataset.stock) ||
        '',
    )
  const left = pointed ? stock.left(pointed) : undefined
  const groups = pickerFamilyNames.flatMap((family) =>
    stock
      .groupsForFamily(family)
      .filter(
        (group) => family !== MAP_MARKS || group.heading === 'Start zones',
      ),
  )
  return (
    <>
      <p className="dock-all-name">
        {pointed
          ? `${dockLabel(pointed)}${left === undefined ? '' : ` · ${left} left`}`
          : hint}
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout */}
      <div
        ref={scroller}
        role="group"
        aria-label="All pieces"
        className="dock-all"
        data-condensed={condensed}
        data-counts={stock.constrained}
        data-roomy={
          !condensed && groups.flatMap(({ ids }) => ids).length < ROOMY
        }
        onKeyDown={moveFocus}
        onPointerOver={(event) => point(event.target)}
        onPointerLeave={() => setPointed('')}
        onFocus={(event) => point(event.target)}
      >
        {groups.map((group) => (
          <div key={group.ids[0]} className="dock-all-group">
            {group.ids.map((id) => (
              <DockTile
                key={id}
                id={id}
                caption={
                  !condensed && TERRAIN_FAMILIES.has(group.family)
                    ? String(piecesSoFar[id]?.size ?? '')
                    : ''
                }
                stock={stock}
                activeID={activeID}
                painting={painting}
                scroller={touch ? () => scroller.current : undefined}
              />
            ))}
          </div>
        ))}
        <Button
          variant="ghost"
          className="stock dock-all-marks"
          data-family={MAP_MARKS}
          aria-label="Glyphs and objective markers"
          title="Glyphs and objective markers"
          onClick={onMarks}
        >
          <PiecePickerIcon id="" family={MAP_MARKS} />
          <span />
        </Button>
      </div>
    </>
  )
}

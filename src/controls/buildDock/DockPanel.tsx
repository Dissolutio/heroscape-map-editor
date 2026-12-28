import { Button } from '@/components/ui/button'
import { type KeyboardEvent, type ReactNode, useState } from 'react'
import { piecesSoFar } from '../../data/pieces'
import { CommunityContentSwitch } from '../../layout/CommunityContentSwitch'
import useBoundStore from '../../store/store'
import { shortDockLabel } from './dockLabels'
import { DockTile, type useTapMemory } from './DockTile'
import { MAP_MARKS, TERRAIN_FAMILIES } from './familyNames'
import type { DockStock } from './useDockStock'

/** Arrow keys move between pieces: along the reading order, or a row away. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const { key } = event
  if (!key.startsWith('Arrow') || event.ctrlKey || event.metaKey) return
  const tiles = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      '.stock:enabled',
    ),
  ]
  const from = tiles.indexOf(event.target as HTMLButtonElement)
  if (from < 0) return
  event.preventDefault()
  event.stopPropagation()
  let next: HTMLButtonElement | undefined
  if (key === 'ArrowLeft') next = tiles[from - 1]
  else if (key === 'ArrowRight') next = tiles[from + 1]
  else {
    const here = tiles[from].getBoundingClientRect()
    const down = key === 'ArrowDown' ? 1 : -1
    let best = Number.POSITIVE_INFINITY
    for (const tile of tiles) {
      const there = tile.getBoundingClientRect()
      const rows = (there.y - here.y) * down
      if (rows < here.height / 2) continue
      // The nearest row first, then the nearest tile in it.
      const distance = rows * 100 + Math.abs(there.x - here.x)
      if (distance < best) {
        best = distance
        next = tile
      }
    }
  }
  next?.focus()
}

/** The open family's pieces, wrapping. Only up and down ever scrolls. */
export function DockPanel({
  family,
  stock,
  activeID,
  painting,
  taps,
  markGroup,
  onMarkGroup,
  onBack,
  settings,
}: {
  family: string
  stock: DockStock
  activeID: string
  painting: boolean
  taps: ReturnType<typeof useTapMemory>
  /** Map marks show one group at a time. */
  markGroup: string
  onMarkGroup: (heading: string) => void
  /** Back to the pieces, where the dock shows no families. */
  onBack?: () => void
  /** The marker's settings, under the group buttons. */
  settings?: ReactNode
}) {
  const [focusID, setFocusID] = useState('')
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const toggleIncludeVC = useBoundStore((s) => s.toggleIncludeVCContent)
  const groups = stock.groupsForFamily(family)
  const marks = family === MAP_MARKS
  const shownMarks =
    groups.find((group) => group.heading === markGroup) ?? groups[0]
  const shown = marks ? (shownMarks ? [shownMarks] : []) : groups
  const enabled = shown
    .flatMap((group) => group.ids)
    .filter((id) => stock.left(id) !== 0)
  // One Tab stop for all the pieces.
  const tabID =
    [focusID, activeID].find((id) => enabled.includes(id)) ?? enabled[0]
  const tile = (id: string, caption?: string) => (
    <DockTile
      key={id}
      id={id}
      caption={caption}
      stock={stock}
      activeID={activeID}
      painting={painting}
      taps={taps}
      tabIndex={id === tabID ? 0 : -1}
    />
  )
  const onKeys = {
    onKeyDown: moveFocus,
    onFocus: (event: { target: HTMLElement }) => {
      const id = event.target.dataset.stock
      if (id) setFocusID(id)
    },
  }
  if (TERRAIN_FAMILIES.has(family))
    return (
      <div className="dock-terrain" {...onKeys}>
        {shown.map((group) => (
          <section key={group.heading} aria-label={group.heading}>
            <h3>{group.heading}</h3>
            <div>
              {group.ids.map((id) =>
                tile(id, String(piecesSoFar[id]?.size ?? '')),
              )}
            </div>
          </section>
        ))}
      </div>
    )
  return (
    <>
      {marks && (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
        <div role="group" aria-label="Map mark groups" className="dock-marks">
          {onBack && (
            <Button variant="ghost" onClick={onBack}>
              ‹ Pieces
            </Button>
          )}
          {groups.map((group) => (
            <Button
              key={group.heading}
              variant="ghost"
              aria-pressed={group === shownMarks}
              onClick={() => onMarkGroup(group.heading ?? '')}
            >
              {group.heading}
            </Button>
          ))}
        </div>
      )}
      {marks && settings}
      <div className="dock-tiles" {...onKeys}>
        {shown.flatMap((group) =>
          group.ids.map((id) => tile(id, shortDockLabel(id))),
        )}
      </div>
      {family === 'Ship and gear' && (
        <CommunityContentSwitch
          compact
          checked={includeVC}
          onCheckedChange={toggleIncludeVC}
        />
      )}
    </>
  )
}

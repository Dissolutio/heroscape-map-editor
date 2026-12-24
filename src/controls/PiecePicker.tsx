import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { type ReactNode, useState } from 'react'
import {
  buildPickerGroups,
  pickerFamilyFor,
  pickerFamilyNames,
} from '../data/buildPickerFamilies'
import { PEN_MODE_ACTION_TARGETS } from '../data/hotkeys'
import { piecesSoFar } from '../data/pieces'
import { CommunityContentSwitch } from '../layout/CommunityContentSwitch'
import useBoundStore from '../store/store'
import {
  getAvailableLandPrefixesForInventory,
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
} from '../utils/terrain-constraints'
import { PiecePickerIcon } from './PiecePickerIcon'
import { PiecePickerTile } from './PiecePickerTile'
import { isPickerModeAvailable, matchesPieceSearch } from './piecePickerOptions'
import { useHotkeyConfig } from './useHotkeyConfig'

export function PiecePicker({
  choose,
  recent,
  beforeSearch,
}: {
  choose: (mode: string) => void
  recent: string[]
  /** Shares the search row, which stays in view while the pieces scroll. */
  beforeSearch?: ReactNode
}) {
  const current = useBoundStore((s) => s.penMode)
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (s) => s.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (s) => s.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (s) => s.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const setIncludeVC = useBoundStore((s) => s.toggleIncludeVCContent)
  const editConstraints = useBoundStore((s) => s.toggleIsEditMapDialogOpen)
  const [family, setFamily] = useState(
    pickerFamilyFor.get(current) ?? 'Full-height terrain',
  )
  const [query, setQuery] = useState('')
  const { hotkeyLookup } = useHotkeyConfig()
  const inventory = getEffectiveTerrainConstraintInventory({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventory,
    userPieceInventory,
  })
  const constrained = hasActiveTerrainConstraints({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventoryFileName,
  })
  const land = getAvailableLandPrefixesForInventory(inventory)
  const available = (mode: string) =>
    isPickerModeAvailable(mode, {
      inventory,
      constrained,
      land,
      includeVC,
      current,
    })
  const visible = (mode: string) =>
    available(mode) && matchesPieceSearch(mode, query)
  const tile = (mode: string) => {
    const action = Object.entries(PEN_MODE_ACTION_TARGETS).find(
      ([, target]) => target === mode,
    )?.[0]
    return (
      <PiecePickerTile
        key={mode}
        mode={mode}
        current={current}
        choose={choose}
        hotkey={action ? hotkeyLookup[action] : undefined}
      />
    )
  }
  const groups = buildPickerGroups.flatMap((group) => {
    if (!query.trim() && group.family !== family) return []
    const modes = [
      ...new Set(group.ids.map((id) => piecesSoFar[id]?.landPrefix ?? id)),
    ].filter(visible)
    return modes.length ? [{ ...group, modes }] : []
  })
  const recentModes = recent.filter(available)
  return (
    <div className="grid gap-2 p-2 pt-0">
      <div className="sticky top-0 z-10 flex items-center gap-1 bg-card pt-2 pb-1">
        {beforeSearch}
        <Input
          aria-label="Search pieces"
          placeholder="Search pieces"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {recentModes.length > 0 && !query.trim() && (
        <section aria-label="Recent pieces">
          <h3 className="text-muted-foreground text-xs">Recent</h3>
          <div className="picker-tile-grid">{recentModes.map(tile)}</div>
        </section>
      )}
      <nav aria-label="Piece families" className="picker-tile-grid">
        {pickerFamilyNames.map((name) => (
          <Button
            key={name}
            variant={family === name && !query.trim() ? 'outline' : 'ghost'}
            aria-pressed={family === name && !query.trim()}
            className="h-auto min-h-11 flex-col gap-1 whitespace-normal px-1 py-2 text-center text-xs leading-tight"
            onClick={() => {
              setFamily(name)
              setQuery('')
            }}
          >
            <PiecePickerIcon id="" family={name} />
            {name}
          </Button>
        ))}
      </nav>
      <div className="grid gap-2">
        {groups.map(({ family: name, heading, modes }) => (
          <section key={`${name}:${heading}`} aria-label={heading ?? name}>
            {(heading || query.trim()) && (
              <h3 className="text-muted-foreground text-xs">
                {query.trim() && heading
                  ? `${name} · ${heading}`
                  : (heading ?? name)}
              </h3>
            )}
            <div className="picker-tile-grid">{modes.map(tile)}</div>
          </section>
        ))}
        {!groups.length && (
          <p className="text-muted-foreground text-sm">No available pieces.</p>
        )}
      </div>
      {/* Where the VC pieces are. It stays once on, so it can be undone. */}
      {(query.trim() ? !includeVC : family === 'Ship and gear') && (
        <CommunityContentSwitch
          compact
          checked={includeVC}
          onCheckedChange={setIncludeVC}
        />
      )}
      {constrained && (
        <Button variant="outline" onClick={() => editConstraints(true)}>
          Edit Constraints
        </Button>
      )}
    </div>
  )
}

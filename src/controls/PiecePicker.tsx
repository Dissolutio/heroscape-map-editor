import { categoryLabel } from '../data/categoryIcons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useState } from 'react'
import {
  buildPickerGroups,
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
import { PiecePickerTile } from './PiecePickerTile'
import { isPickerModeAvailable, matchesPieceSearch } from './piecePickerOptions'
import { useHotkeyConfig } from './useHotkeyConfig'

/** The desktop dock's search. The families are the dock's own buttons. */
export function PiecePicker({
  choose,
  recent,
}: {
  choose: (mode: string) => void
  recent: string[]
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
  const sections = pickerFamilyNames.flatMap((name) => {
    const modes = [
      ...new Set(
        buildPickerGroups
          .filter((group) => group.family === name)
          .flatMap((group) => group.ids)
          .map((id) => piecesSoFar[id]?.landPrefix ?? id),
      ),
    ].filter(visible)
    return modes.length ? [{ name, modes }] : []
  })
  const recentModes = recent.filter(available)
  return (
    <div className="grid gap-2 p-2 pt-0">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-card pt-1 pb-1">
        <Input
          className="min-w-40 flex-1"
          aria-label="Search pieces"
          placeholder="Search pieces"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <CommunityContentSwitch
          compact
          checked={includeVC}
          onCheckedChange={setIncludeVC}
        />
        {constrained && (
          <Button variant="outline" onClick={() => editConstraints(true)}>
            Edit Constraints
          </Button>
        )}
      </div>
      {recentModes.length > 0 && !query.trim() && (
        <section aria-label="Recent pieces">
          <h3 className="text-muted-foreground text-xs">Recent</h3>
          <div className="picker-tile-grid">{recentModes.map(tile)}</div>
        </section>
      )}
      <div className="grid gap-2">
        {sections.map(({ name, modes }) => (
          <section key={name} aria-label={categoryLabel(name, includeVC)}>
            <h3 className="text-muted-foreground text-xs">
              {categoryLabel(name, includeVC)}
            </h3>
            <div className="picker-tile-grid">{modes.map(tile)}</div>
          </section>
        ))}
        {!sections.length && (
          <p className="text-muted-foreground text-sm">No available pieces.</p>
        )}
      </div>
    </div>
  )
}

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { useSnackbar } from 'notistack'
import { terrainSetsByShortID } from '../data/terrainSets'
import type { TerrainConstraintSource } from '../types'
import { parsePieceInventoryFile } from '../utils/piece-inventory'
import {
  getTerrainSetCounts,
  getTerrainSetPickerGroup,
  getTerrainSetsUsed,
  type TerrainSetPickerGroup,
} from '../utils/terrain-set-picker'
import { getTerrainSetsForEra } from '../utils/terrain-set-utils'
import { CommunityContentSwitch } from './CommunityContentSwitch'
import type { TerrainSetConstraintDraft } from './useTerrainSetConstraintDraft'

type Props = {
  draft: TerrainSetConstraintDraft
  onSetsUsedChange: (setsUsed: string[]) => void
  onSourceChange: (source: TerrainConstraintSource) => void
  onIncludeVCContentChange: (include: boolean) => void
  onInventoryFileChange: (
    inventory: Record<string, number>,
    fileName: string,
  ) => void
}

const eraOptions = [
  { value: 'contemporary', label: 'Contemporary' },
  { value: 'classic', label: 'Classic' },
  { value: 'community', label: 'Community' },
] as const

const pickerGroups: {
  value: TerrainSetPickerGroup
  label: string
}[] = [
  { value: 'masterSets', label: 'Master sets' },
  { value: 'battleBoxes', label: 'Battle boxes' },
  { value: 'terrainExpansions', label: 'Terrain expansions' },
  { value: 'kitsAndPromos', label: 'Kits and promos' },
]

export function InputSetsUsedCard({
  draft,
  onSetsUsedChange,
  onSourceChange,
  onIncludeVCContentChange,
  onInventoryFileChange,
}: Props) {
  const [selectedEra, setSelectedEra] =
    React.useState<(typeof eraOptions)[number]['value']>('contemporary')
  const [showSourceOptions, setShowSourceOptions] = React.useState(false)
  const [announcement, setAnnouncement] = React.useState('')
  const tileRefs = React.useRef(new Map<string, HTMLButtonElement>())
  const eraRefs = React.useRef(new Map<string, HTMLButtonElement>())
  const pendingFocus = React.useRef<
    { type: 'tile' | 'era'; id: string } | undefined
  >()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const { enqueueSnackbar } = useSnackbar()
  const setCounts = React.useMemo(
    () => getTerrainSetCounts(draft.setsUsed),
    [draft.setsUsed],
  )
  const terrainSets = React.useMemo(
    () =>
      getTerrainSetsForEra(
        selectedEra,
        selectedEra === 'community' || draft.includeVCContent,
      ),
    [selectedEra, draft.includeVCContent],
  )
  const pickedSets = React.useMemo(
    () =>
      Object.values(terrainSetsByShortID)
        .filter((set) => (setCounts[set.id] ?? 0) > 0)
        .sort((setA, setB) => setA.name.localeCompare(setB.name)),
    [setCounts],
  )
  const selectedSetCountForEra = (era: (typeof eraOptions)[number]['value']) =>
    Object.values(terrainSetsByShortID).reduce(
      (total, set) =>
        set.era === era ? total + (setCounts[set.id] ?? 0) : total,
      0,
    )

  React.useLayoutEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    const target =
      pending.type === 'tile'
        ? tileRefs.current.get(pending.id)
        : eraRefs.current.get(pending.id)
    target?.focus()
    pendingFocus.current = undefined
  }, [draft.setsUsed])

  const addSet = (setID: string) => {
    const nextCounts = { ...setCounts, [setID]: (setCounts[setID] ?? 0) + 1 }
    const set = terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
    onSetsUsedChange(getTerrainSetsUsed(nextCounts))
    if (set && 'isVC' in set && set.isVC) {
      onIncludeVCContentChange(true)
    }
    setAnnouncement(
      `${set?.name ?? 'Terrain set'} selected, ${nextCounts[setID]} selected.`,
    )
  }

  const removeSet = (setID: string) => {
    const set = terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
    const nextCount = Math.max(0, (setCounts[setID] ?? 0) - 1)
    const nextCounts = { ...setCounts, [setID]: nextCount }
    if (nextCount === 0) pendingFocus.current = { type: 'tile', id: setID }
    onSetsUsedChange(getTerrainSetsUsed(nextCounts))
    setAnnouncement(
      nextCount > 0
        ? `${set?.name ?? 'Terrain set'}: ${nextCount} selected.`
        : `${set?.name ?? 'Terrain set'} removed.`,
    )
  }

  const handleInventoryFileImport = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      const { inventory, importedRows } = await parsePieceInventoryFile(file)
      if (importedRows === 0) {
        enqueueSnackbar({
          message: 'No valid inventory rows found in file',
          variant: 'warning',
        })
        return
      }

      onInventoryFileChange(inventory, file.name)
      setShowSourceOptions(false)
      enqueueSnackbar({
        message: `Loaded terrain constraints from ${file.name}`,
        variant: 'success',
      })
    } catch (error) {
      enqueueSnackbar({
        message: `Failed to load terrain constraint file: ${(error as Error).message}`,
        variant: 'error',
      })
    } finally {
      event.target.value = ''
    }
  }

  const chooseInventoryFile = () => {
    setShowSourceOptions(false)
    fileInputRef.current?.click()
  }

  const activeInventorySource =
    draft.source === 'personalInventory' || draft.source === 'inventoryFile'

  return (
    <section aria-labelledby="terrain-sets-heading" className="space-y-4">
      <h2 id="terrain-sets-heading" className="m-0 font-semibold text-lg">
        Terrain sets
      </h2>

      {activeInventorySource && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            {draft.source === 'personalInventory'
              ? 'My inventory is active.'
              : `Inventory file is active${draft.customConstraintInventoryFileName ? `: ${draft.customConstraintInventoryFileName}` : '.'}`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() =>
              onSourceChange(draft.setsUsed.length > 0 ? 'setsUsed' : 'none')
            }
          >
            Use terrain sets instead
          </Button>
        </div>
      )}

      <div>
        <h3 className="mb-2 font-medium text-sm">Your picks</h3>
        {pickedSets.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {pickedSets.map((set) => {
              const count = setCounts[set.id] ?? 0
              return (
                <Button
                  key={set.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-11 whitespace-normal text-left"
                  aria-label={`Show ${set.name}, ${count} selected`}
                  onClick={() => {
                    setSelectedEra(set.era)
                    requestAnimationFrame(() =>
                      tileRefs.current.get(set.id)?.focus(),
                    )
                  }}
                >
                  {set.name}
                  {count > 1 ? ` × ${count}` : ''}
                </Button>
              )
            })}
            <Button
              type="button"
              variant="plain"
              size="sm"
              className="min-h-11"
              onClick={() => {
                onSetsUsedChange([])
                setAnnouncement('All terrain set picks cleared.')
                pendingFocus.current = { type: 'era', id: selectedEra }
              }}
            >
              Clear
            </Button>
          </div>
        ) : (
          <p className="m-0 text-muted-foreground text-sm">
            No limits. Tap the sets you want to build with.
          </p>
        )}
      </div>

      <div>
        <fieldset className="m-0 grid grid-cols-3 gap-2 border-0 p-0">
          <legend className="sr-only">Terrain set eras</legend>
          {eraOptions.map(({ value, label }) => {
            const isSelected = selectedEra === value
            const count = selectedSetCountForEra(value)
            return (
              <Button
                key={value}
                ref={(element) => {
                  if (element) eraRefs.current.set(value, element)
                  else eraRefs.current.delete(value)
                }}
                type="button"
                variant={isSelected ? 'default' : 'outline'}
                className="min-h-11 whitespace-normal px-2 text-xs sm:text-sm"
                aria-pressed={isSelected}
                aria-label={`${label}${isSelected ? ', chosen era' : ''}`}
                onClick={() => setSelectedEra(value)}
              >
                {label}
                {count > 0 ? ` · ${count}` : ''}
              </Button>
            )
          })}
        </fieldset>
      </div>

      {selectedEra === 'community' && (
        <CommunityContentSwitch
          checked={draft.includeVCContent}
          onCheckedChange={onIncludeVCContentChange}
        />
      )}

      <div className="space-y-4">
        {pickerGroups.map(({ value, label }) => {
          const sets = terrainSets.filter(
            (set) => getTerrainSetPickerGroup(set) === value,
          )
          if (sets.length === 0) return null
          return (
            <section key={value} aria-label={label}>
              <h3 className="mb-2 font-medium text-sm">{label}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {sets.map((set) => {
                  const count = setCounts[set.id] ?? 0
                  return (
                    <div
                      key={set.id}
                      className="grid min-h-[88px] grid-rows-[minmax(44px,1fr)_44px] overflow-hidden rounded-md border border-border bg-background"
                    >
                      <button
                        ref={(element) => {
                          if (element) tileRefs.current.set(set.id, element)
                          else tileRefs.current.delete(set.id)
                        }}
                        type="button"
                        className={`min-h-11 whitespace-normal break-words px-2 py-1 text-left text-xs leading-tight focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring ${
                          count > 0
                            ? 'bg-primary/15 text-foreground'
                            : 'hover:bg-accent'
                        }`}
                        aria-label={`Add one ${set.name}, ${count} selected`}
                        onClick={() => addSet(set.id)}
                      >
                        <span
                          aria-hidden="true"
                          className="mb-1 size-5 shrink-0"
                        />
                        <span>{set.name}</span>
                      </button>
                      <div className="grid grid-cols-[1fr_44px] items-center">
                        <span className="px-2 text-muted-foreground text-xs">
                          {count > 0 ? `${count} selected` : ''}
                        </span>
                        {count > 0 ? (
                          <Button
                            type="button"
                            variant="plain"
                            className="size-11 min-h-11 rounded-none p-0 text-lg"
                            aria-label={`Remove one ${set.name}, ${count} selected`}
                            onClick={() => removeSet(set.id)}
                          >
                            −
                          </Button>
                        ) : (
                          <span aria-hidden="true" className="size-11" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => setShowSourceOptions((open) => !open)}
          aria-expanded={showSourceOptions}
        >
          {activeInventorySource
            ? 'Change constraint source'
            : 'Limit by something else'}
        </Button>
        {showSourceOptions && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => {
                onSourceChange('personalInventory')
                setShowSourceOptions(false)
              }}
            >
              My inventory
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={chooseInventoryFile}
            >
              Inventory file (.csv or .tsv)
            </Button>
          </div>
        )}
        {draft.source === 'inventoryFile' && (
          <div className="flex flex-wrap items-center gap-2">
            {draft.customConstraintInventoryFileName && (
              <span className="text-muted-foreground text-sm">
                {draft.customConstraintInventoryFileName}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11"
              onClick={() => fileInputRef.current?.click()}
            >
              {draft.customConstraintInventoryFileName
                ? 'Replace inventory file'
                : 'Choose inventory file'}
            </Button>
            {!draft.customConstraintInventoryFileName && (
              <Alert severity="warning" className="mt-2">
                Load a `.csv` or `.tsv` inventory file to activate file-based
                terrain constraints.
              </Alert>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        hidden
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        onChange={handleInventoryFileImport}
      />
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </section>
  )
}

import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import { cn } from '@/lib/utils'
import { terrainSetsByShortID } from '../data/terrainSets'
import type { TerrainConstraintSource } from '../types'
import {
  describeInventoryImport,
  type InventoryImportResult,
  parsePieceInventoryFile,
} from '../utils/piece-inventory'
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
  // Shown here: snackbars appear behind the open dialog.
  const [importResult, setImportResult] =
    React.useState<InventoryImportResult>()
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
    setImportResult(undefined)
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
    setImportResult(undefined)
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
      const parsed = await parsePieceInventoryFile(file)
      setImportResult(
        describeInventoryImport(
          parsed,
          `Loaded terrain constraints from ${file.name}.`,
        ),
      )
      if (parsed.importedRows === 0) return

      onInventoryFileChange(parsed.inventory, file.name)
      setShowSourceOptions(false)
    } catch (error) {
      setImportResult({
        severity: 'error',
        message: `Failed to load terrain constraint file: ${(error as Error).message}`,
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
    <section aria-label="Terrain sets" className="space-y-4">
      {importResult && (
        <Alert severity={importResult.severity}>{importResult.message}</Alert>
      )}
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
            onClick={() => {
              setImportResult(undefined)
              onSourceChange(draft.setsUsed.length > 0 ? 'setsUsed' : 'none')
            }}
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
          // As tall as a pick, so the first pick doesn't move the era buttons
          <p className="m-0 flex min-h-11 items-center text-muted-foreground text-sm">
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
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {sets.map((set) => {
                  const count = setCounts[set.id] ?? 0
                  return (
                    // One short row, so a whole era fits with little scrolling.
                    // The name keeps to 4 lines at most beside "−" and the
                    // count, so picking a set doesn't resize its tile.
                    <div
                      key={set.id}
                      className={cn(
                        'flex min-h-14 overflow-hidden rounded-md border',
                        count > 0
                          ? 'border-primary bg-primary/15'
                          : 'border-border bg-background',
                      )}
                    >
                      {count > 0 && (
                        <button
                          type="button"
                          className="w-11 shrink-0 border-border border-r text-lg hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
                          aria-label={`Remove one ${set.name}, ${count} selected`}
                          onClick={() => removeSet(set.id)}
                        >
                          −
                        </button>
                      )}
                      <button
                        ref={(element) => {
                          if (element) tileRefs.current.set(set.id, element)
                          else tileRefs.current.delete(set.id)
                        }}
                        type="button"
                        className="flex min-w-0 grow items-center gap-1 px-2 text-left text-xs leading-[14px] hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2"
                        aria-label={`Add one ${set.name}, ${count} selected`}
                        onClick={() => addSet(set.id)}
                      >
                        <span className="min-w-0 grow">{set.name}</span>
                        {count > 0 && (
                          <span
                            aria-hidden="true"
                            className="shrink-0 font-semibold text-base text-primary"
                          >
                            {count}
                          </span>
                        )}
                      </button>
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
                setImportResult(undefined)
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

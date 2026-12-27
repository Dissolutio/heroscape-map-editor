import * as React from 'react'
import { Button } from '@/components/ui/button'
import { Alert } from '@/components/ui/misc'
import type { TerrainConstraintSource } from '../types'
import {
  describeInventoryImport,
  type InventoryImportResult,
  parsePieceInventoryFile,
} from '../utils/piece-inventory'
import { TerrainSetPicker } from './TerrainSetPicker'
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

export function InputSetsUsedCard({
  draft,
  onSetsUsedChange,
  onSourceChange,
  onIncludeVCContentChange,
  onInventoryFileChange,
}: Props) {
  const [showSourceOptions, setShowSourceOptions] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  // Shown here: snackbars appear behind the open dialog.
  const [importResult, setImportResult] =
    React.useState<InventoryImportResult>()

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

      <TerrainSetPicker
        setsUsed={draft.setsUsed}
        includeVCContent={draft.includeVCContent}
        onSetsUsedChange={(setsUsed) => {
          setImportResult(undefined)
          onSetsUsedChange(setsUsed)
        }}
        onIncludeVCContentChange={onIncludeVCContentChange}
        emptyText="No limits. Tap the sets you want to build with."
      />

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
    </section>
  )
}

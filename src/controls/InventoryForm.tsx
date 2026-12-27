import { type ChangeEvent, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogBody, DialogFooter } from '@/components/ui/dialog'
import { TextField } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { useSnackbar } from 'notistack'
import { unparse } from 'papaparse'
import { piecesSoFar } from '../data/pieces'
import { terrainSetsByShortID } from '../data/terrainSets'
import { isPieceOfferedForVC } from '../data/vcContent'
import { applySetPicks } from '../inventory/applySetPicks'
import { blankPieceInventory } from '../inventory/blankInventory'
import { FormSection } from '../layout/FormSection'
import { SetPickerDialog } from '../layout/SetPickerDialog'
import { TerrainSetPicker } from '../layout/TerrainSetPicker'
import { LS_KEYS } from '../local-storage/keys'
import { useLocalPieceInventory } from '../local-storage/useLocalPieceInventory'
import { useLocalStorage } from '../local-storage/useLocalStorage'
import useBoundStore from '../store/store'
import type { PieceInventory } from '../types'
import {
  describeInventoryImport,
  type InventoryImportResult,
  parsePieceInventoryFile,
} from '../utils/piece-inventory'
import { describeTerrainSets } from '../utils/terrain-set-picker'

const getPieceTitle = (pieceID: string) =>
  piecesSoFar[pieceID]?.title ?? pieceID

const InventoryForm = ({ onClose }: { onClose: () => void }) => {
  const { enqueueSnackbar } = useSnackbar()
  const { pieceInventory, setPieceInventory } = useLocalPieceInventory()
  const [storedSets, setStoredSets] = useLocalStorage<string[]>(
    LS_KEYS.myTerrainSets,
    [],
  )
  const savedSets = useMemo(
    () =>
      Array.isArray(storedSets)
        ? storedSets.filter((setID) => setID in terrainSetsByShortID)
        : [],
    [storedSets],
  )

  // Nothing is saved until Save, so Cancel leaves the inventory as it was
  const [draft, setDraft] = useState(() => ({
    sets: savedSets,
    inventory: pieceInventory,
  }))
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isAdjusting, setIsAdjusting] = useState(false)
  // Shown in the form: snackbars appear behind the open dialog
  const [importResult, setImportResult] = useState<InventoryImportResult>()

  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  // VC pieces are listed only with Include VC unit/terrain data on; their
  // counts stay in the inventory either way.
  const pieceIDs = useMemo(
    () =>
      Object.keys(blankPieceInventory)
        .filter((pieceID) => isPieceOfferedForVC(pieceID, includeVCContent))
        .sort((a, b) => getPieceTitle(a).localeCompare(getPieceTitle(b))),
    [includeVCContent],
  )
  const ownedPieceIDs = pieceIDs.filter(
    (pieceID) => (draft.inventory[pieceID] ?? 0) > 0,
  )
  const totalPieces = ownedPieceIDs.reduce(
    (sum, pieceID) => sum + (draft.inventory[pieceID] ?? 0),
    0,
  )
  const hasChanges =
    draft.sets.join() !== savedSets.join() ||
    Object.keys(blankPieceInventory).some(
      (pieceID) =>
        (draft.inventory[pieceID] ?? 0) !== (pieceInventory[pieceID] ?? 0),
    )

  const setsSummary =
    draft.sets.length > 0
      ? `Your sets: ${describeTerrainSets(draft.sets)}.`
      : totalPieces > 0
        ? 'No sets listed for the pieces below. Sets you choose are added on top of them.'
        : 'No sets yet. Choose the ones you own.'

  const changeSets = (sets: string[]) =>
    setDraft((current) => ({
      sets,
      inventory: applySetPicks(current.inventory, current.sets, sets),
    }))

  const changePieceCount = (pieceID: string, value: string) => {
    const count = Number.parseInt(value, 10)
    setDraft((current) => ({
      ...current,
      inventory: {
        ...current.inventory,
        [pieceID]: Number.isNaN(count) ? 0 : Math.max(0, count),
      },
    }))
  }

  const handleSave = () => {
    setPieceInventory(draft.inventory)
    setStoredSets(draft.sets)
    enqueueSnackbar({ message: 'Saved your inventory', variant: 'success' })
    onClose()
  }

  const handleDownload = (delimiter: ',' | '\t') => {
    const fileSuffix = delimiter === '\t' ? 'tsv' : 'csv'
    const rows = pieceIDs.map((pieceID) => ({
      ID: pieceID,
      Title: getPieceTitle(pieceID),
      Count: draft.inventory[pieceID] ?? 0,
    }))
    const serialized = unparse(rows, {
      header: true,
      delimiter,
      newline: '\n',
    })
    const blobType =
      delimiter === '\t' ? 'text/tab-separated-values' : 'text/csv'
    const blob = new Blob([serialized], { type: `${blobType};charset=utf-8;` })
    const objectUrl = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = objectUrl
    anchor.download = `hexoscape-piece-inventory.${fileSuffix}`
    anchor.click()
    URL.revokeObjectURL(objectUrl)
    enqueueSnackbar({
      message: `Downloaded personal inventory as .${fileSuffix.toUpperCase()}`,
      variant: 'success',
    })
  }

  const handleFileImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return

    try {
      const parsed = await parsePieceInventoryFile(file)
      setImportResult(
        describeInventoryImport(
          parsed,
          `Loaded ${file.name}. Save to keep it.`,
        ),
      )
      if (parsed.importedRows === 0) return
      // A file lists pieces, not sets
      setDraft({ sets: [], inventory: parsed.inventory })
    } catch (error) {
      setImportResult({
        severity: 'error',
        message: `Failed to load inventory file: ${(error as Error).message}`,
      })
    } finally {
      input.value = ''
    }
  }

  return (
    <>
      <DialogBody>
        <FormSection
          title="Terrain sets"
          description="The quickest way to list what you own."
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 min-w-0 text-sm">{setsSummary}</p>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => setIsPickerOpen(true)}
            >
              Choose sets
            </Button>
          </div>
          <SetPickerDialog
            title="Your terrain sets"
            open={isPickerOpen}
            onOpenChange={setIsPickerOpen}
          >
            <TerrainSetPicker
              setsUsed={draft.sets}
              includeVCContent={includeVCContent}
              onSetsUsedChange={changeSets}
              onIncludeVCContentChange={toggleIncludeVCContent}
              emptyText="Tap the sets you own."
            />
          </SetPickerDialog>
        </FormSection>

        <FormSection
          title="Pieces"
          description={`${totalPieces} pieces, ${ownedPieceIDs.length} types.`}
        >
          <Button
            variant="outline"
            className="mb-3 min-h-11"
            aria-expanded={isAdjusting}
            onClick={() => setIsAdjusting(!isAdjusting)}
          >
            {isAdjusting ? 'Done adjusting' : 'Adjust piece counts'}
          </Button>
          {isAdjusting ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pieceIDs.map((pieceID) => (
                <TextField
                  key={pieceID}
                  label={getPieceTitle(pieceID)}
                  type="number"
                  size="sm"
                  value={draft.inventory[pieceID] ?? 0}
                  onChange={(event) =>
                    changePieceCount(pieceID, event.target.value)
                  }
                  min={0}
                  step={1}
                />
              ))}
            </div>
          ) : (
            <ul className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-1 p-0 sm:grid-cols-2">
              {ownedPieceIDs.map((pieceID) => (
                <li
                  key={pieceID}
                  className="flex justify-between gap-2 text-sm"
                >
                  <span className="truncate">{getPieceTitle(pieceID)}</span>
                  <span className="font-bold">{draft.inventory[pieceID]}</span>
                </li>
              ))}
            </ul>
          )}
        </FormSection>

        <FormSection title="Files and reset">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => handleDownload(',')}>
              Download CSV
            </Button>
            <Button variant="outline" onClick={() => handleDownload('\t')}>
              Download TSV
            </Button>
            <Button
              variant="outline"
              // biome-ignore lint/a11y/noLabelWithoutControl: the file input is inside
              render={<label />}
              nativeButton={false}
            >
              Load CSV or TSV
              <input
                hidden
                type="file"
                accept=".csv,.tsv,text/csv,text/tab-separated-values"
                onChange={handleFileImport}
              />
            </Button>
            <Button
              variant="warning-outline"
              onClick={() => {
                setImportResult(undefined)
                setDraft({ sets: [], inventory: blankPieceInventory })
              }}
            >
              Clear inventory
            </Button>
          </div>
          {importResult && (
            <Alert severity={importResult.severity} className="mt-3">
              {importResult.message}
            </Alert>
          )}
        </FormSection>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onClose}>Cancel</Button>
        <Button disabled={!hasChanges} onClick={handleSave}>
          Save
        </Button>
      </DialogFooter>
    </>
  )
}

export default InventoryForm

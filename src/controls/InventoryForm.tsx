import { type ChangeEvent, useMemo, useState } from 'react'
import { Button, ButtonGroup } from '@/components/ui/button'
import { TextField } from '@/components/ui/input'
import { Alert, Separator } from '@/components/ui/misc'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useSnackbar } from 'notistack'
import { unparse } from 'papaparse'
import { piecesSoFar } from '../data/pieces'
import { isPieceOfferedForVC } from '../data/vcContent'
import { CommunityContentSwitch } from '../layout/CommunityContentSwitch'
import useBoundStore from '../store/store'
import { blankPieceInventory } from '../inventory/blankInventory'
import { useLocalPieceInventory } from '../local-storage/useLocalPieceInventory'
import {
  getTerrainSetsForEra,
  type TerrainSet,
} from '../utils/terrain-set-utils.ts'
import {
  describeInventoryImport,
  type InventoryImportResult,
  parsePieceInventoryFile,
} from '../utils/piece-inventory'
import type { PieceInventory } from '../types'

const twoColumnGrid = 'grid grid-cols-1 gap-2 sm:grid-cols-2'

const getPieceTitle = (pieceID: string) =>
  piecesSoFar[pieceID]?.title ?? pieceID

const sumInventory = (inventory: PieceInventory) =>
  Object.values(inventory).reduce((sum, count) => sum + (count ?? 0), 0)

const InventoryForm = () => {
  const { enqueueSnackbar } = useSnackbar()
  const { clearPieceInventory, pieceInventory, setPieceInventory } =
    useLocalPieceInventory()

  // The builder is scratch space: nothing here touches the saved inventory
  // until the user submits it.
  const [draftInventory, setDraftInventory] =
    useState<PieceInventory>(pieceInventory)
  // Set counts only tally what the builder buttons added, since sets share
  // pieces and cannot be derived back out of a flat piece inventory.
  const [draftSetCounts, setDraftSetCounts] = useState<Record<string, number>>(
    {},
  )

  // Shown in the form: snackbars appear behind the open dialog.
  const [importResult, setImportResult] = useState<InventoryImportResult>()

  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  // VC pieces are listed only with Include VC unit/terrain data on; their
  // counts stay in the inventory either way.
  const inventoryPieceIDs = useMemo(
    () =>
      Object.keys(blankPieceInventory)
        .filter((pieceID) => isPieceOfferedForVC(pieceID, includeVCContent))
        .sort((a, b) => getPieceTitle(a).localeCompare(getPieceTitle(b))),
    [includeVCContent],
  )

  const pieceRows = inventoryPieceIDs.map((pieceID) => ({
    ID: pieceID,
    Title: getPieceTitle(pieceID),
    Count: pieceInventory[pieceID] ?? 0,
  }))

  const totalPieces = sumInventory(pieceInventory)
  const totalDraftPieces = sumInventory(draftInventory)
  const ownedPieceIDs = inventoryPieceIDs.filter(
    (pieceID) => (pieceInventory[pieceID] ?? 0) > 0,
  )
  const isDraftDifferent = inventoryPieceIDs.some(
    (pieceID) =>
      (draftInventory[pieceID] ?? 0) !== (pieceInventory[pieceID] ?? 0),
  )

  // Group the terrain set buttons by era while keeping the shared type/date ordering.
  const contemporaryTerrainSets = useMemo(
    () => getTerrainSetsForEra('contemporary', includeVCContent),
    [includeVCContent],
  )

  const classicTerrainSets = useMemo(
    () => getTerrainSetsForEra('classic', includeVCContent),
    [includeVCContent],
  )
  const communityTerrainSets = useMemo(
    () => getTerrainSetsForEra('community', includeVCContent),
    [includeVCContent],
  )

  // Convert a set inventory into readable tooltip lines so users can inspect
  // exactly what will be added or removed before clicking a button.
  const getTerrainContentsText = (
    terrainSetInventory: Record<string, number>,
  ) => {
    return Object.entries(terrainSetInventory)
      .filter(([, count]) => count > 0)
      .sort(([pieceIDA], [pieceIDB]) =>
        getPieceTitle(pieceIDA).localeCompare(getPieceTitle(pieceIDB)),
      )
      .map(([pieceID, count]) => `${count}x ${getPieceTitle(pieceID)}`)
      .join('\n')
  }

  const addDraftSet = (terrainSet: TerrainSet) => {
    setDraftInventory((previous) => {
      const next: PieceInventory = { ...previous }
      for (const [pieceID, count] of Object.entries(terrainSet.inventory)) {
        next[pieceID] = (previous[pieceID] ?? 0) + (count ?? 0)
      }
      return next
    })
    setDraftSetCounts((previous) => ({
      ...previous,
      [terrainSet.id]: (previous[terrainSet.id] ?? 0) + 1,
    }))
  }

  const removeDraftSet = (terrainSet: TerrainSet) => {
    if ((draftSetCounts[terrainSet.id] ?? 0) <= 0) {
      return
    }
    setDraftInventory((previous) => {
      const next: PieceInventory = { ...previous }
      for (const [pieceID, count] of Object.entries(terrainSet.inventory)) {
        next[pieceID] = Math.max((previous[pieceID] ?? 0) - (count ?? 0), 0)
      }
      return next
    })
    setDraftSetCounts((previous) => ({
      ...previous,
      [terrainSet.id]: Math.max((previous[terrainSet.id] ?? 0) - 1, 0),
    }))
  }

  const renderTerrainSetCard = (terrainSet: TerrainSet) => {
    const tooltipText = `${terrainSet.name} · ${terrainSet.setType}\n${getTerrainContentsText(terrainSet.inventory)}`
    const setCount = draftSetCounts[terrainSet.id] ?? 0

    return (
      <div
        key={terrainSet.id}
        className={cn(
          'flex items-center gap-2 rounded-md border p-2',
          setCount > 0 ? 'border-primary' : 'border-border',
        )}
      >
        <div
          className={cn(
            'min-w-11 text-center text-2xl leading-none',
            setCount > 0 ? 'text-primary' : 'text-muted-foreground/60',
          )}
        >
          {setCount}
        </div>
        <SimpleTooltip
          title={<span className="whitespace-pre-line">{tooltipText}</span>}
          delay={250}
        >
          <div className="min-w-0 grow">
            <p className="m-0 truncate text-sm" title={terrainSet.name}>
              {terrainSet.name}
            </p>
            <span className="text-muted-foreground text-xs">
              {terrainSet.name} &middot; {terrainSet.setType}
            </span>
          </div>
        </SimpleTooltip>
        <ButtonGroup>
          <Button
            size="sm"
            aria-label={`Remove one ${terrainSet.name} set`}
            disabled={setCount <= 0}
            onClick={() => removeDraftSet(terrainSet)}
          >
            &minus;
          </Button>
          <Button
            size="sm"
            aria-label={`Add one ${terrainSet.name} set`}
            onClick={() => addDraftSet(terrainSet)}
          >
            +
          </Button>
        </ButtonGroup>
      </div>
    )
  }

  const updateDraftPieceCount = (pieceID: string, valueRaw: string) => {
    const nextCount = Number.parseInt(valueRaw, 10)
    setDraftInventory((previous) => ({
      ...previous,
      [pieceID]: Number.isNaN(nextCount) ? 0 : Math.max(0, nextCount),
    }))
  }

  const startDraftFromBlank = () => {
    setImportResult(undefined)
    setDraftInventory(blankPieceInventory)
    setDraftSetCounts({})
  }

  const startDraftFromCurrentInventory = () => {
    setImportResult(undefined)
    setDraftInventory(pieceInventory)
    setDraftSetCounts({})
  }

  const submitDraftInventory = () => {
    setImportResult(undefined)
    setPieceInventory(draftInventory)
    enqueueSnackbar({
      message: `Saved ${totalDraftPieces} pieces as your inventory`,
      variant: 'success',
    })
  }

  const handleClearCurrentInventory = () => {
    clearPieceInventory()
    enqueueSnackbar({
      message: 'Cleared your current inventory',
      variant: 'success',
    })
  }

  const handleDownloadInventory = (delimiter: ',' | '\t') => {
    const fileSuffix = delimiter === '\t' ? 'tsv' : 'csv'
    const serialized = unparse(pieceRows, {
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

  const handleInventoryFileImport = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }

    try {
      const parsed = await parsePieceInventoryFile(file)
      setImportResult(
        describeInventoryImport(
          parsed,
          `Loaded ${file.name} into the builder below. Submit it to save.`,
        ),
      )
      if (parsed.importedRows === 0) return

      setDraftInventory(parsed.inventory)
      setDraftSetCounts({})
    } catch (error) {
      setImportResult({
        severity: 'error',
        message: `Failed to load inventory file: ${(error as Error).message}`,
      })
    } finally {
      event.target.value = ''
    }
  }

  return (
    <div>
      <div className="grid gap-4 p-2">
        <h3 className="m-0 font-medium text-xl">Your Current Inventory</h3>
        <p className="m-0 text-muted-foreground text-sm">
          This is the collection the app uses right now: {totalPieces} pieces
          across {ownedPieceIDs.length} piece types.
        </p>

        <div className="rounded-md border border-border p-2">
          {ownedPieceIDs.length === 0 ? (
            <p className="m-0 text-muted-foreground text-sm">
              Your inventory is empty. Build one below and submit it.
            </p>
          ) : (
            <div className={twoColumnGrid}>
              {ownedPieceIDs.map((pieceID) => (
                <div key={pieceID} className="flex justify-between gap-2">
                  <span className="truncate text-sm">
                    {getPieceTitle(pieceID)}
                  </span>
                  <span className="font-bold text-sm">
                    {pieceInventory[pieceID]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => handleDownloadInventory(',')}
          >
            Download CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => handleDownloadInventory('\t')}
          >
            Download TSV
          </Button>
          <Button
            variant="warning-outline"
            onClick={handleClearCurrentInventory}
          >
            Clear Current Inventory
          </Button>
        </div>

        <Separator />

        <h3 className="m-0 font-medium text-xl">Build a New Inventory</h3>
        <p className="m-0 text-muted-foreground text-sm">
          Add terrain sets and fine-tune piece counts here. Nothing changes your
          current inventory until you submit.
        </p>
        <CommunityContentSwitch
          checked={includeVCContent}
          onCheckedChange={toggleIncludeVCContent}
        />

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={startDraftFromBlank}>
            Start Blank
          </Button>
          <Button variant="outline" onClick={startDraftFromCurrentInventory}>
            Start From Current Inventory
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
              onChange={handleInventoryFileImport}
            />
          </Button>
        </div>
        {importResult && (
          <Alert severity={importResult.severity}>{importResult.message}</Alert>
        )}

        <div className="sticky top-0 z-[1] flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card p-2">
          <p className="m-0 text-sm">
            Builder total: <strong>{totalDraftPieces}</strong> pieces
            {isDraftDifferent ? ' (unsaved changes)' : ' (matches current)'}
          </p>
          <Button
            variant="default"
            disabled={!isDraftDifferent}
            onClick={submitDraftInventory}
          >
            Submit As My Inventory
          </Button>
        </div>

        <h4 className="m-0 font-normal text-base">
          Add or Remove Terrain Sets
        </h4>
        <h5 className="m-0 font-medium text-muted-foreground text-sm">
          Contemporary
        </h5>
        <div className={twoColumnGrid}>
          {contemporaryTerrainSets.map(renderTerrainSetCard)}
        </div>

        <h5 className="m-0 font-medium text-muted-foreground text-sm">
          Classic
        </h5>
        <div className={twoColumnGrid}>
          {classicTerrainSets.map(renderTerrainSetCard)}
        </div>

        {includeVCContent && (
          <>
            <h5 className="m-0 font-medium text-muted-foreground text-sm">
              Community
            </h5>
            <div className={twoColumnGrid}>
              {communityTerrainSets.map(renderTerrainSetCard)}
            </div>
          </>
        )}

        <Separator />

        <h4 className="m-0 font-normal text-base">Builder Piece Counts</h4>
        <div className={cn(twoColumnGrid, 'pb-4')}>
          {inventoryPieceIDs.map((pieceID) => (
            <TextField
              key={pieceID}
              label={getPieceTitle(pieceID)}
              type="number"
              size="sm"
              value={draftInventory[pieceID] ?? 0}
              onChange={(event) =>
                updateDraftPieceCount(pieceID, event.target.value)
              }
              min={0}
              step={1}
              helperText={pieceID}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export default InventoryForm

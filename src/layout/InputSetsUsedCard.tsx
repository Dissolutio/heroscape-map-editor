import * as React from 'react'
import { Button, IconButton } from '@/components/ui/button'
import { ChoiceGroup, ControlLabel, Radio } from '@/components/ui/checkbox'
import { TextField } from '@/components/ui/input'
import { Alert, Card, Collapse } from '@/components/ui/misc'
import { cn } from '@/lib/utils'
import { useImportantSnackbar } from '@/utils/snackbar'
import useBoundStore from '../store/store'
import { FcExpand } from 'react-icons/fc'
import { countStringInArrayLoop, getSetsUsedText } from '../utils/map-utils'
import {
  getTerrainSetsForEra,
  type TerrainSet,
} from '../utils/terrain-set-utils.ts'
import type { TerrainConstraintSource } from '../types'
import { parsePieceInventoryFile } from '../utils/piece-inventory'

export const setsUsedInputNameForFormData = 'terrainSet'
type Props = {
  isCreateNewMap?: boolean
}
export function InputSetsUsedCard({ isCreateNewMap }: Props) {
  const hexMap = useBoundStore((state) => state.hexMap)
  const setsUsed = hexMap?.setsUsed ?? []
  const setsUsedText = getSetsUsedText(hexMap?.setsUsed ?? [])
  const terrainConstraintSource = useBoundStore(
    (state) => state.terrainConstraintSource,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (state) => state.customConstraintInventoryFileName,
  )
  const updateTerrainConstraintSource = useBoundStore(
    (state) => state.updateTerrainConstraintSource,
  )
  const updateCustomConstraintInventory = useBoundStore(
    (state) => state.updateCustomConstraintInventory,
  )
  const syncTerrainConstraintPenMode = useBoundStore(
    (state) => state.syncTerrainConstraintPenMode,
  )
  const [isSetUsedOpen, setIsSetUsedOpen] = React.useState(false)
  const { enqueueSnackbar, enqueueImportantSnackbar } = useImportantSnackbar()
  // Reuse the shared terrain set ordering so this dialog stays in sync with
  // the inventory screen.
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const contemporaryTerrainSets = React.useMemo(
    () => getTerrainSetsForEra('contemporary', includeVCContent),
    [includeVCContent],
  )
  const classicTerrainSets = React.useMemo(
    () => getTerrainSetsForEra('classic', includeVCContent),
    [includeVCContent],
  )
  const communityTerrainSets = React.useMemo(
    () => getTerrainSetsForEra('community', includeVCContent),
    [includeVCContent],
  )
  const toggleIsSetsUsedOpen = () => {
    setIsSetUsedOpen(!isSetUsedOpen)
  }
  const handleChangeConstraintSource = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const nextSource = event.target.value as TerrainConstraintSource
    updateTerrainConstraintSource(nextSource)
    syncTerrainConstraintPenMode()
  }

  const handleConstraintInventoryFileImport = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }

    try {
      const { inventory, importedRows } = await parsePieceInventoryFile(file)
      if (importedRows === 0) {
        enqueueImportantSnackbar({
          message: 'No valid inventory rows found in file',
          variant: 'warning',
        })
        return
      }

      updateCustomConstraintInventory({
        inventory,
        fileName: file.name,
      })
      updateTerrainConstraintSource('inventoryFile')
      syncTerrainConstraintPenMode()
      enqueueSnackbar({
        message: `Loaded terrain constraints from ${file.name}`,
        variant: 'success',
      })
    } catch (error) {
      enqueueImportantSnackbar({
        message: `Failed to load terrain constraint file: ${(error as Error).message}`,
        variant: 'error',
      })
    }

    event.target.value = ''
  }

  const setSourceActive = terrainConstraintSource === 'setsUsed'
  const renderTerrainSetInput = (set: TerrainSet) => {
    const isUsed =
      !isCreateNewMap && countStringInArrayLoop(setsUsed, set.id) > 0
    return (
      <TextField
        key={set.id}
        className="my-2"
        inputClassName={isUsed ? 'border-success' : 'border-primary'}
        defaultValue={
          isCreateNewMap ? 0 : countStringInArrayLoop(setsUsed, set.id)
        }
        min={0}
        disabled={!setSourceActive}
        name={`${setsUsedInputNameForFormData}${set.id}`}
        label={`${set.name} - ${set.setType}`}
        title={`${set.name} - ${set.setType}`}
        type="number"
      />
    )
  }
  const constraintSummaryText =
    terrainConstraintSource === 'personalInventory'
      ? 'Personal inventory constraints active'
      : terrainConstraintSource === 'inventoryFile'
        ? customConstraintInventoryFileName
          ? `Constraint inventory: ${customConstraintInventoryFileName}`
          : 'Constraint inventory file not loaded'
        : setsUsedText
  // const { isSmallScreenWidth, isMediumScreenWidth } = useMuiMediaQuery()
  // const fontSizeHeaderMapName =
  //   isSmallScreenWidth && setsUsedText > 32
  //     ? '0.6em'
  //     : isSmallScreenWidth
  //       ? '0.9em'
  //       : hexMap.name.length > 32
  //         ? '0.8em'
  //         : '1em'

  const constraintSources: ReadonlyArray<{
    value: TerrainConstraintSource
    label: string
  }> = [
    { value: 'none', label: 'No terrain constraints' },
    { value: 'setsUsed', label: 'Use terrain sets' },
    { value: 'personalInventory', label: 'Use my personal inventory' },
    { value: 'inventoryFile', label: 'Use an inventory file (.csv or .tsv)' },
  ]

  return (
    <Card className="border-[var(--sub-white)] bg-transparent">
      <div className="p-4">
        <Button onClick={toggleIsSetsUsedOpen}>
          {setsUsedText
            ? 'Edit terrain set constraints:'
            : 'Add terrain set constraints:'}
        </Button>
        {!isCreateNewMap && (
          <span
            title="Terrain constraints for this map"
            className="block max-h-[68px] grow overflow-hidden truncate px-4 text-left text-[var(--sub-white)]"
          >
            {constraintSummaryText}
          </span>
        )}
        {/* Kept mounted while closed: the set-count inputs are read from the
            surrounding form on submit. */}
        <Collapse open={isSetUsedOpen} keepMounted>
          <ChoiceGroup label="Constraint Source" className="mt-2">
            {constraintSources.map((source) => (
              <ControlLabel
                key={source.value}
                control={
                  <Radio
                    name="terrain-constraint-source"
                    value={source.value}
                    checked={terrainConstraintSource === source.value}
                    onChange={handleChangeConstraintSource}
                  />
                }
                label={source.label}
                className="text-base"
              />
            ))}
          </ChoiceGroup>

          {terrainConstraintSource === 'personalInventory' && (
            <Alert severity="info" className="mt-2">
              Terrain limits will follow your saved personal inventory and will
              not be added to the map&apos;s terrain set list.
            </Alert>
          )}

          <div className="mt-2 flex items-center gap-2">
            <Button
              variant="outline"
              // biome-ignore lint/a11y/noLabelWithoutControl: the file input is inside
              render={<label />}
              nativeButton={false}
            >
              Load Constraint Inventory
              <input
                hidden
                type="file"
                accept=".csv,.tsv,text/csv,text/tab-separated-values"
                onChange={handleConstraintInventoryFileImport}
              />
            </Button>
            {customConstraintInventoryFileName ? (
              <span className="text-muted-foreground text-sm">
                {customConstraintInventoryFileName}
              </span>
            ) : null}
          </div>

          {terrainConstraintSource === 'inventoryFile' &&
            !customConstraintInventoryFileName && (
              <Alert severity="warning" className="mt-2">
                Load a `.csv` or `.tsv` inventory file to activate file-based
                terrain constraints.
              </Alert>
            )}

          {!setSourceActive && (
            <Alert severity="info" className="mt-4">
              Terrain set counts are ignored while inventory-based constraints
              are active.
            </Alert>
          )}

          <h3 className="mt-2 mb-0 font-medium text-sm">Contemporary</h3>
          {contemporaryTerrainSets.map(renderTerrainSetInput)}

          <h3 className="mt-4 mb-0 font-medium text-sm">Classic</h3>
          {classicTerrainSets.map(renderTerrainSetInput)}
          {includeVCContent && (
            <>
              <h3 className="mt-4 mb-0 font-medium text-sm">Community</h3>
              {communityTerrainSets.map(renderTerrainSetInput)}
            </>
          )}
        </Collapse>
      </div>
      <div className="flex items-center p-2">
        <IconButton
          onClick={toggleIsSetsUsedOpen}
          aria-expanded={isSetUsedOpen}
          aria-label="show more"
          className={cn(
            'ml-auto transition-transform duration-150',
            isSetUsedOpen && 'rotate-180',
          )}
        >
          <FcExpand />
        </IconButton>
      </div>
    </Card>
  )
}

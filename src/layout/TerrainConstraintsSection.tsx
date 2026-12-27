import * as React from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { terrainSetsByShortID } from '../data/terrainSets'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { getTerrainSetCounts } from '../utils/terrain-set-picker'
import { FormSection } from './FormSection'
import { InputSetsUsedCard } from './InputSetsUsedCard'

type Props = React.ComponentProps<typeof InputSetsUsedCard>

/**
 * A short summary of the terrain constraints. The picker is tall, so it opens
 * in its own dialog. It edits the parent form's draft.
 */
export function TerrainConstraintsSection(props: Props) {
  const [isPickerOpen, setIsPickerOpen] = React.useState(false)
  const fullScreen = useMediaQuery('(max-width:900px)')
  const { source, setsUsed, customConstraintInventoryFileName } = props.draft

  const getSummary = () => {
    if (source === 'personalInventory') return 'Limited to my inventory.'
    if (source === 'inventoryFile') {
      return customConstraintInventoryFileName
        ? `Limited to the inventory file ${customConstraintInventoryFileName}.`
        : 'No inventory file chosen yet.'
    }
    const picks = Object.entries(getTerrainSetCounts(setsUsed)).map(
      ([setID, count]) => {
        const name =
          terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
            ?.name ?? setID
        return count > 1 ? `${name} × ${count}` : name
      },
    )
    return picks.length > 0
      ? `Limited to: ${picks.join(', ')}.`
      : 'No limits. All terrain is available.'
  }

  return (
    <FormSection
      title="Terrain constraints"
      description="Optional. Limit the map to terrain you own."
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 min-w-0 text-sm">{getSummary()}</p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => setIsPickerOpen(true)}
        >
          Choose terrain
        </Button>
      </div>
      <Dialog open={isPickerOpen} onOpenChange={setIsPickerOpen}>
        <DialogContent
          nestedBackdrop
          fullScreen={fullScreen}
          fullWidth={!fullScreen}
          // A set height, so the top, era buttons and Done stay put when the
          // eras list different numbers of sets
          className={
            fullScreen ? undefined : 'h-[min(54rem,calc(100dvh-4rem))]'
          }
        >
          <DialogHeader>
            <DialogTitle>Terrain constraints</DialogTitle>
          </DialogHeader>
          <DialogBody dividers>
            <InputSetsUsedCard {...props} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" onClick={() => setIsPickerOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FormSection>
  )
}

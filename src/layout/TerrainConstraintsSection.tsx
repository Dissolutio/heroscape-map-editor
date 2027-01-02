import * as React from 'react'
import { Button } from '@/components/ui/button'
import { describeTerrainSets } from '../utils/terrain-set-picker'
import { FormSection } from './FormSection'
import { InputSetsUsedCard } from './InputSetsUsedCard'
import { SetPickerDialog } from './SetPickerDialog'

type Props = React.ComponentProps<typeof InputSetsUsedCard>

/**
 * A short summary of the terrain constraints. The picker is tall, so it opens
 * in its own dialog. It edits the parent form's draft.
 */
export function TerrainConstraintsSection(props: Props) {
  const [isPickerOpen, setIsPickerOpen] = React.useState(false)
  const { source, setsUsed, customConstraintInventoryFileName } = props.draft

  const getSummary = () => {
    if (source === 'personalInventory') return 'Limited to my inventory.'
    if (source === 'inventoryFile') {
      return customConstraintInventoryFileName
        ? `Limited to the inventory file ${customConstraintInventoryFileName}.`
        : 'No inventory file chosen yet.'
    }
    return setsUsed.length > 0
      ? `Limited to: ${describeTerrainSets(setsUsed)}.`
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
      <SetPickerDialog
        title="Terrain constraints"
        open={isPickerOpen}
        onOpenChange={setIsPickerOpen}
      >
        <InputSetsUsedCard {...props} />
      </SetPickerDialog>
    </FormSection>
  )
}

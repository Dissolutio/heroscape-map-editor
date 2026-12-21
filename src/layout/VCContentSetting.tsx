import { ControlLabel, Switch } from '@/components/ui/checkbox'
import { SimpleTooltip } from '@/components/ui/tooltip'
import useBoundStore from '../store/store'
export const VCContentSetting = () => {
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )

  return (
    <SimpleTooltip
      title="Show community custom (VC) units and content."
      describeChild
    >
      <ControlLabel
        control={
          <Switch
            checked={includeVCContent}
            onChange={(event) => toggleIncludeVCContent(event.target.checked)}
            aria-label="Include VC unit/terrain data"
            size="sm"
          />
        }
        label="Include VC unit/terrain data"
      />
    </SimpleTooltip>
  )
}

import { ControlLabel, Switch } from '@/components/ui/checkbox'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { TouchHelp } from '@/components/ui/touch-help'
import useBoundStore from '../store/store'

const VC_CONTENT_HELP = 'Show community custom (VC) units and content.'

export const VCContentSetting = () => {
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )

  return (
    <TouchHelp label="Include VC unit/terrain data" text={VC_CONTENT_HELP}>
      <SimpleTooltip title={VC_CONTENT_HELP} describeChild>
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
    </TouchHelp>
  )
}

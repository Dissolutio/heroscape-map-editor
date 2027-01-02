import { ControlLabel, Switch } from '@/components/ui/checkbox'
import { VC_CONTENT_LABEL } from '../data/vcContent'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { TouchHelp } from '@/components/ui/touch-help'
import useBoundStore from '../store/store'

const VC_CONTENT_HELP =
  'Offer terrain and units designed by the HeroScape community.'

export const VCContentSetting = () => {
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )

  return (
    <TouchHelp label={VC_CONTENT_LABEL} text={VC_CONTENT_HELP}>
      <SimpleTooltip title={VC_CONTENT_HELP} describeChild>
        <ControlLabel
          control={
            <Switch
              checked={includeVCContent}
              onChange={(event) => toggleIncludeVCContent(event.target.checked)}
              aria-label={VC_CONTENT_LABEL}
              size="sm"
            />
          }
          label={VC_CONTENT_LABEL}
        />
      </SimpleTooltip>
    </TouchHelp>
  )
}

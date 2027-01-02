import { ControlLabel, Switch } from '@/components/ui/checkbox'
import { VC_CONTENT_LABEL } from '../data/vcContent'

type Props = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  /** One quiet row without the explanation, for the build dock. */
  compact?: boolean
}

const DESCRIPTION = 'Terrain designed by the HeroScape community.'

export function CommunityContentSwitch({
  checked,
  onCheckedChange,
  compact = false,
}: Props) {
  if (checked) return null

  return (
    <div className={compact ? 'px-1' : 'rounded-md border border-border p-3'}>
      <ControlLabel
        control={
          <Switch
            checked={checked}
            onChange={(event) => onCheckedChange(event.target.checked)}
            aria-label={VC_CONTENT_LABEL}
            size="sm"
          />
        }
        label={VC_CONTENT_LABEL}
        title={compact ? DESCRIPTION : undefined}
        className={
          compact
            ? 'min-h-9 text-muted-foreground text-xs max-sm:min-h-11'
            : 'min-h-11'
        }
      />
      {!compact && (
        <p className="mt-1 mb-0 text-muted-foreground text-sm">{DESCRIPTION}</p>
      )}
    </div>
  )
}

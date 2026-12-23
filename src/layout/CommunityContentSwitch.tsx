import { ControlLabel, Switch } from '@/components/ui/checkbox'

type Props = {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}

export function CommunityContentSwitch({ checked, onCheckedChange }: Props) {
  return (
    <div className="rounded-md border border-border p-3">
      <ControlLabel
        control={
          <Switch
            checked={checked}
            onChange={(event) => onCheckedChange(event.target.checked)}
            aria-label="Include VC unit/terrain data"
            size="sm"
          />
        }
        label="Include VC unit/terrain data"
        className="min-h-11"
      />
      <p className="mt-1 mb-0 text-muted-foreground text-sm">
        Terrain designed by the HeroScape community.
      </p>
    </div>
  )
}

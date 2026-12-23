import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/checkbox'
import { Slider } from '@/components/ui/slider'
import {
  ICON_CONTROLS,
  type IconControl,
  type IconGroup,
  type IconSettings,
  type IconTarget,
  isSetAt,
  readValue,
  targetLook,
} from './iconSettings'

const groupTitles: Record<IconGroup, string> = {
  camera: 'Camera',
  light: 'Light',
  shadow: 'Shadow',
  pop: 'Pop',
}

/** Where this value comes from, and what else decides it for this piece. */
function describeSource(
  settings: IconSettings,
  target: IconTarget,
  piece: { family: string; id: string; title: string },
  control: IconControl,
) {
  const family: IconTarget = { level: 'family', family: piece.family }
  if (
    target.level !== 'piece' &&
    isSetAt(settings, { level: 'piece', ...piece }, control)
  ) {
    return `${piece.title} has its own value`
  }
  if (target.level === 'global') {
    if (isSetAt(settings, family, control)) {
      return `${piece.family} has its own value`
    }
    return isSetAt(settings, target, control) ? 'changed' : 'default'
  }
  if (isSetAt(settings, target, control)) {
    return target.level === 'piece' ? 'set for this piece' : 'set for family'
  }
  return target.level === 'piece' && isSetAt(settings, family, control)
    ? 'from family'
    : 'from global'
}

export function IconControls({
  settings,
  target,
  piece,
  onChange,
}: {
  settings: IconSettings
  target: IconTarget
  /** The piece in the preview. */
  piece: { family: string; id: string; title: string }
  onChange: (
    control: IconControl,
    value: number | boolean | string | undefined,
  ) => void
}) {
  const look = targetLook(settings, target)
  return (
    <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {(Object.keys(groupTitles) as IconGroup[]).map((group) => (
        <fieldset key={group} className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 font-bold text-sm">
            {groupTitles[group]}
          </legend>
          {ICON_CONTROLS.filter((control) => control.group === group).map(
            (control) => {
              const value = readValue(look, control)
              const isSet = isSetAt(settings, target, control)
              const name = `${groupTitles[group]}: ${control.label}`
              return (
                <div key={control.key} className="mb-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className={isSet ? 'font-bold text-primary' : ''}>
                      {control.label}
                    </span>
                    <span className="tabular-nums">
                      {control.kind === 'number' && `${value}${control.unit}`}
                    </span>
                    <span className="ml-auto text-muted-foreground">
                      {describeSource(settings, target, piece, control)}
                    </span>
                    <Button
                      size="sm"
                      className="min-h-6 px-1"
                      disabled={!isSet}
                      aria-label={`Reset ${name}`}
                      onClick={() => onChange(control, undefined)}
                    >
                      Reset
                    </Button>
                  </div>
                  {control.kind === 'number' ? (
                    <Slider
                      className="py-0"
                      aria-label={name}
                      min={control.min}
                      max={control.max}
                      step={control.step}
                      value={value as number}
                      onValueChange={(next) => onChange(control, next)}
                    />
                  ) : control.kind === 'boolean' ? (
                    <Switch
                      size="sm"
                      aria-label={name}
                      checked={value as boolean}
                      onChange={(event) =>
                        onChange(control, event.target.checked)
                      }
                    />
                  ) : (
                    <input
                      type="color"
                      aria-label={name}
                      value={value as string}
                      onChange={(event) =>
                        onChange(control, event.target.value)
                      }
                    />
                  )}
                </div>
              )
            },
          )}
        </fieldset>
      ))}
    </div>
  )
}

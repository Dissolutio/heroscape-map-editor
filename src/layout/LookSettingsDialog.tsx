import { useSceneColors } from '../hooks/useSceneColors'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useEffect } from 'react'
import { useSnackbar } from 'notistack'
import {
  DEFAULT_LOOK_SETTINGS,
  LOOK_SETTING_RANGES,
  type ToneMapping,
} from '../data/lookSettings'
import {
  LIGHTING_PRESET_OPTIONS,
  LIGHTING_PRESETS,
  type LightingPresetSelection,
} from '../data/lightingPresets'
import {
  LOOK_SETTINGS_TOOLTIP_COPY,
  type LookSettingsTooltipId,
} from './lookSettingsTooltipCopy'
import useBoundStore from '../store/store'
import { isLookSettingsAvailable } from './lookSettingsVisibility'

const numericSettings = [
  ['exposure', 'Exposure'],
  ['shine', 'Shine'],
  ['fov', 'Field of view'],
] as const satisfies readonly (readonly [LookSettingsTooltipId, string])[]

const colorSettings = [
  ['backgroundColor', 'Background color'],
  ['tableColor', 'Table color'],
] as const satisfies readonly (readonly [LookSettingsTooltipId, string])[]

const directionSettings = [
  { axis: 0, label: 'Key light east-west (X)', range: 'keyDirectionX' },
  { axis: 1, label: 'Key light height (Y)', range: 'keyDirectionY' },
  { axis: 2, label: 'Key light north-south (Z)', range: 'keyDirectionZ' },
] as const

const lightingColorSettings = [
  ['keyColor', 'Key light color'],
  ['skyColor', 'Sky color'],
  ['groundColor', 'Ground color'],
] as const

export default function LookSettingsDialog() {
  const colors = useSceneColors()
  const isOpen = useBoundStore((state) => state.isLookSettingsDialogOpen)
  const setIsOpen = useBoundStore((state) => state.setIsLookSettingsDialogOpen)
  const graphicsTier = useBoundStore((state) => state.graphicsTier)
  const effectiveGraphicsTier = useBoundStore(
    (state) => state.effectiveGraphicsTier,
  )
  const isAvailable = isLookSettingsAvailable(
    graphicsTier,
    effectiveGraphicsTier,
  )
  const lookSettings = useBoundStore((state) => state.lookSettings)
  const isOrthoCam = useBoundStore((state) => state.isOrthoCam)
  const setLookSettings = useBoundStore((state) => state.setLookSettings)
  const { enqueueSnackbar } = useSnackbar()

  const selectLightingPreset = (preset: LightingPresetSelection) => {
    if (preset === 'custom') return
    setLookSettings({
      lightingPreset: preset,
      ...LIGHTING_PRESETS[preset],
    })
  }

  useEffect(() => {
    if (isOpen && !isAvailable) setIsOpen(false)
  }, [isAvailable, isOpen, setIsOpen])

  if (!isOpen || !isAvailable) return null

  const copySettings = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(lookSettings, null, 2))
      enqueueSnackbar('3D look settings copied', { variant: 'success' })
    } catch {
      enqueueSnackbar('Could not copy 3D look settings', { variant: 'error' })
    }
  }

  return (
    <dialog
      open
      aria-label="3D look settings"
      className="static m-0 w-full rounded-md border bg-popover p-3 text-popover-foreground"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="m-0 font-medium text-xl">3D look</h2>
          <SimpleTooltip title={LOOK_SETTINGS_TOOLTIP_COPY.close} describeChild>
            <Button
              size="sm"
              aria-label="Close 3D look settings"
              onClick={() => setIsOpen(false)}
            >
              Close
            </Button>
          </SimpleTooltip>
        </div>
        <SelectField
          label="Lighting preset"
          value={lookSettings.lightingPreset}
          onValueChange={selectLightingPreset}
          options={LIGHTING_PRESET_OPTIONS}
          size="sm"
        />
        <div>
          <p className="m-0 text-sm">
            Key light intensity: {Number(lookSettings.keyIntensity.toFixed(2))}
          </p>
          <Slider
            aria-label="Key light intensity"
            value={lookSettings.keyIntensity}
            min={LOOK_SETTING_RANGES.keyIntensity.min}
            max={LOOK_SETTING_RANGES.keyIntensity.max}
            step={LOOK_SETTING_RANGES.keyIntensity.step}
            onValueChange={(keyIntensity) => setLookSettings({ keyIntensity })}
          />
        </div>
        {directionSettings.map(({ axis, label, range }) => {
          const value = lookSettings.keyDirection[axis]
          const limits = LOOK_SETTING_RANGES[range]
          return (
            <div key={label}>
              <p className="m-0 text-sm">
                {label}: {Number(value.toFixed(2))}
              </p>
              <Slider
                aria-label={label}
                value={value}
                min={limits.min}
                max={limits.max}
                step={limits.step}
                onValueChange={(nextValue) => {
                  const keyDirection: [number, number, number] = [
                    ...lookSettings.keyDirection,
                  ]
                  keyDirection[axis] = nextValue
                  setLookSettings({ keyDirection })
                }}
              />
            </div>
          )
        })}
        {lightingColorSettings.map(([key, label]) => (
          <div key={key}>
            <TextField
              label={label}
              type="color"
              size="sm"
              value={lookSettings[key]}
              onChange={(event) =>
                setLookSettings({ [key]: event.target.value })
              }
              aria-label={label}
            />
          </div>
        ))}
        <div>
          <p className="m-0 text-sm">
            Fill intensity: {Number(lookSettings.fillIntensity.toFixed(2))}
          </p>
          <Slider
            aria-label="Fill intensity"
            value={lookSettings.fillIntensity}
            min={LOOK_SETTING_RANGES.fillIntensity.min}
            max={LOOK_SETTING_RANGES.fillIntensity.max}
            step={LOOK_SETTING_RANGES.fillIntensity.step}
            onValueChange={(fillIntensity) =>
              setLookSettings({ fillIntensity })
            }
          />
        </div>
        <SimpleTooltip
          title={LOOK_SETTINGS_TOOLTIP_COPY.toneMapping}
          describeChild
        >
          <div>
            <SelectField
              id="look-tone-mapping"
              label="Tone mapping"
              size="sm"
              value={lookSettings.toneMapping}
              onValueChange={(toneMapping: ToneMapping) =>
                setLookSettings({ toneMapping })
              }
              options={[
                { value: 'none', label: 'None' },
                { value: 'neutral', label: 'Neutral' },
                { value: 'aces', label: 'ACES Filmic' },
                { value: 'agx', label: 'AgX' },
              ]}
            />
          </div>
        </SimpleTooltip>
        {numericSettings.map(([key, label]) => {
          const range = LOOK_SETTING_RANGES[key]
          const value = lookSettings[key]
          return (
            <div key={key}>
              <p id={`look-${key}-label`} className="m-0 text-sm">
                {label}:{' '}
                {key === 'fov' ? Math.round(value) : Number(value.toFixed(2))}
              </p>
              <SimpleTooltip
                title={LOOK_SETTINGS_TOOLTIP_COPY[key]}
                describeChild
              >
                <div>
                  <Slider
                    aria-label={label}
                    value={value}
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    disabled={key === 'fov' && isOrthoCam}
                    onValueChange={(nextValue) =>
                      setLookSettings({ [key]: nextValue })
                    }
                  />
                </div>
              </SimpleTooltip>
              {key === 'fov' && isOrthoCam && (
                <p className="m-0 text-muted-foreground text-xs">
                  Field of view is only used by the perspective camera.
                </p>
              )}
            </div>
          )
        })}
        {colorSettings.map(([key, label]) => (
          <SimpleTooltip
            key={key}
            title={LOOK_SETTINGS_TOOLTIP_COPY[key]}
            describeChild
          >
            <div>
              <TextField
                label={label}
                type="color"
                size="sm"
                value={colors[key]}
                onChange={(event) =>
                  setLookSettings({
                    [key]: event.target.value,
                    [key === 'backgroundColor'
                      ? 'customBackgroundColor'
                      : 'customTableColor']: true,
                  })
                }
                aria-label={label}
              />
            </div>
          </SimpleTooltip>
        ))}
        <div className="flex flex-wrap gap-2">
          <SimpleTooltip title={LOOK_SETTINGS_TOOLTIP_COPY.reset} describeChild>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setLookSettings({
                  ...DEFAULT_LOOK_SETTINGS,
                  customBackgroundColor: false,
                  customTableColor: false,
                })
              }
            >
              Reset to defaults
            </Button>
          </SimpleTooltip>
          <SimpleTooltip title={LOOK_SETTINGS_TOOLTIP_COPY.copy} describeChild>
            <Button size="sm" variant="default" onClick={copySettings}>
              Copy settings as JSON
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    </dialog>
  )
}

/**
 * The look of the piece pictures: one global look, plus overrides per family
 * and per piece. Pure data and logic: the studio page, its save endpoint and
 * the unit tests all use this file.
 */

export type IconLook = {
  camera: {
    turn: number
    tilt: number
    zoom: number
    vertical: number
    familyScale: number
    perspective: boolean
  }
  light: { direction: number; height: number; key: number; fill: number }
  shadow: { darkness: number; softness: number; contact: number }
  pop: {
    brightness: number
    contrast: number
    saturation: number
    outlineWidth: number
    outlineColor: string
  }
}

export type IconGroup = keyof IconLook
export type IconValue = number | boolean | string
export type IconOverrides = { [G in IconGroup]?: Partial<IconLook[G]> }

export type IconSettings = {
  global: IconLook
  families: Record<string, IconOverrides>
  pieces: Record<string, IconOverrides>
}

type ControlBase = { group: IconGroup; key: string; label: string }
export type IconControl = ControlBase &
  (
    | {
        kind: 'number'
        min: number
        max: number
        step: number
        unit: string
        fallback: number
      }
    | { kind: 'boolean'; fallback: boolean }
    | { kind: 'color'; fallback: string }
  )

const slider = (
  group: IconGroup,
  key: string,
  label: string,
  [min, max, step]: [number, number, number],
  unit: string,
  fallback: number,
): IconControl => ({
  kind: 'number',
  group,
  key,
  label,
  min,
  max,
  step,
  unit,
  fallback,
})

/** Every setting, with its range and what "Reset" gives at the global level. */
export const ICON_CONTROLS: readonly IconControl[] = [
  slider('camera', 'turn', 'Turn', [-180, 180, 1], '°', 30),
  slider('camera', 'tilt', 'Tilt', [0, 90, 1], '°', 45),
  slider('camera', 'zoom', 'Zoom', [0.5, 2, 0.01], '×', 1),
  slider('camera', 'vertical', 'Vertical position', [-50, 50, 1], '%', 0),
  slider('camera', 'familyScale', 'Same scale in family', [0, 1, 0.05], '', 0),
  {
    kind: 'boolean',
    group: 'camera',
    key: 'perspective',
    label: 'Perspective',
    fallback: false,
  },
  slider('light', 'direction', 'Direction', [-180, 180, 1], '°', -50),
  slider('light', 'height', 'Height', [10, 90, 1], '°', 55),
  slider('light', 'key', 'Key light', [0, 8, 0.05], '', 3.4),
  slider('light', 'fill', 'Fill light', [0, 5, 0.05], '', 1.4),
  slider('shadow', 'darkness', 'Darkness', [0, 1, 0.01], '', 0.28),
  slider('shadow', 'softness', 'Softness', [0, 10, 0.1], '%', 1.5),
  slider(
    'shadow',
    'contact',
    'Where it meets the ground',
    [0, 1, 0.01],
    '',
    0.45,
  ),
  slider('pop', 'brightness', 'Brightness', [0.5, 2, 0.01], '×', 1.08),
  slider('pop', 'contrast', 'Contrast', [0.5, 2, 0.01], '×', 1.1),
  slider('pop', 'saturation', 'Saturation', [0, 2.5, 0.01], '×', 1.1),
  slider('pop', 'outlineWidth', 'Outline width', [0, 4, 0.1], '%', 1.2),
  {
    kind: 'color',
    group: 'pop',
    key: 'outlineColor',
    label: 'Outline color',
    fallback: '#ffffff',
  },
]

type Loose = Record<string, Record<string, IconValue> | undefined>
const loose = (value: IconLook | IconOverrides) => value as unknown as Loose

export const defaultIconLook = (): IconLook => {
  const look: Loose = {}
  for (const { group, key, fallback } of ICON_CONTROLS) {
    look[group] = { ...look[group], [key]: fallback }
  }
  return look as unknown as IconLook
}

/**
 * The one look of every land tile: straight down, its colors as on the map.
 * It is not tuned in the studio.
 */
export const LAND_LOOK: IconLook = {
  camera: {
    turn: 0,
    tilt: 90,
    zoom: 1,
    vertical: 0,
    familyScale: 0,
    perspective: false,
  },
  light: { direction: 0, height: 90, key: 0, fill: 0 },
  shadow: { darkness: 0, softness: 0, contact: 0 },
  pop: {
    brightness: 1,
    contrast: 1,
    saturation: 1,
    outlineWidth: 1.2,
    outlineColor: '#ffffff',
  },
}

export const defaultIconSettings = (): IconSettings => ({
  global: defaultIconLook(),
  families: {},
  pieces: {},
})

export const readValue = (
  look: IconLook | IconOverrides | undefined,
  { group, key }: Pick<IconControl, 'group' | 'key'>,
): IconValue | undefined => (look ? loose(look)[group]?.[key] : undefined)

/** A copy with one value set, or removed when `value` is undefined. */
function withValue<T extends IconLook | IconOverrides>(
  look: T,
  { group, key }: Pick<IconControl, 'group' | 'key'>,
  value: IconValue | undefined,
): T {
  const next: Loose = { ...loose(look) }
  const values = { ...next[group] }
  if (value === undefined) delete values[key]
  else values[key] = value
  if (Object.keys(values).length) next[group] = values
  else delete next[group]
  return next as unknown as T
}

const applyOverrides = (look: IconLook, overrides?: IconOverrides): IconLook =>
  ICON_CONTROLS.reduce((result, control) => {
    const value = readValue(overrides, control)
    return value === undefined ? result : withValue(result, control, value)
  }, look)

/** The look of a family: global, then the family's overrides. */
export const familyLook = (settings: IconSettings, family: string) =>
  applyOverrides(settings.global, settings.families[family])

/** The look of a piece: global, then its family's, then its own overrides. */
export const pieceLook = (settings: IconSettings, family: string, id: string) =>
  applyOverrides(familyLook(settings, family), settings.pieces[id])

export type IconTarget =
  | { level: 'global' }
  | { level: 'family'; family: string }
  | { level: 'piece'; family: string; id: string }

export const targetLook = (settings: IconSettings, target: IconTarget) =>
  target.level === 'global'
    ? settings.global
    : target.level === 'family'
      ? familyLook(settings, target.family)
      : pieceLook(settings, target.family, target.id)

const targetOverrides = (settings: IconSettings, target: IconTarget) =>
  target.level === 'global'
    ? settings.global
    : target.level === 'family'
      ? settings.families[target.family]
      : settings.pieces[target.id]

/** Whether this value is set at this very level (at global: not the default). */
export function isSetAt(
  settings: IconSettings,
  target: IconTarget,
  control: IconControl,
) {
  const value = readValue(targetOverrides(settings, target), control)
  return target.level === 'global'
    ? value !== control.fallback
    : value !== undefined
}

/** Replaces the overrides under one key; empty overrides are dropped. */
function putOverrides(
  all: Record<string, IconOverrides>,
  key: string,
  overrides: IconOverrides,
) {
  const { [key]: _old, ...rest } = all
  return Object.keys(overrides).length ? { ...rest, [key]: overrides } : rest
}

/** Sets one value at one level; undefined resets it to the level above. */
export function setIconValue(
  settings: IconSettings,
  target: IconTarget,
  control: IconControl,
  value: IconValue | undefined,
): IconSettings {
  if (target.level === 'global') {
    return {
      ...settings,
      global: withValue(settings.global, control, value ?? control.fallback),
    }
  }
  const overrides = withValue(
    targetOverrides(settings, target) ?? {},
    control,
    value,
  )
  return target.level === 'family'
    ? {
        ...settings,
        families: putOverrides(settings.families, target.family, overrides),
      }
    : {
        ...settings,
        pieces: putOverrides(settings.pieces, target.id, overrides),
      }
}

const overridesBetween = (from: IconLook, to: IconLook): IconOverrides =>
  ICON_CONTROLS.reduce<IconOverrides>((result, control) => {
    const value = readValue(to, control)
    return value === readValue(from, control)
      ? result
      : withValue(result, control, value)
  }, {})

/**
 * Gives a piece's look to its whole family. The piece itself then follows the
 * family; other pieces keep the values they set themselves.
 */
export function copyToFamily(
  settings: IconSettings,
  family: string,
  id: string,
): IconSettings {
  const overrides = overridesBetween(
    settings.global,
    pieceLook(settings, family, id),
  )
  return {
    ...settings,
    families: putOverrides(settings.families, family, overrides),
    pieces: putOverrides(settings.pieces, id, {}),
  }
}

/**
 * Gives a family or piece the global look. A piece in a family with its own
 * look needs the global values written out, or it would follow the family.
 */
export function resetToGlobal(
  settings: IconSettings,
  target: IconTarget,
): IconSettings {
  if (target.level === 'global') return settings
  if (target.level === 'family') {
    return {
      ...settings,
      families: putOverrides(settings.families, target.family, {}),
    }
  }
  return {
    ...settings,
    pieces: putOverrides(
      settings.pieces,
      target.id,
      overridesBetween(familyLook(settings, target.family), settings.global),
    ),
  }
}

/** Drops a piece's own values, so it follows its family (or global). */
export const resetToFamily = (
  settings: IconSettings,
  id: string,
): IconSettings => ({
  ...settings,
  pieces: putOverrides(settings.pieces, id, {}),
})

export const differsFromGlobal = (
  settings: IconSettings,
  family: string,
  id: string,
) =>
  Object.keys(
    overridesBetween(settings.global, pieceLook(settings, family, id)),
  ).length > 0

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function isValidValue(control: IconControl, value: unknown) {
  if (control.kind === 'boolean') return typeof value === 'boolean'
  if (control.kind === 'color') {
    return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
  }
  return (
    typeof value === 'number' && value >= control.min && value <= control.max
  )
}

function parseOverrides(value: unknown, path: string, problems: string[]) {
  if (!isRecord(value)) {
    problems.push(`${path} must be an object`)
    return {}
  }
  let result: IconOverrides = {}
  for (const [group, values] of Object.entries(value)) {
    if (!ICON_CONTROLS.some((control) => control.group === group)) {
      problems.push(`${path}.${group} is not a known group`)
      continue
    }
    if (!isRecord(values)) {
      problems.push(`${path}.${group} must be an object`)
      continue
    }
    for (const [key, entry] of Object.entries(values)) {
      const control = ICON_CONTROLS.find(
        (candidate) => candidate.group === group && candidate.key === key,
      )
      if (!control) {
        problems.push(`${path}.${group}.${key} is not a known setting`)
      } else if (!isValidValue(control, entry)) {
        problems.push(`${path}.${group}.${key} has an invalid value`)
      } else {
        result = withValue(result, control, entry as IconValue)
      }
    }
  }
  return result
}

/**
 * Reads settings from outside (the file, a save request). Invalid parts are
 * left out and named in `problems`; a missing global value gets its default.
 * Values come out in a fixed order, so the saved file has small diffs.
 */
export function parseIconSettings(
  value: unknown,
  known: ReadonlyArray<{ family: string; ids: readonly string[] }>,
): { settings: IconSettings; problems: string[] } {
  const problems: string[] = []
  const settings = defaultIconSettings()
  if (!isRecord(value)) {
    return { settings, problems: ['The settings must be an object'] }
  }
  for (const key of Object.keys(value)) {
    if (!(key in settings)) problems.push(`${key} is not a known section`)
  }
  settings.global = applyOverrides(
    settings.global,
    parseOverrides(value.global ?? {}, 'global', problems),
  )
  const readSection = (section: 'families' | 'pieces', names: string[]) => {
    const entries = value[section] ?? {}
    if (!isRecord(entries)) {
      problems.push(`${section} must be an object`)
      return {}
    }
    for (const name of Object.keys(entries)) {
      if (!names.includes(name)) {
        problems.push(`${section}.${name} has no pictures`)
      }
    }
    return Object.fromEntries(
      names
        .filter((name) => name in entries)
        .map((name) => [
          name,
          sortOverrides(
            parseOverrides(entries[name], `${section}.${name}`, problems),
          ),
        ])
        .filter(([, overrides]) => Object.keys(overrides).length),
    )
  }
  settings.families = readSection(
    'families',
    known.map(({ family }) => family),
  )
  settings.pieces = readSection(
    'pieces',
    known.flatMap(({ ids }) => ids),
  )
  return { settings, problems }
}

const sortOverrides = (overrides: IconOverrides) =>
  ICON_CONTROLS.reduce<IconOverrides>((result, control) => {
    const value = readValue(overrides, control)
    return value === undefined ? result : withValue(result, control, value)
  }, {})

export const serializeIconSettings = (settings: IconSettings) =>
  `${JSON.stringify(settings, null, 2)}\n`

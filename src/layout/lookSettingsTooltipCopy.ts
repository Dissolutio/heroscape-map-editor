export const LOOK_SETTINGS_TOOLTIP_COPY = {
  close: 'Closes this panel. Your current look settings stay in effect.',
  toneMapping:
    'Changes how bright and dark colors appear on screen. Try the options; Neutral is a good place to start.',
  exposure: 'Makes the whole scene lighter or darker.',
  shine:
    'Changes how glossy standard 3D surfaces look. Lower is more matte; higher is smoother and glossier.',
  backgroundColor:
    'Changes the color behind the map, in the empty parts of the scene.',
  tableColor: 'Changes the color of the table surface under the map.',
  fov: 'Controls how wide the perspective camera sees. Low is more zoomed-in and flatter, like a telephoto lens; high is wide-angle and more dramatic.',
  reset: 'Returns all controls in this panel to their default values.',
  copy: 'Copies the current look settings and saved picture background preference as JSON.',
} as const

export const LOOK_SETTINGS_CONTROL_IDS = [
  'close',
  'toneMapping',
  'exposure',
  'shine',
  'backgroundColor',
  'tableColor',
  'fov',
  'reset',
  'copy',
] as const satisfies readonly (keyof typeof LOOK_SETTINGS_TOOLTIP_COPY)[]

export type LookSettingsTooltipId = (typeof LOOK_SETTINGS_CONTROL_IDS)[number]

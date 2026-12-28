import { hotkeyKeyLabel } from '../../data/hotkeys'

export type HotkeyModifier = 'shift' | 'mod' | 'alt'
export type KeyCap = {
  /** The hotkey's name for the key. */
  key?: string
  modifier?: HotkeyModifier
  /** Printed on keys that can't be assigned, and on modifiers. */
  label?: string
  /** In quarters of a normal key. */
  width: number
}

const caps = (keys: string) =>
  keys.split(' ').map((key): KeyCap => ({ key, width: 4 }))
const plain = (label: string, width: number): KeyCap => ({ label, width })
const gap = (width: number): KeyCap => ({ width })
const shift = (width: number): KeyCap => ({ modifier: 'shift', width })

/** A US keyboard, 15 keys wide. Every row adds up to 60 quarters. */
export const MAIN_ROWS: KeyCap[][] = [
  [
    plain('Esc', 4),
    gap(4),
    ...caps('f1 f2 f3 f4'),
    gap(2),
    ...caps('f5 f6 f7 f8'),
    gap(2),
    ...caps('f9 f10 f11 f12'),
  ],
  [
    ...caps('backquote 1 2 3 4 5 6 7 8 9 0 minus equal'),
    { key: 'backspace', width: 8 },
  ],
  [
    { key: 'tab', width: 6 },
    ...caps('q w e r t y u i o p bracketleft bracketright'),
    { key: 'backslash', width: 6 },
  ],
  [
    plain('Caps', 7),
    ...caps('a s d f g h j k l semicolon quote'),
    { key: 'enter', width: 9 },
  ],
  [shift(9), ...caps('z x c v b n m comma period slash'), shift(11)],
  [
    { modifier: 'mod', width: 6 },
    gap(4),
    { modifier: 'alt', width: 6 },
    { key: 'space', width: 28 },
    { modifier: 'alt', width: 6 },
    gap(4),
    { modifier: 'mod', width: 6 },
  ],
]

export const NAVIGATION_ROWS: KeyCap[][] = [
  [],
  caps('insert home pageup'),
  caps('delete end pagedown'),
  [],
  [gap(4), ...caps('up'), gap(4)],
  caps('left down right'),
]

export const KEYBOARD_KEYS = [...MAIN_ROWS, ...NAVIGATION_ROWS].flatMap((row) =>
  row.flatMap((cap) => (cap.key ? [cap.key] : [])),
)

/** "shift" and "g" make "shift+g", in the order hotkeys are saved in. */
export const combineHotkey = (modifiers: Set<HotkeyModifier>, key: string) =>
  [
    ...(['mod', 'alt', 'shift'] as const).filter((name) => modifiers.has(name)),
    key,
  ].join('+')

const isMac = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export const modifierLabel = (modifier: HotkeyModifier) =>
  modifier === 'mod'
    ? isMac()
      ? 'Cmd'
      : 'Ctrl'
    : modifier === 'alt'
      ? isMac()
        ? 'Option'
        : 'Alt'
      : 'Shift'

export const formatHotkey = (hotkey: string) => {
  const parts = hotkey.split('+')
  const key = parts.pop() ?? ''
  return [
    ...(['mod', 'alt', 'shift'] as const)
      .filter((modifier) => parts.includes(modifier))
      .map(modifierLabel),
    hotkeyKeyLabel(key),
  ].join(' + ')
}

const BROWSER_KEYS = new Set([
  'mod+w',
  'mod+t',
  'mod+n',
  'mod+shift+w',
  'mod+shift+t',
  'mod+shift+n',
  'mod+q',
  'mod+tab',
  'mod+shift+tab',
  'alt+f4',
])
/** The browser acts on these itself, so the app may never see them. */
export const isBrowserHotkey = (hotkey: string) => BROWSER_KEYS.has(hotkey)

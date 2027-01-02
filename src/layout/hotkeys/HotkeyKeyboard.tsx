import { cn } from '@/lib/utils'
import {
  HOTKEY_ACTIONS,
  type HotkeyAction,
  hotkeyKeyLabel,
} from '../../data/hotkeys'
import {
  combineHotkey,
  formatHotkey,
  type HotkeyModifier,
  type KeyCap,
  MAIN_ROWS,
  modifierLabel,
  NAVIGATION_ROWS,
} from './keyboardLayout'

const actions = new Map(HOTKEY_ACTIONS.map((action) => [action.id, action]))

/** One tint for each kind of command. */
const kinds = [
  {
    name: 'Pens',
    tint: 'border-primary/50 bg-primary/20',
    groups: ['Pens'],
  },
  {
    name: 'Camera and level',
    tint: 'border-info/50 bg-info/20',
    groups: ['Camera', 'Viewing level'],
  },
  {
    name: 'Size and rotation',
    tint: 'border-warning/50 bg-warning/20',
    groups: ['Sizes', 'Rotation'],
  },
  {
    name: 'Other',
    tint: 'border-foreground/30 bg-foreground/15',
    groups: [] as string[],
  },
]
const tintOf = (action: HotkeyAction) => {
  const group = actions.get(action)?.group ?? ''
  return (kinds.find(({ groups }) => groups.includes(group)) ?? kinds[3]).tint
}

/** A picture of a keyboard: what each key does with the held modifiers. */
export function HotkeyKeyboard({
  config,
  modifiers,
  onModifier,
  chosenKey,
  commandKeys,
  onKey,
}: {
  config: Record<string, HotkeyAction | undefined>
  modifiers: Set<HotkeyModifier>
  onModifier: (modifier: HotkeyModifier) => void
  /** The key being assigned. */
  chosenKey: string | null
  /** The keys of the command being assigned. */
  commandKeys: readonly string[]
  onKey: (hotkey: string) => void
}) {
  const renderCap = (cap: KeyCap, index: number) => {
    const style = { flex: `${cap.width} ${cap.width} 0` }
    const size = 'm-0.5 h-12 min-w-0 rounded-md border text-left'
    if (cap.modifier) {
      const { modifier } = cap
      const on = modifiers.has(modifier)
      return (
        <button
          key={index}
          type="button"
          style={style}
          aria-pressed={on}
          title={`Show the keys with ${modifierLabel(modifier)}`}
          onClick={() => onModifier(modifier)}
          className={cn(
            size,
            'cursor-pointer px-1.5 font-semibold text-xs',
            on
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-card hover:bg-accent',
          )}
        >
          {modifierLabel(modifier)}
        </button>
      )
    }
    if (!cap.key)
      return (
        <span
          key={index}
          aria-hidden
          style={style}
          className={cn(
            size,
            cap.label
              ? 'border-border px-1.5 pt-0.5 text-muted-foreground text-xs opacity-50'
              : 'border-transparent',
          )}
        >
          {cap.label}
        </span>
      )
    const hotkey = combineHotkey(modifiers, cap.key)
    const action = config[hotkey]
    const label = action ? actions.get(action)?.label : undefined
    const description = `${formatHotkey(hotkey)}: ${label ?? 'not assigned'}`
    return (
      <button
        key={index}
        type="button"
        style={style}
        data-hotkey={hotkey}
        aria-label={description}
        title={description}
        onClick={() => onKey(hotkey)}
        className={cn(
          size,
          'flex cursor-pointer flex-col overflow-hidden px-1 pt-0.5 outline-offset-1 hover:brightness-95',
          action ? tintOf(action) : 'border-border bg-card',
          commandKeys.includes(hotkey) && 'outline-2 outline-primary',
          chosenKey === hotkey &&
            'border-primary bg-primary text-primary-foreground outline-2 outline-primary',
        )}
      >
        <b className="text-xs leading-tight">{hotkeyKeyLabel(cap.key)}</b>
        {label && (
          <span className="line-clamp-2 break-words text-[9px] leading-[1.15] tracking-tighter">
            {label}
          </span>
        )}
      </button>
    )
  }
  return (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="shrink-0 overflow-x-auto">
        <section
          aria-label="Keyboard"
          className="flex min-w-[860px] gap-3 rounded-lg border bg-muted/40 p-2"
        >
          {[
            { rows: MAIN_ROWS, flex: 60 },
            { rows: NAVIGATION_ROWS, flex: 13 },
          ].map(({ rows, flex }) => (
            <div key={flex} style={{ flex: `${flex} ${flex} 0` }}>
              {rows.map((row, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the rows never change
                <div key={index} className="flex min-h-13">
                  {row.map(renderCap)}
                </div>
              ))}
            </div>
          ))}
        </section>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-muted-foreground text-xs">
        {kinds.map(({ name, tint }) => (
          <li key={name} className="flex items-center gap-1.5">
            <span className={cn('size-3.5 rounded border', tint)} />
            {name}
          </li>
        ))}
      </ul>
    </div>
  )
}

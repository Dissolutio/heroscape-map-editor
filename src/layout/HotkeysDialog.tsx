import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/input'
import { Alert } from '@/components/ui/misc'
import { cn } from '@/lib/utils'
import { useSnackbar } from 'notistack'
import { useEffect, useRef, useState } from 'react'
import { MdClose, MdKeyboard, MdList } from 'react-icons/md'
import {
  buildHotkeyConfig,
  exportHotkeyFile,
  filterHotkeyActions,
  getActionHotkeys,
  getCustomHotkeyCount,
  getHotkeyOwner,
  HOTKEY_ACTIONS,
  type HotkeyAction,
  hotkeyFromKeyboardEvent,
  parseHotkeyFile,
  resetActionHotkeys,
  shouldConfirmHotkeyReset,
  swapActionHotkeys,
  takeHotkey,
  updateActionHotkeys,
} from '../data/hotkeys'
import { useBackButton } from '../hooks/useBackButton'
import useBoundStore from '../store/store'
import { HotkeyKeyboard } from './hotkeys/HotkeyKeyboard'
import {
  formatHotkey,
  type HotkeyModifier,
  isBrowserHotkey,
} from './hotkeys/keyboardLayout'

/**
 * An assignment in progress. Either half can come first. When the key already
 * has a command, both halves stay filled until the user settles it.
 */
type Draft = { action: HotkeyAction | null; key: string | null }

const actionName = (action: HotkeyAction) =>
  HOTKEY_ACTIONS.find(({ id }) => id === action)?.label ?? action

/** Keys that work the page itself while nothing is being assigned. */
const PAGE_KEYS = /^(tab|enter|space|up|down|left|right|pageup|pagedown)$/

export default function HotkeysDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  useBackButton(open, onClose)
  const overrides = useBoundStore((state) => state.hotkeyOverrides)
  const setHotkeyOverrides = useBoundStore((state) => state.setHotkeyOverrides)
  const { enqueueSnackbar } = useSnackbar()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [keepOld, setKeepOld] = useState(false)
  const [done, setDone] = useState('')
  const [searchText, setSearchText] = useState('')
  const [activeRow, setActiveRow] = useState(0)
  const [clicked, setClicked] = useState<Set<HotkeyModifier>>(new Set())
  const [held, setHeld] = useState<Set<HotkeyModifier>>(new Set())
  const [isResetAllConfirmOpen, setIsResetAllConfirmOpen] = useState(false)
  const bindings = getActionHotkeys(overrides)
  const defaultBindings = getActionHotkeys({})
  const customHotkeyCount = getCustomHotkeyCount(overrides)
  const modifiers = new Set([...clicked, ...held])
  const found = filterHotkeyActions(HOTKEY_ACTIONS, bindings, searchText)
  const owner =
    draft?.key != null
      ? getHotkeyOwner(overrides, draft.key, draft.action ?? undefined)
      : null
  const conflict =
    draft?.action && draft.key && owner
      ? { action: draft.action, key: draft.key, owner }
      : null
  const needsKey = draft !== null && draft.key === null
  const needsCommand = draft !== null && draft.key !== null && !draft.action
  const oldKeys = draft?.action
    ? bindings[draft.action].filter((key) => key !== draft.key)
    : []

  /** Fills in one half. With both halves in and no conflict, it is done. */
  const fill = (next: Draft) => {
    setDone('')
    if (next.action && next.key) {
      if (getHotkeyOwner(overrides, next.key, next.action)) {
        setDraft(next)
        return
      }
      setHotkeyOverrides(takeHotkey(overrides, next.action, next.key, keepOld))
      finish(`${formatHotkey(next.key)} is now ${actionName(next.action)}.`)
      return
    }
    setDraft(next)
  }
  const finish = (message: string, next: Draft | null = null) => {
    setDraft(next)
    setDone(message)
    setKeepOld(false)
    setSearchText('')
  }
  const pressKey = (key: string) => {
    setDone('')
    fill({ action: draft?.action ?? null, key })
  }
  const chooseCommand = (action: HotkeyAction) =>
    fill({ action, key: draft?.key ?? null })
  const settle = (how: 'take' | 'move' | 'swap') => {
    if (!conflict) return
    const { action, key } = conflict
    setHotkeyOverrides(
      how === 'swap'
        ? swapActionHotkeys(overrides, action, conflict.owner, key)
        : takeHotkey(overrides, action, key, keepOld),
    )
    const set = `${formatHotkey(key)} is now ${actionName(action)}.`
    if (how === 'move')
      finish(`${set} Now press a new key for ${actionName(conflict.owner)}.`, {
        action: conflict.owner,
        key: null,
      })
    else finish(set)
  }

  useEffect(() => {
    if (open) return
    setDraft(null)
    setDone('')
    setKeepOld(false)
    setSearchText('')
    setClicked(new Set())
    setHeld(new Set())
    setIsResetAllConfirmOpen(false)
  }, [open])
  // biome-ignore lint/correctness/useExhaustiveDependencies: start again at the top of a new list
  useEffect(() => setActiveRow(0), [searchText, needsCommand])
  const hasConflict = conflict !== null
  useEffect(() => {
    if (needsCommand) searchRef.current?.focus()
    // Out of the search box, so that a key press is a key again.
    else if (needsKey || hasConflict) panelRef.current?.focus()
  }, [needsCommand, needsKey, hasConflict])

  // The listener below always calls the latest render's handler.
  const onWindowKey = (event: KeyboardEvent) => {
    if (isResetAllConfirmOpen) return
    if (event.type === 'keydown' || event.type === 'keyup')
      setHeld(
        new Set([
          ...(event.shiftKey ? (['shift'] as const) : []),
          ...(event.ctrlKey || event.metaKey ? (['mod'] as const) : []),
          ...(event.altKey ? (['alt'] as const) : []),
        ]),
      )
    if (event.type !== 'keydown') return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (draft) finish('')
      else onClose()
      return
    }
    const isTyping =
      event.target instanceof HTMLElement &&
      event.target.matches('input, textarea, select')
    if (isTyping && !needsKey) return
    // The map's own hotkeys stay quiet while this window is open.
    event.stopPropagation()
    const key = hotkeyFromKeyboardEvent(event)
    if (!key) return
    if (!needsKey && (PAGE_KEYS.test(key) || (!draft && /mod/.test(key))))
      return
    event.preventDefault()
    pressKey(key)
  }
  const onWindowKeyRef = useRef(onWindowKey)
  onWindowKeyRef.current = onWindowKey
  useEffect(() => {
    if (!open) return
    const listen = (event: KeyboardEvent) => onWindowKeyRef.current(event)
    const release = () => setHeld(new Set())
    window.addEventListener('keydown', listen, true)
    window.addEventListener('keyup', listen, true)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', listen, true)
      window.removeEventListener('keyup', listen, true)
      window.removeEventListener('blur', release)
    }
  }, [open])

  const downloadOverrides = () => {
    try {
      const blob = new Blob(
        [JSON.stringify(exportHotkeyFile(overrides), null, 2)],
        { type: 'application/json' },
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'hexoscape-hotkeys.json'
      link.click()
      URL.revokeObjectURL(url)
      enqueueSnackbar('Hotkeys exported', { variant: 'success' })
      return true
    } catch {
      enqueueSnackbar('Could not export hotkeys', { variant: 'error' })
      return false
    }
  }

  const resetAllHotkeys = () => {
    setHotkeyOverrides({})
    setIsResetAllConfirmOpen(false)
    finish('Hotkeys reset to defaults.')
  }

  const importOverrides = async (file?: File) => {
    if (!file) return
    if (file.size > 65536) {
      enqueueSnackbar('Hotkey file is too large', { variant: 'error' })
      return
    }
    try {
      const result = parseHotkeyFile(await file.text())
      if (!result.overrides) {
        enqueueSnackbar(result.issues.join('; '), { variant: 'error' })
        return
      }
      setHotkeyOverrides(result.overrides)
      enqueueSnackbar(
        result.issues.length
          ? `Hotkeys imported. Skipped: ${result.issues.join('; ')}`
          : 'Hotkeys imported',
        { variant: result.issues.length ? 'warning' : 'success' },
      )
    } catch {
      enqueueSnackbar('Could not read hotkey file', { variant: 'error' })
    }
  }

  if (!open) return null

  const slot = (label: string, value: string | null, onClear: () => void) => (
    <span
      className={cn(
        'inline-flex min-h-9 items-center gap-1 rounded-md border px-2.5 text-sm',
        value
          ? 'border-primary bg-primary/10 font-semibold'
          : 'border-primary border-dashed text-muted-foreground',
      )}
    >
      {value ?? label}
      {value && (
        <button
          type="button"
          aria-label={`Change ${value}`}
          title="Change"
          onClick={onClear}
          className="-mr-1.5 grid size-7 cursor-pointer place-items-center rounded hover:bg-accent"
        >
          <MdClose aria-hidden />
        </button>
      )}
    </span>
  )
  const row = (action: (typeof HOTKEY_ACTIONS)[number], index: number) => {
    const keys = bindings[action.id]
    const isActive = needsCommand && index === activeRow
    return (
      <li
        key={action.id}
        data-active={isActive}
        className={cn(
          'flex min-h-10 flex-wrap items-center gap-2 rounded-md px-2',
          isActive && 'bg-accent',
          draft?.action === action.id && 'bg-primary/10',
        )}
      >
        <span className="min-w-32 flex-1 text-sm">{action.label}</span>
        <span className="flex flex-wrap items-center gap-1">
          {keys.map((key) => (
            <kbd
              key={key}
              className="inline-flex items-center rounded border bg-card pl-1.5 font-sans text-xs shadow-sm"
            >
              {formatHotkey(key)}
              <button
                type="button"
                aria-label={`Remove ${formatHotkey(key)} from ${action.label}`}
                title="Remove this key"
                onClick={() => {
                  setHotkeyOverrides(
                    updateActionHotkeys(
                      overrides,
                      action.id,
                      keys.filter((assigned) => assigned !== key),
                    ),
                  )
                  setDone('')
                }}
                className="grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-accent"
              >
                <MdClose aria-hidden />
              </button>
            </kbd>
          ))}
          {keys.length === 0 && (
            <span className="text-muted-foreground text-xs">No key</span>
          )}
        </span>
        {keys.join() !== defaultBindings[action.id].join() && (
          <Button
            size="sm"
            aria-label={`Reset ${action.label}`}
            onClick={() => {
              const result = resetActionHotkeys(overrides, action.id)
              const [taken] = result.conflicts
              // The default key went to another command: settle it as usual.
              if (taken) {
                setDone('')
                setDraft({ action: action.id, key: taken.key })
              } else {
                setHotkeyOverrides(result.overrides)
                finish(`${action.label} is back to its default.`)
              }
            }}
          >
            Reset
          </Button>
        )}
        <Button
          size="sm"
          variant={needsCommand ? 'default' : 'outline'}
          aria-label={
            needsCommand && draft?.key
              ? `Use ${formatHotkey(draft.key)} for ${action.label}`
              : `Assign a key to ${action.label}`
          }
          onClick={() =>
            draft?.key
              ? chooseCommand(action.id)
              : fill({ action: action.id, key: null })
          }
        >
          {draft?.key ? 'Choose' : 'Assign'}
        </Button>
      </li>
    )
  }

  return (
    <dialog
      open
      aria-label="Hotkeys"
      className="fixed top-1/2 left-1/2 z-[1200] m-0 flex h-[min(92dvh,900px)] max-h-none w-[min(1080px,calc(100%-16px))] max-w-none -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-md border-0 bg-popover p-4 text-popover-foreground shadow-xl"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 mr-auto font-medium text-xl">Hotkeys</h2>
        <Button
          size="sm"
          disabled={!shouldConfirmHotkeyReset(overrides)}
          onClick={() => setIsResetAllConfirmOpen(true)}
        >
          Reset all
        </Button>
        <Button size="sm" onClick={downloadOverrides}>
          Export
        </Button>
        <Button size="sm" onClick={() => fileInputRef.current?.click()}>
          Import
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="Import hotkeys file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            void importOverrides(file)
          }}
        />
        <Button size="sm" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>

      <div
        ref={panelRef}
        tabIndex={-1}
        data-testid="hotkey-assignment"
        className="flex min-h-28 shrink-0 flex-col justify-center gap-2 rounded-lg border bg-card p-3 outline-none"
      >
        {done && (
          <output className="font-medium text-success text-sm">{done}</output>
        )}
        {!draft && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="default"
                onClick={() => fill({ action: null, key: null })}
              >
                <MdKeyboard aria-hidden /> Assign a key
              </Button>
              <Button
                variant="outline"
                onClick={() => searchRef.current?.focus()}
              >
                <MdList aria-hidden /> Assign a command
              </Button>
            </div>
            <p className="m-0 text-muted-foreground text-sm">
              Click or press a key to give it a command, or find a command and
              give it a key.
            </p>
          </>
        )}
        {draft && (
          <div className="flex flex-wrap items-center gap-2">
            {slot(
              'Press or click a key',
              draft.key && formatHotkey(draft.key),
              () => setDraft({ ...draft, key: null }),
            )}
            <span aria-hidden>→</span>
            {slot(
              'Choose a command',
              draft.action && actionName(draft.action),
              () => setDraft({ ...draft, action: null }),
            )}
            {oldKeys.length > 0 && (
              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={keepOld}
                  onChange={(event) => setKeepOld(event.target.checked)}
                />
                Keep {oldKeys.map(formatHotkey).join(', ')} too
              </label>
            )}
            <Button size="sm" className="ml-auto" onClick={() => finish('')}>
              Cancel
            </Button>
          </div>
        )}
        {draft?.key && isBrowserHotkey(draft.key) && (
          <p className="m-0 text-sm text-warning">
            Browsers use {formatHotkey(draft.key)} themselves, so it may not
            reach the map.
          </p>
        )}
        {needsCommand && owner && draft?.key && (
          <p className="m-0 text-muted-foreground text-sm">
            {formatHotkey(draft.key)} is {actionName(owner)} now.
          </p>
        )}
        {conflict && (
          <Alert severity="warning">
            <p className="m-0 mb-2">
              <b>{formatHotkey(conflict.key)}</b> is already{' '}
              <b>{actionName(conflict.owner)}</b>. Settle it here, or press
              another key.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="default"
                onClick={() => settle('move')}
              >
                Use it, then pick a new key for {actionName(conflict.owner)}
              </Button>
              {oldKeys.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => settle('swap')}
                >
                  Swap: {actionName(conflict.owner)} gets{' '}
                  {oldKeys.map(formatHotkey).join(', ')}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => settle('take')}
              >
                {bindings[conflict.owner].length > 1
                  ? `Use it: ${actionName(conflict.owner)} keeps ${bindings[
                      conflict.owner
                    ]
                      .filter((key) => key !== conflict.key)
                      .map(formatHotkey)
                      .join(', ')}`
                  : `Use it: ${actionName(conflict.owner)} gets no key`}
              </Button>
            </div>
          </Alert>
        )}
      </div>

      <HotkeyKeyboard
        config={buildHotkeyConfig(overrides)}
        modifiers={modifiers}
        onModifier={(modifier) => {
          const next = new Set(clicked)
          if (!next.delete(modifier)) next.add(modifier)
          setClicked(next)
        }}
        chosenKey={draft?.key ?? null}
        commandKeys={draft?.action ? bindings[draft.action] : []}
        onKey={pressKey}
      />

      <TextField
        ref={searchRef}
        label={
          needsCommand && draft?.key
            ? `Find a command for ${formatHotkey(draft.key)}`
            : 'Find a command'
        }
        placeholder="Type part of its name, or a key"
        size="sm"
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const step = event.key === 'ArrowDown' ? 1 : -1
            setActiveRow((index) =>
              Math.min(found.length - 1, Math.max(0, index + step)),
            )
          } else if (event.key === 'Enter' && found.length) {
            event.preventDefault()
            if (needsCommand) chooseCommand(found[activeRow]?.id ?? found[0].id)
            else if (searchText.trim()) fill({ action: found[0].id, key: null })
          }
        }}
      />
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))] gap-x-6 p-0">
        {found.map((action, index) =>
          !searchText.trim() && found[index - 1]?.group !== action.group
            ? [
                <li key={action.group} className="col-span-full mt-2 px-2">
                  <h3 className="m-0 font-semibold text-muted-foreground text-sm">
                    {action.group}
                  </h3>
                </li>,
                row(action, index),
              ]
            : row(action, index),
        )}
      </ul>
      {found.length === 0 && <output>No commands match.</output>}
      <p className="m-0 text-muted-foreground text-sm">
        On the map, hold Shift and drag to add the pieces you can see in a box.
        Hold Ctrl (Cmd on a Mac) and drag to take everything in the box out of
        the selection. Hold both to add hidden pieces too. Shift-click or
        Ctrl-click adds or removes one piece.
      </p>
      <Dialog
        open={isResetAllConfirmOpen}
        onOpenChange={(open) => {
          if (!open) setIsResetAllConfirmOpen(false)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle id="reset-all-hotkeys-title">
              Reset all hotkeys?
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-2">
            <DialogDescription className="text-base">
              This replaces your {customHotkeyCount} custom hotkeys with the
              defaults. You can download your current hotkeys first to keep a
              copy.
            </DialogDescription>
          </div>
          <DialogFooter>
            <Button onClick={() => setIsResetAllConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (downloadOverrides()) resetAllHotkeys()
              }}
            >
              Download and reset
            </Button>
            <Button variant="destructive" onClick={resetAllHotkeys}>
              Reset anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </dialog>
  )
}

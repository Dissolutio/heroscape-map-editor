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
import { Alert, Separator } from '@/components/ui/misc'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSnackbar } from 'notistack'
import {
  assignActionHotkey,
  exportHotkeyFile,
  filterHotkeyActions,
  getActionHotkeys,
  getCustomHotkeyCount,
  HOTKEY_ACTIONS,
  hotkeyFromKeyboardEvent,
  parseHotkeyFile,
  resetActionHotkeys,
  shouldConfirmHotkeyReset,
  swapActionHotkeys,
  updateActionHotkeys,
  type HotkeyAction,
} from '../data/hotkeys'
import { useBackButton } from '../hooks/useBackButton'
import useBoundStore from '../store/store'

type PendingConflict = {
  action: HotkeyAction
  conflicts: { action: HotkeyAction; key: string }[]
  reset?: boolean
}

type RecordedFeedback =
  { action: HotkeyAction; key: string } | { message: string }

const isMacPlatform = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

const formatHotkeyPart = (part: string) =>
  part === 'mod'
    ? isMacPlatform()
      ? 'Cmd'
      : 'Ctrl'
    : part[0].toUpperCase() + part.slice(1)

const formatHotkey = (key: string) => {
  const parts = key.split('+')
  const keyPart = parts.pop() ?? ''
  const orderedModifiers = ['shift', 'mod', 'alt'].filter((part) =>
    parts.includes(part),
  )
  return [...orderedModifiers, keyPart].map(formatHotkeyPart).join(' + ')
}

const formatRecordingPreview = (event: KeyboardEvent) => {
  const modifiers = [
    ...(event.shiftKey ? ['shift'] : []),
    ...(event.ctrlKey || event.metaKey ? ['mod'] : []),
    ...(event.altKey ? ['alt'] : []),
  ]
  const isModifierKey = ['shift', 'control', 'ctrl', 'meta', 'alt'].includes(
    event.key.toLowerCase(),
  )

  if (isModifierKey) {
    return modifiers.length
      ? `${modifiers.map(formatHotkeyPart).join(' + ')} + …`
      : ''
  }
  const key = hotkeyFromKeyboardEvent(event)
  return key ? formatHotkey(key) : ''
}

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
  const pendingRecordingKeyRef = useRef<{ key: string; code: string } | null>(
    null,
  )
  const [listeningAction, setListeningAction] = useState<HotkeyAction | null>(
    null,
  )
  const [recordingPreview, setRecordingPreview] = useState('')
  const [recordedFeedback, setRecordedFeedback] =
    useState<RecordedFeedback | null>(null)
  const [searchText, setSearchText] = useState('')
  const [isResetAllConfirmOpen, setIsResetAllConfirmOpen] = useState(false)
  const [pendingConflict, setPendingConflict] =
    useState<PendingConflict | null>(null)
  const currentBindings = getActionHotkeys(overrides)
  const defaultBindings = getActionHotkeys({})
  const customHotkeyCount = getCustomHotkeyCount(overrides)
  const filteredActions = filterHotkeyActions(
    HOTKEY_ACTIONS,
    currentBindings,
    searchText,
  )

  useEffect(() => {
    if (!open) {
      setListeningAction(null)
      setRecordingPreview('')
      setRecordedFeedback(null)
      setSearchText('')
      setIsResetAllConfirmOpen(false)
      pendingRecordingKeyRef.current = null
      setPendingConflict(null)
    }
  }, [open])

  useEffect(() => {
    if (!recordedFeedback) return
    const timeout = window.setTimeout(() => setRecordedFeedback(null), 3000)
    const dismiss = () => setRecordedFeedback(null)
    window.addEventListener('pointerdown', dismiss, true)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('pointerdown', dismiss, true)
    }
  }, [recordedFeedback])

  useEffect(() => {
    if (!open || !listeningAction) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        pendingRecordingKeyRef.current = null
        setRecordingPreview('')
        setListeningAction(null)
        return
      }
      const key = hotkeyFromKeyboardEvent(event)
      event.preventDefault()
      event.stopPropagation()
      setRecordingPreview(formatRecordingPreview(event))
      if (!key) return
      pendingRecordingKeyRef.current = {
        key,
        code: event.code || event.key.toLowerCase(),
      }
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      const pending = pendingRecordingKeyRef.current
      const code = event.code || event.key.toLowerCase()
      if (!pending || pending.code !== code) {
        setRecordingPreview(formatRecordingPreview(event))
        return
      }
      event.preventDefault()
      event.stopPropagation()
      pendingRecordingKeyRef.current = null
      const result = assignActionHotkey(overrides, listeningAction, pending.key)
      if (result.conflict) {
        setPendingConflict({
          action: listeningAction,
          conflicts: [{ action: result.conflict, key: pending.key }],
        })
      } else {
        setHotkeyOverrides(result.overrides)
        setPendingConflict(null)
        setRecordingPreview('')
        setListeningAction(null)
        setRecordedFeedback({ action: listeningAction, key: pending.key })
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
    }
  }, [listeningAction, open, overrides, setHotkeyOverrides])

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
    setListeningAction(null)
    setRecordingPreview('')
    pendingRecordingKeyRef.current = null
    setPendingConflict(null)
    setRecordedFeedback({ message: 'Hotkeys reset to defaults' })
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

  const actionName = (action: HotkeyAction) =>
    HOTKEY_ACTIONS.find(({ id }) => id === action)?.label ?? action
  const feedbackMessage = recordedFeedback
    ? 'message' in recordedFeedback
      ? recordedFeedback.message
      : `${actionName(recordedFeedback.action)}: ${formatHotkey(recordedFeedback.key)}`
    : ''

  return (
    <dialog
      open
      aria-label="Hotkeys"
      className="fixed top-1/2 left-1/2 z-[1200] m-0 max-h-[min(85vh,900px)] w-[min(760px,calc(100%-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md border-0 bg-popover p-4 text-popover-foreground shadow-xl"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="m-0 font-medium text-xl">Hotkeys</h2>
          <Button size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        <p className="m-0 text-muted-foreground text-sm">
          Hold Shift and drag to add the pieces you can see in a box. Hold Ctrl
          (Cmd on a Mac) and drag to add hidden pieces too. Shift-click or
          Ctrl-click adds or removes one piece.
        </p>
        <TextField
          label="Search hotkeys"
          size="sm"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />
        {Boolean(listeningAction || recordedFeedback) && (
          <Alert severity="info">
            {listeningAction
              ? recordingPreview
                ? `Recording ${actionName(listeningAction)}: ${recordingPreview}. Release to set. Escape cancels.`
                : `Press a key combination for ${actionName(listeningAction)}. Escape cancels.`
              : feedbackMessage}
          </Alert>
        )}
        {pendingConflict && (
          <Alert
            severity="warning"
            action={
              <div className="flex gap-2">
                <Button
                  variant="plain"
                  size="sm"
                  onClick={() => {
                    const conflict = pendingConflict
                    setHotkeyOverrides(
                      conflict.reset
                        ? resetActionHotkeys(overrides, conflict.action, true)
                            .overrides
                        : swapActionHotkeys(
                            overrides,
                            conflict.action,
                            conflict.conflicts[0].action,
                            conflict.conflicts[0].key,
                          ),
                    )
                    setPendingConflict(null)
                    setListeningAction(null)
                    setRecordingPreview('')
                    pendingRecordingKeyRef.current = null
                    if (!conflict.reset) {
                      setRecordedFeedback({
                        action: conflict.action,
                        key: conflict.conflicts[0].key,
                      })
                    }
                  }}
                >
                  Swap
                </Button>
                <Button
                  variant="plain"
                  size="sm"
                  onClick={() => {
                    setPendingConflict(null)
                    setListeningAction(null)
                    setRecordingPreview('')
                    pendingRecordingKeyRef.current = null
                  }}
                >
                  Cancel
                </Button>
              </div>
            }
          >
            {pendingConflict.reset
              ? `Resetting ${actionName(pendingConflict.action)} conflicts with `
              : `${formatHotkey(pendingConflict.conflicts[0].key)} is assigned to `}
            {pendingConflict.conflicts
              .map(
                ({ action, key }) =>
                  `${actionName(action)} (${formatHotkey(key)})`,
              )
              .join(', ')}
            . Swap the bindings or cancel.
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (shouldConfirmHotkeyReset(overrides)) {
                setIsResetAllConfirmOpen(true)
              } else {
                setHotkeyOverrides({})
              }
            }}
          >
            Reset all hotkeys
          </Button>
          <Button size="sm" variant="outline" onClick={downloadOverrides}>
            Export hotkeys
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            Import hotkeys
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
        </div>
        {filteredActions.length ? (
          filteredActions.reduce<ReactNode[]>((sections, action, index) => {
            if (
              index === 0 ||
              filteredActions[index - 1].group !== action.group
            ) {
              sections.push(
                <h3
                  key={`group-${action.group}`}
                  className="m-0 font-normal text-base"
                >
                  {action.group}
                </h3>,
              )
            }
            sections.push(
              <fieldset
                key={action.id}
                aria-label={`${action.label} hotkey`}
                className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0 py-1"
              >
                <p className="m-0 flex-[1_1_190px]">{action.label}</p>
                <output
                  className="m-0 min-w-[105px] text-muted-foreground text-sm"
                  aria-label={`${action.label} current keys`}
                >
                  {currentBindings[action.id].length
                    ? currentBindings[action.id].map(formatHotkey).join(', ')
                    : 'Unbound'}
                </output>
                <Button
                  size="sm"
                  onClick={() => {
                    setPendingConflict(null)
                    setRecordedFeedback(null)
                    setRecordingPreview('')
                    pendingRecordingKeyRef.current = null
                    setListeningAction(action.id)
                  }}
                >
                  Change
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    setHotkeyOverrides(
                      updateActionHotkeys(overrides, action.id, []),
                    )
                  }
                >
                  Clear
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    const result = resetActionHotkeys(overrides, action.id)
                    if (result.conflicts.length) {
                      setPendingConflict({
                        action: action.id,
                        conflicts: result.conflicts,
                        reset: true,
                      })
                    } else {
                      setHotkeyOverrides(result.overrides)
                    }
                  }}
                  disabled={
                    currentBindings[action.id].join(',') ===
                    defaultBindings[action.id].join(',')
                  }
                >
                  Reset
                </Button>
              </fieldset>,
            )
            if (
              index === filteredActions.length - 1 ||
              filteredActions[index + 1].group !== action.group
            ) {
              sections.push(<Separator key={`divider-${action.group}`} />)
            }
            return sections
          }, [])
        ) : (
          <output>No matches</output>
        )}
      </div>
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

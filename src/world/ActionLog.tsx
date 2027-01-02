import {
  MdAdd,
  MdDeleteOutline,
  MdFlag,
  MdOpenWith,
  MdRedo,
  MdRotateRight,
  MdTransform,
  MdUndo,
  MdWarningAmber,
} from 'react-icons/md'
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import useBoundStore from '../store/store'
import SelectionRecallButton from '../controls/SelectionRecallButton'
import SavedSelections from './SavedSelections'
import {
  ACTION_LOG_COLLAPSED_TIMEOUT_MS,
  type ActionLogEntry,
  type ActionLogKind,
} from '../store/action-log'
import './ActionLog.css'

const ROW_HEIGHT = 22
const WINDOW_SIZE = 12

const icons = {
  place: MdAdd,
  move: MdOpenWith,
  rotate: MdRotateRight,
  delete: MdDeleteOutline,
  deselect: MdDeleteOutline,
  convert: MdTransform,
  adapt: MdTransform,
  marker: MdFlag,
  undo: MdUndo,
  redo: MdRedo,
  warning: MdWarningAmber,
} satisfies Record<ActionLogKind, typeof MdAdd>

function ActionRow({
  entry,
  isNewest,
  isExpanded,
  onExpire,
}: {
  entry: ActionLogEntry
  isNewest: boolean
  isExpanded: boolean
  onExpire: (id: string) => void
}) {
  // One timeout per row, no ticking clock: the row just fades when it gets old.
  const [hasTimedOut, setHasTimedOut] = useState(
    () => Date.now() - entry.time >= ACTION_LOG_COLLAPSED_TIMEOUT_MS,
  )
  const isIdle = !isExpanded && hasTimedOut
  const Icon = icons[entry.kind]

  useEffect(() => {
    if (hasTimedOut) return
    const remainingMs = Math.max(
      0,
      ACTION_LOG_COLLAPSED_TIMEOUT_MS - (Date.now() - entry.time),
    )
    const timeout = window.setTimeout(() => setHasTimedOut(true), remainingMs)
    return () => window.clearTimeout(timeout)
  }, [entry.time, hasTimedOut])

  useEffect(() => {
    if (!isIdle) return
    const motionPreference = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    )
    const expireWithoutMotion = () => {
      if (motionPreference.matches) onExpire(entry.id)
    }
    expireWithoutMotion()
    motionPreference.addEventListener('change', expireWithoutMotion)
    return () =>
      motionPreference.removeEventListener('change', expireWithoutMotion)
  }, [entry.id, isIdle, onExpire])

  return (
    <div
      className={[
        'action-log__row',
        `action-log__row--${entry.kind}`,
        isNewest && 'action-log__row--latest',
        isIdle && 'action-log__row--idle',
      ]
        .filter(Boolean)
        .join(' ')}
      onAnimationEnd={(event) => {
        if (event.animationName === 'action-log-idle-fade' && !isExpanded) {
          onExpire(entry.id)
        }
      }}
      key={entry.id}
      title={entry.text}
    >
      <Icon aria-hidden="true" className="action-log__icon" />
      <span>
        {entry.selection && entry.selectionLabel ? (
          <SelectionLinkedText entry={entry} disabled={isIdle} />
        ) : (
          entry.text
        )}
      </span>
    </div>
  )
}

function SelectionLinkedText({
  entry,
  disabled,
}: {
  entry: ActionLogEntry
  disabled: boolean
}) {
  const label = entry.selectionLabel
  const selection = entry.selection
  if (!label || !selection) return entry.text
  const index = entry.text.indexOf(label)
  const link = (
    <SelectionRecallButton
      className="action-log__selection-link"
      disabled={disabled}
      label={`Recall selection: ${label}`}
      selection={selection}
      switchToSelectMode
    >
      {label}
    </SelectionRecallButton>
  )
  if (index < 0) {
    return (
      <>
        {entry.text} {link}
      </>
    )
  }
  return (
    <>
      {entry.text.slice(0, index)}
      {link}
      {entry.text.slice(index + label.length)}
    </>
  )
}

const MemoizedActionRow = memo(ActionRow)

export default function ActionLog() {
  const entries = useBoundStore((state) => state.actionLog)
  const savedSelections = useBoundStore((state) => state.savedSelections)
  const isDraggingPiece = useBoundStore((state) => state.isDraggingPiece)
  const [isExpanded, setIsExpanded] = useState(false)
  const [scrollTop, setScrollTop] = useState(0)
  const [expiredEntryIDs, setExpiredEntryIDs] = useState<Set<string>>(
    () => new Set(),
  )
  const listRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const previousLength = useRef(entries.length)
  const latestEntryID = entries[entries.length - 1]?.id
  const latestEntry = entries[entries.length - 1]
  const previousLatestEntryID = useRef(latestEntryID)
  const [hasNewAction, setHasNewAction] = useState(false)
  const previousShiftLength = useRef(entries.length)
  const [isListSettling, setIsListSettling] = useState(false)
  const expireEntry = useCallback((id: string) => {
    setExpiredEntryIDs((expired) => {
      if (expired.has(id)) return expired
      return new Set(expired).add(id)
    })
  }, [])

  useEffect(() => {
    if (!latestEntryID || latestEntryID === previousLatestEntryID.current) {
      return
    }
    previousLatestEntryID.current = latestEntryID
    setHasNewAction(true)
    const timeout = window.setTimeout(() => setHasNewAction(false), 700)
    return () => window.clearTimeout(timeout)
  }, [latestEntryID])

  useEffect(() => {
    if (!isExpanded) return
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !sectionRef.current?.contains(event.target)
      ) {
        setIsExpanded(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsExpanded(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [isExpanded])

  useEffect(() => {
    if (isExpanded && entries.length > previousLength.current) {
      const list = listRef.current
      if (
        list &&
        list.scrollHeight - list.scrollTop - list.clientHeight < ROW_HEIGHT * 2
      ) {
        list.scrollTop = list.scrollHeight
      }
    }
    previousLength.current = entries.length
  }, [entries.length, isExpanded])

  useEffect(() => {
    if (entries.length <= previousShiftLength.current) return
    previousShiftLength.current = entries.length
    setIsListSettling(true)
    const frame = window.requestAnimationFrame(() => setIsListSettling(false))
    return () => window.cancelAnimationFrame(frame)
  }, [entries.length])

  useEffect(() => {
    if (!isExpanded) return
    const list = listRef.current
    if (list && list.scrollTop === 0) list.scrollTop = list.scrollHeight
  }, [isExpanded])

  if (!entries.length && !savedSelections.length) return null

  const firstVisible = isExpanded
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2)
    : Math.max(0, entries.length - 5)
  const endVisible = isExpanded
    ? Math.min(entries.length, firstVisible + WINDOW_SIZE)
    : entries.length
  const visibleEntries = entries
    .slice(firstVisible, endVisible)
    .filter((entry) => isExpanded || !expiredEntryIDs.has(entry.id))
  return (
    <section
      ref={sectionRef}
      aria-label="Action log"
      className={[
        'action-log',
        isExpanded && 'action-log--expanded',
        isDraggingPiece && 'action-log--dragging',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {isExpanded && <SavedSelections onRecall={() => setIsExpanded(false)} />}
      {isExpanded && entries.length > 0 && (
        <div
          aria-live="polite"
          aria-relevant="additions text"
          className={[
            'action-log__list',
            isListSettling && 'action-log__list--settling',
          ]
            .filter(Boolean)
            .join(' ')}
          id="action-log-entries"
          onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
          onWheel={(event) => {
            event.stopPropagation()
          }}
          ref={listRef}
          role="log"
        >
          {firstVisible > 0 && (
            <div
              aria-hidden="true"
              style={{ height: firstVisible * ROW_HEIGHT }}
            />
          )}
          {visibleEntries.map((entry) => (
            <MemoizedActionRow
              entry={entry}
              isNewest={entry.id === entries[entries.length - 1]?.id}
              isExpanded={isExpanded}
              onExpire={expireEntry}
              key={entry.id}
            />
          ))}
          {endVisible < entries.length && (
            <div
              aria-hidden="true"
              style={{ height: (entries.length - endVisible) * ROW_HEIGHT }}
            />
          )}
        </div>
      )}
      <button
        aria-controls={
          isExpanded && entries.length > 0 ? 'action-log-entries' : undefined
        }
        aria-expanded={isExpanded}
        aria-label={isExpanded ? 'Close action log' : 'Show action log'}
        className="action-log__toggle"
        onClick={() => setIsExpanded((expanded) => !expanded)}
        type="button"
      >
        <span
          aria-hidden="true"
          className={[
            'action-log__dot',
            latestEntry && `action-log__dot--${latestEntry.kind}`,
            hasNewAction && 'action-log__dot--pulse',
          ]
            .filter(Boolean)
            .join(' ')}
          key={latestEntryID}
        />
      </button>
    </section>
  )
}

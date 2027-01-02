import { Button } from '@/components/ui/button'
import type { ReactNode, Ref } from 'react'
import { MdBrush, MdColorize, MdSearch } from 'react-icons/md'
import { LuHand, LuSquareDashed } from 'react-icons/lu'
import { TbHexagonPlus, TbHexagonPlusFilled } from 'react-icons/tb'
import {
  TOUCH_FIRST_MEDIA_QUERY,
  useMediaQuery,
} from '../../hooks/useMediaQuery'
import useBoundStore from '../../store/store'
import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../../types'
import { toolsForSelection } from '../landscape/landscapeState'
import { toggleMultiSelect } from '../toggleMultiSelect'
import { choosePiece, endPick } from './choosePiece'

type Tool = {
  name: string
  label?: string
  title: string
  icon: ReactNode
  pressed?: boolean
  expanded?: boolean
  run: () => void
  ref?: Ref<HTMLButtonElement>
}

/** The dock's toolbar. A new button is one more entry in the list. */
export function DockTools({
  activeID,
  painting,
  search,
  selecting = false,
  children,
}: {
  activeID: string
  painting: boolean
  /** Landscape, with something selected or a box being drawn. */
  selecting?: boolean
  /** Desktop only. */
  search?: {
    open: boolean
    toggle: () => void
    ref: Ref<HTMLButtonElement>
    hint: string
  }
  /** Comes first: Undo and Redo on desktop. */
  children?: ReactNode
}) {
  const picking = useBoundStore((s) => s.penMode === PICK_PEN_MODE)
  const toggle = useBoundStore((s) => s.togglePenMode)
  const touch = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const pointerIsFine = useMediaQuery('(pointer: fine)')
  const movePieces = useBoundStore((s) => s.isMovePiecesEnabled)
  const setMovePieces = useBoundStore((s) => s.setIsMovePiecesEnabled)
  const multi = useBoundStore((s) => s.isPhoneMultiSelect)
  const boxing = useBoundStore((s) => s.touchBox !== null)
  const tools: Tool[] = []
  tools.push({
    name: 'Move pieces',
    title: movePieces
      ? `Dragging moves pieces. ${pointerIsFine ? 'Click' : 'Tap'} to only move the camera.`
      : `Dragging only moves the camera. ${pointerIsFine ? 'Click' : 'Tap'} to move pieces again.`,
    icon: <LuHand />,
    pressed: movePieces,
    run: () => setMovePieces(!movePieces),
  })
  tools.push(
    {
      name: 'Paint',
      title: painting
        ? 'Stop painting with the Active Piece'
        : 'Paint with the Active Piece',
      icon: <MdBrush />,
      pressed: painting,
      run: () => {
        if (painting) toggle(SELECT_PEN_MODE)
        else choosePiece(activeID, true)
      },
    },
    {
      name: 'Pick from map',
      title: touch
        ? 'Tap a piece to make it the Active Piece'
        : 'Click a piece to make it the Active Piece',
      icon: <MdColorize />,
      pressed: picking,
      run: () => (picking ? endPick() : toggle(PICK_PEN_MODE)),
    },
  )
  if (touch)
    tools.push({
      name: 'Box select',
      title: 'Draw a box to select pieces',
      icon: <LuSquareDashed />,
      pressed: boxing || undefined,
      run: () => {
        const store = useBoundStore.getState()
        if (boxing) store.setTouchBox(null)
        else store.startTouchBox()
      },
    })
  if (search)
    tools.push({
      name: 'Build picker',
      title: 'Search pieces',
      label: search.hint,
      icon: <MdSearch />,
      expanded: search.open,
      ref: search.ref,
      run: search.toggle,
    })
  const shown = selecting
    ? toolsForSelection(tools, {
        name: 'Multi-select',
        title: multi ? 'Stop selecting several' : 'Select several pieces',
        icon: multi ? <TbHexagonPlusFilled /> : <TbHexagonPlus />,
        pressed: multi,
        run: toggleMultiSelect,
      })
    : tools
  return (
    <div className="dock-tools">
      {children}
      {shown.map((tool) => (
        <Button
          key={tool.name}
          ref={tool.ref}
          variant="ghost"
          aria-label={tool.name}
          aria-pressed={tool.pressed}
          aria-expanded={tool.expanded}
          title={tool.title}
          onClick={tool.run}
        >
          {tool.icon}
          {tool.label && <span className="sr-only">{tool.label}</span>}
        </Button>
      ))}
    </div>
  )
}

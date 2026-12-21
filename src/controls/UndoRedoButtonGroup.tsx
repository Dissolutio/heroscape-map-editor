import { Button } from '@/components/ui/button'
import { FcRedo, FcUndo } from 'react-icons/fc'
import { MdRedo, MdUndo } from 'react-icons/md'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import useTemporalStore from '../hooks/useTemporalStore'
import {
  redoWithSelectionRestore,
  undoWithSelectionRestore,
} from '../utils/undoWithSelectionRestore'

const UndoRedoButtonGroup = ({ compact = false }: { compact?: boolean }) => {
  // we do things strange in this component to have react pastStates/futureStates and show
  // the user a count of actions in either direction
  // const { undo, redo } = useBoundStore.temporal.getState()
  const { pastStates, futureStates } = useTemporalStore(
    // biome-ignore lint/suspicious/noExplicitAny: <explanation>
    (state: any) => state,
  )
  const showHotkeyHints = useHotkeyHintVisibility()
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div role="group" className="inline-flex">
      {/* <Button onClick={() => useBoundStore.temporal.getState().clear()}>CLEAR</Button> */}
      <Button
        variant={compact ? 'plain' : 'default'}
        title={
          showHotkeyHints
            ? `(ctrl/cmd + Z) (${pastStates.length} undoable actions)`
            : `${pastStates.length} undoable actions`
        }
        aria-label={`Undo (${pastStates.length} undoable actions)`}
        onClick={() => undoWithSelectionRestore()}
        size="sm"
        disabled={compact && pastStates.length === 0}
        className={
          compact
            ? 'min-h-11 min-w-11'
            : 'rounded-r-none border-primary-foreground/20 border-r text-[0.7em]'
        }
      >
        {compact ? <MdUndo /> : <FcUndo size={16} />}
        {!compact && 'Undo'}
      </Button>
      <Button
        variant={compact ? 'plain' : 'default'}
        title={
          showHotkeyHints
            ? `(ctrl/cmd + Y) (${futureStates.length} redoable actions)`
            : `${futureStates.length} redoable actions`
        }
        aria-label={`Redo (${compact ? futureStates.length : pastStates.length} undoable actions)`}
        onClick={() => redoWithSelectionRestore()}
        size="sm"
        disabled={compact && futureStates.length === 0}
        className={
          compact ? 'min-h-11 min-w-11' : 'rounded-l-none text-[0.7em]'
        }
      >
        {compact ? <MdRedo /> : <FcRedo size={16} />}
        {!compact && 'Redo'}
      </Button>
    </div>
  )
}

export default UndoRedoButtonGroup

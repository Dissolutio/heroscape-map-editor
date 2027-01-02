import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { LuMinus, LuPlus, LuSquareDashed } from 'react-icons/lu'
import { useBackButton } from '../hooks/useBackButton'
import useBoundStore from '../store/store'
import { deselectPieces } from '../world/BoxSelectionController'

/** Says what the box drawn on the map would take, and takes it or not. */
export function TouchBoxBar() {
  const uids = useBoundStore((s) => s.touchBox?.uids ?? null)
  const isDeselect = useBoundStore((s) => !!s.touchBox?.isDeselect)
  const hasSelection = useBoundStore((s) => s.selectedPieceIDs.length > 0)
  const end = () => useBoundStore.getState().setTouchBox(null)
  useBackButton(true, end)
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role=dialog]'))
        return
      // Escape would also drop the selection.
      event.preventDefault()
      event.stopPropagation()
      useBoundStore.getState().setTouchBox(null)
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [])
  return (
    <div className="dock-box-bar" data-testid="box-select-bar">
      <span aria-live="polite">
        {uids === null
          ? isDeselect
            ? 'Draw a box around what to deselect'
            : 'Draw a box around the pieces'
          : `${uids.length} ${uids.length === 1 ? 'piece' : 'pieces'}`}
      </span>
      {hasSelection && (
        <fieldset className="dock-box-mode">
          <legend className="sr-only">What the box does</legend>
          {[false, true].map((deselect) => (
            <Button
              key={String(deselect)}
              variant="ghost"
              aria-pressed={isDeselect === deselect}
              onClick={() =>
                useBoundStore
                  .getState()
                  .setTouchBox({ uids, isDeselect: deselect })
              }
            >
              {deselect ? (
                <LuMinus aria-hidden="true" />
              ) : (
                <LuPlus aria-hidden="true" />
              )}
              {deselect ? 'Deselect' : 'Select'}
            </Button>
          ))}
        </fieldset>
      )}
      <div className="flex gap-3">
        <Button className="min-h-11 min-w-28" variant="outline" onClick={end}>
          Cancel
        </Button>
        <Button
          className="min-h-11 min-w-28"
          variant="default"
          disabled={!uids?.length}
          onClick={() => {
            const store = useBoundStore.getState()
            end()
            if (isDeselect) return deselectPieces(uids ?? [])
            store.setSelectedPieceIDs([
              ...store.selectedPieceIDs,
              ...(uids ?? []),
            ])
          }}
        >
          <LuSquareDashed aria-hidden="true" className="dock-box-icon" />
          {isDeselect ? 'Deselect' : 'Select'}
        </Button>
      </div>
    </div>
  )
}

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { LuSquareDashed } from 'react-icons/lu'
import { useBackButton } from '../hooks/useBackButton'
import useBoundStore from '../store/store'

/** Says what the box drawn on the map would take, and takes it or not. */
export function TouchBoxBar() {
  const uids = useBoundStore((s) => s.touchBox?.uids ?? null)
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
          ? 'Draw a box around the pieces'
          : `${uids.length} ${uids.length === 1 ? 'piece' : 'pieces'}`}
      </span>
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
            store.setSelectedPieceIDs([
              ...store.selectedPieceIDs,
              ...(uids ?? []),
            ])
          }}
        >
          <LuSquareDashed aria-hidden="true" className="dock-box-icon" />
          Select
        </Button>
      </div>
    </div>
  )
}

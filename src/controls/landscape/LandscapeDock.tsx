import { Button } from '@/components/ui/button'
import type { ReactNode } from 'react'
import { MdKeyboardReturn, MdRotateRight } from 'react-icons/md'
import { DockTools } from '../buildDock/DockTools'
import { useDragProblem } from '../useDragProblem'
import { DraftMarker, LandscapeMarkerStrip } from './LandscapeMarkerStrip'
import type { getStripState } from './landscapeState'
import { SelectionCard } from './SelectionPicture'

/**
 * A phone held sideways: tools float at the map's left edge, a strip runs along
 * the bottom, and what is in hand sits in the lower right corner.
 */
export function LandscapeDock({
  state,
  activeID,
  painting,
  isMarker,
  isShowingToolbox,
  hint,
  pieces,
  toolbox,
  active,
  onEditMarker,
}: {
  state: ReturnType<typeof getStripState>
  activeID: string
  painting: boolean
  isMarker: boolean
  isShowingToolbox: boolean
  hint: string | null
  pieces: ReactNode
  toolbox: ReactNode
  active: ReactNode
  /** Opens the editor for the marker pen. */
  onEditMarker: () => void
}) {
  const dragging = state === 'drag'
  return (
    <>
      <div className="land-tools">
        <DockTools
          activeID={activeID}
          painting={painting}
          selecting={isShowingToolbox || state === 'box'}
        />
      </div>
      {/* The row stays mounted under the others: it keeps its place, and a
          tile being pulled out of it must not go. */}
      <div className="land-strip">
        <div
          className="land-pieces"
          data-covered={isShowingToolbox || isMarker}
        >
          {pieces}
        </div>
        {isMarker && !isShowingToolbox && (
          <LandscapeMarkerStrip onEdit={onEditMarker} />
        )}
        {isShowingToolbox && toolbox}
      </div>
      {state !== 'box' && state !== 'resize' && (
        <div className="land-card">
          {isShowingToolbox ? (
            <SelectionCard />
          ) : (
            <>
              {active}
              {isMarker && <DraftMarker />}
            </>
          )}
        </div>
      )}
      {hint && state === 'pieces' && (
        <div className="land-hint" aria-live="polite">
          <span>{hint}</span>
        </div>
      )}
      {dragging && <DropBack />}
    </>
  )
}

/** A second finger anywhere turns the dragged piece, this button included. */
function DropBack() {
  const problem = useDragProblem()
  return (
    <>
      <Button className="land-turn" variant="default">
        <MdRotateRight aria-hidden="true" />
        Turn
      </Button>
      <div className="land-drop">
        {problem && (
          <span className="dock-turn-problem" data-kind={problem.kind}>
            {problem.text}
          </span>
        )}
      </div>
      {/* Small, in the Active Piece's place: a finger over the rest of the strip
          is still placing on the map's lower rows. */}
      <div className="land-drop-back" data-return-zone="">
        <div>
          <MdKeyboardReturn aria-hidden="true" />
          Put back
        </div>
      </div>
    </>
  )
}

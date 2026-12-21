import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { Button } from '@/components/ui/button'
import { useRef, useState } from 'react'
import useBoundStore from '../store/store'
import PenModeControls, { penModeLabel } from './PenModeControls'
import PieceSizeSelect from './PieceSizeSelect'
import RotationSelect from './RotationSelect'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'

export function BuildDock() {
  const penMode = useBoundStore((s) => s.penMode)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const markerSize = useBoundStore((s) => s.objectiveMarkerDraft.size)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const [expanded, setExpanded] = useState(false)
  const handleRef = useRef<HTMLButtonElement>(null)
  return (
    <section
      aria-label="Build dock"
      tabIndex={-1}
      className="build-controls-container"
      data-expanded={expanded}
      onKeyDown={(event) => {
        if (
          expanded &&
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !(event.target as HTMLElement).closest('[aria-expanded="true"]')
        ) {
          event.stopPropagation()
          setExpanded(false)
          handleRef.current?.focus()
        }
      }}
    >
      <Button
        ref={handleRef}
        variant="plain"
        className="build-sheet-handle"
        aria-label="Build picker"
        aria-expanded={expanded}
        aria-controls="build-picker-contents"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="build-sheet-grip" aria-hidden />
        <span>
          {is2DOpen
            ? `Viewing level ${viewingLevel}`
            : `${penModeLabel(penMode)} · ${penMode === OBJECTIVE_MARKER_PEN_MODE ? markerSize : pieceSize} hex · Level ${viewingLevel}`}
        </span>
      </Button>
      <div id="build-picker-contents" className="build-picker-contents">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Build dock
        </h2>
        {!is2DOpen && (
          <>
            <PenModeControls />
            {penMode === OBJECTIVE_MARKER_PEN_MODE ? (
              <ObjectiveMarkerControls />
            ) : (
              <PieceSizeSelect />
            )}
            <RotationSelect />
          </>
        )}
        <ViewingLevelInput />
      </div>
    </section>
  )
}

import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import PenModeControls from './PenModeControls'
import PieceSizeSelect from './PieceSizeSelect'
import RotationSelect from './RotationSelect'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'

export function BuildDock() {
  const penMode = useBoundStore((s) => s.penMode)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  return (
    <section
      aria-label="Build dock"
      tabIndex={-1}
      className="build-controls-container"
    >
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
    </section>
  )
}

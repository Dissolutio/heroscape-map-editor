import UndoRedoButtonGroup from '../UndoRedoButtonGroup'
import type { useApplyHotkeys } from '../useApplyHotkeys'
import ViewingLevelInput from '../ViewingLevelInput'

/** The middle of the left rail. It is the same whatever the app is doing. */
export function LandscapeRail({
  actions,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  return (
    <>
      <div
        role="toolbar"
        aria-label="Mobile build actions"
        aria-orientation="vertical"
        className="land-history"
      >
        <UndoRedoButtonGroup compact />
      </div>
      <div className="land-level">
        <ViewingLevelInput actions={actions} />
      </div>
    </>
  )
}

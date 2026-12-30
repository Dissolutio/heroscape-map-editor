import { Button } from '@/components/ui/button'
import { getObjectiveMarkerDraftContent } from '../../data/objectiveMarkers'
import useBoundStore from '../../store/store'
import { SELECT_PEN_MODE } from '../../types'
import { PhoneMarkerBar } from '../PhoneMarkerBar'
import { MarkerHex } from './SelectionPicture'
import { MAP_MARKS } from '../buildDock/familyNames'

/** The marker pen: back, the phone's marker bar, and quick numbers in it. */
export function LandscapeMarkerStrip({ onEdit }: { onEdit: () => void }) {
  const markers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const draft = useBoundStore((s) => s.objectiveMarkerDraft)
  const updateDraft = useBoundStore((s) => s.updateObjectiveMarkerDraft)
  const content = getObjectiveMarkerDraftContent(markers ?? [], draft)
  return (
    <div className="land-marker">
      <Button
        className="land-back"
        onClick={() => useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)}
      >
        ‹ {MAP_MARKS}
      </Button>
      <PhoneMarkerBar onEdit={onEdit} />
      <div className="land-numbers">
        {[1, 2, 3, 4].map((value) => (
          <Button
            key={value}
            variant="plain"
            aria-label={`Marker number ${value}`}
            aria-pressed={content.kind === 'number' && content.value === value}
            onClick={() =>
              updateDraft({
                content: { kind: 'number', value },
                pickedNumberOnce: !draft.pinNumber,
              })
            }
          >
            <MarkerHex value={value} style={draft.style} />
          </Button>
        ))}
      </div>
    </div>
  )
}

/** The card's picture for the marker pen: the marker that would be placed. */
export function DraftMarker() {
  const markers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const draft = useBoundStore((s) => s.objectiveMarkerDraft)
  const content = getObjectiveMarkerDraftContent(markers ?? [], draft)
  return (
    <span className="land-draft">
      <MarkerHex value={content.value} style={draft.style} />
    </span>
  )
}

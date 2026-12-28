import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useState } from 'react'
import { getObjectiveMarkerDraftContent } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'

/** The marker pen's settings on a phone: one row, and the rest on demand. */
export function PhoneMarkerBar() {
  const markers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const draft = useBoundStore((s) => s.objectiveMarkerDraft)
  const updateDraft = useBoundStore((s) => s.updateObjectiveMarkerDraft)
  const [open, setOpen] = useState(false)
  const content = getObjectiveMarkerDraftContent(markers ?? [], draft)

  return (
    <>
      <div className="dock-marker-bar">
        <ToggleGroup
          value={String(draft.size)}
          aria-label="Marker size"
          onValueChange={(value) =>
            updateDraft({ size: Number(value) as 1 | 2 })
          }
        >
          <ToggleGroupItem value="1" aria-label="1-hex marker">
            1 hex
          </ToggleGroupItem>
          <ToggleGroupItem value="2" aria-label="2-hex marker">
            2 hex
          </ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup
          value={draft.style}
          aria-label="Marker style"
          onValueChange={(style: 'black' | 'white') => updateDraft({ style })}
        >
          <ToggleGroupItem value="black">Black</ToggleGroupItem>
          <ToggleGroupItem value="white">White</ToggleGroupItem>
        </ToggleGroup>
        <Button
          variant="outline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="truncate">
            {content.value}
            {draft.name ? ` ${draft.name}` : ''}
          </span>
          {open ? 'Done' : 'More'}
        </Button>
      </div>
      {/* At the top, so the on-screen keyboard doesn't cover it. */}
      {open && (
        <div className="dock-marker-sheet">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Done
          </Button>
          <ObjectiveMarkerControls />
        </div>
      )}
    </>
  )
}

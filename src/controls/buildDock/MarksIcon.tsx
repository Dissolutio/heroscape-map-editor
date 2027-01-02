import { Button } from '@/components/ui/button'
import { OBJECTIVE_MARKER_PEN_MODE } from '../../data/objectiveMarkerConstants'
import { Pieces } from '../../types'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { MAP_MARKS } from './familyNames'

/** A glyph and a marker as they look on the map, for the button to both. */
export function MarksIcon() {
  return (
    <span aria-hidden="true" className="marks-icon">
      <PiecePickerIcon id={Pieces.glyphPower} />
      <PiecePickerIcon id={OBJECTIVE_MARKER_PEN_MODE} />
    </span>
  )
}

/**
 * Desktop, with every piece laid out: glyphs and markers have no category to
 * find them in, and there are too many to lay out too.
 */
export function DockMarksButton({
  open,
  onToggle,
}: {
  open: boolean
  onToggle: () => void
}) {
  return (
    <Button
      variant="outline"
      className="dock-marks-button dock-marks-toggle"
      aria-label="Glyphs and markers"
      aria-pressed={open}
      title={open ? 'Back to the pieces' : 'Glyphs and objective markers'}
      data-family={MAP_MARKS}
      onClick={onToggle}
    >
      <MarksIcon />
      <span>Glyphs</span>
      <span> &amp; markers</span>
    </Button>
  )
}

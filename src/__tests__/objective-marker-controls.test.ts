import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ObjectiveMarkerControls from '../controls/ObjectiveMarkerControls'
import type { ObjectiveMarker } from '../data/objectiveMarkers'

const marker = (
  size: ObjectiveMarker['size'],
  content: ObjectiveMarker['content'] = { kind: 'number', value: 1 },
): ObjectiveMarker => ({
  uid: 'marker',
  anchor: { q: 0, r: 0, s: 0, altitude: 1 },
  size,
  rotation: 5,
  style: 'white',
  content,
  name: 'Raelin',
})

function renderCompact(markerValue?: ObjectiveMarker) {
  return renderToStaticMarkup(
    createElement(ObjectiveMarkerControls, {
      marker: markerValue,
      compact: true,
      onDone: () => undefined,
    }),
  )
}

describe('compact objective marker controls', () => {
  it('shows the draft preview, content, name, appearance, pin value and Done', () => {
    const markup = renderCompact()

    expect(markup).toContain('role="img"')
    expect(markup).toContain('black 1-hex marker, 1')
    expect(markup).toContain('Marker content kind')
    expect(markup).toContain('Marker size')
    expect(markup).toContain('Marker color')
    expect(markup).toContain('Pin value')
    expect(markup).toContain('Objective marker name')
    expect(markup).toContain('Done editing objective marker')
    expect(markup).not.toContain('Type: Objective marker')
    expect(markup).not.toContain('Drag the marker to move it')
  })

  it('shows selected marker rotation only for a two-hex marker', () => {
    const twoHexMarkup = renderCompact(
      marker(2, { kind: 'text', value: 'ABC' }),
    )
    const oneHexMarkup = renderCompact(marker(1))

    expect(twoHexMarkup).toContain('white 2-hex marker, ABC')
    expect(twoHexMarkup).toContain('Rotate marker one step')
    expect(twoHexMarkup).not.toContain('Pin value')
    expect(oneHexMarkup).toContain('white 1-hex marker, 1')
    expect(oneHexMarkup).not.toContain('Rotate marker one step')
  })
})

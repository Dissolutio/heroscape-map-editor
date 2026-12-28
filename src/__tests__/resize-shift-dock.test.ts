import { type ReactElement, createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ResizeShiftDock } from '../controls/ResizeShiftDock'
import type { useApplyHotkeys } from '../controls/useApplyHotkeys'
import { partitionResizeShiftMapLoads } from '../controls/resizeShiftMapLoads'

const actions = {
  birdsEyeMaxViewingLevel: 0,
  canDecrementViewingLevel: false,
  canIncrementViewingLevel: false,
  decrementViewingLevel: () => undefined,
  incrementViewingLevel: () => undefined,
} as ReturnType<typeof useApplyHotkeys>

describe('Resize / Shift dock', () => {
  it('keeps the controls in the dock with a Done button', () => {
    const markup = renderToStaticMarkup(
      h(ResizeShiftDock, {
        actions,
        onClose: () => undefined,
        onMapLoad: () => undefined,
      }) as ReactElement,
    )

    expect(markup).toContain('data-testid="resize-shift-dock"')
    expect(markup).toContain('aria-label="Done"')
    expect(markup).toContain('aria-label="Trim map"')
    expect(markup).toContain('aria-label="Move all pieces 1 hex east"')
    expect(markup).toContain('map-size-length-value')
  })

  it('ignores the panel’s map loads but detects external loads', () => {
    expect(partitionResizeShiftMapLoads(1, 1)).toEqual({
      externalLoads: 0,
      ownLoads: 0,
    })
    expect(partitionResizeShiftMapLoads(2, 1)).toEqual({
      externalLoads: 1,
      ownLoads: 0,
    })
    expect(partitionResizeShiftMapLoads(1, 0)).toEqual({
      externalLoads: 1,
      ownLoads: 0,
    })
  })
})

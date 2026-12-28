import { type ReactElement, createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import useBoundStore from '../store/store'
import { ResizeShiftDock } from '../controls/ResizeShiftDock'
import type { useApplyHotkeys } from '../controls/useApplyHotkeys'
import { partitionResizeShiftMapLoads } from '../controls/resizeShiftMapLoads'

const media = vi.hoisted(() => ({ phoneLayout: false }))

vi.mock('../hooks/useMediaQuery', () => ({
  TOUCH_FIRST_MEDIA_QUERY: 'touch-first',
  useMediaQuery: () => media.phoneLayout,
}))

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

  it('leaves Undo and Redo on the map on phone layouts', () => {
    const originalIs2DOpen = useBoundStore.getState().is2DOpen
    media.phoneLayout = true
    try {
      for (const is2DOpen of [false, true]) {
        useBoundStore.setState({ is2DOpen })
        const markup = renderToStaticMarkup(
          h(ResizeShiftDock, {
            actions,
            onClose: () => undefined,
            onMapLoad: () => undefined,
          }) as ReactElement,
        )

        expect(markup).not.toContain('Undo (')
        expect(markup).not.toContain('Redo (')
      }
    } finally {
      useBoundStore.setState({ is2DOpen: originalIs2DOpen })
      media.phoneLayout = false
    }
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

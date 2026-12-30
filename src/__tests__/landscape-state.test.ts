import { describe, expect, it } from 'vitest'
import {
  getFitPadding,
  getStripState,
  toolsForSelection,
} from '../controls/landscape/landscapeState'

const idle = {
  dragging: false,
  boxing: false,
  resizing: false,
  selected: false,
  marker: false,
}

describe('landscape strip', () => {
  it('shows one thing, the most urgent first', () => {
    const all = {
      dragging: true,
      boxing: true,
      resizing: true,
      selected: true,
      marker: true,
    }
    expect(getStripState(idle)).toBe('pieces')
    expect(getStripState(all)).toBe('drag')
    expect(getStripState({ ...all, dragging: false })).toBe('box')
    expect(getStripState({ ...idle, resizing: true, selected: true })).toBe(
      'resize',
    )
    expect(getStripState({ ...idle, selected: true, marker: true })).toBe(
      'selected',
    )
    expect(getStripState({ ...idle, marker: true })).toBe('marker')
  })
})

describe('landscape tool column', () => {
  it('puts Multi-select where Paint and Pick were, before Box select', () => {
    const tools = ['Move pieces', 'Paint', 'Pick from map', 'Box select'].map(
      (name) => ({ name }),
    )
    expect(
      toolsForSelection(tools, { name: 'Multi-select' }).map((t) => t.name),
    ).toEqual(['Move pieces', 'Multi-select', 'Box select'])
  })
})

describe('landscape zoom to map', () => {
  const view = { viewWidth: 768, viewHeight: 312 }

  it('leaves the covered pixels free at the fitted scale', () => {
    // Height limits: 260 free pixels for 26 units, so 0.1 units a pixel.
    const padding = getFitPadding({ width: 26, depth: 26 }, view)
    expect(padding.paddingTop).toBeCloseTo(5.2)
    expect(padding.paddingLeft).toBeCloseTo(6.8)
    expect(padding.paddingRight).toBe(padding.paddingLeft)
  })

  it('reserves extra fit padding for the right-side tools', () => {
    const padding = getFitPadding({ width: 26, depth: 26 }, view, true)
    expect(padding.paddingLeft).toBeCloseTo(6.8)
    expect(padding.paddingRight).toBeCloseTo(13.6)
  })

  it('pads nothing where there is no room or no map', () => {
    expect(getFitPadding({ width: 0, depth: 10 }, view)).toEqual({})
    expect(
      getFitPadding(
        { width: 10, depth: 10 },
        { viewWidth: 100, viewHeight: 312 },
      ),
    ).toEqual({})
  })
})

import { describe, expect, it } from 'vitest'
import { pickTipText, placeTip } from '../utils/touchTip'

describe('touch tooltip', () => {
  it('prefers the title, then the tooltip, then the accessible name', () => {
    const all = { title: 'Paint', tooltip: 'Tooltip', label: 'Label' }
    expect(pickTipText(all)).toBe('Paint')
    expect(pickTipText({ ...all, title: ' ' })).toBe('Tooltip')
    expect(pickTipText({ label: 'Label', title: null })).toBe('Label')
    expect(pickTipText({})).toBe('')
  })

  const bubble = { width: 200, height: 30 }
  const screen = { width: 390, height: 844 }

  it('sits above the finger, centered', () => {
    expect(placeTip({ x: 195, y: 500 }, bubble, screen)).toEqual({
      left: 95,
      top: 430,
    })
  })

  it('goes below at the top edge and stays inside the sides', () => {
    expect(placeTip({ x: 5, y: 20 }, bubble, screen)).toEqual({
      left: 8,
      top: 48,
    })
    expect(placeTip({ x: 385, y: 500 }, bubble, screen).left).toBe(182)
  })
})

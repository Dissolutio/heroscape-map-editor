import { describe, expect, it } from 'vitest'
import { fitBox, hitBox, MIN_BOX_SIZE, moveBox, resizeBox } from './touchBox'

const bounds = { width: 360, height: 500 }
const box = { left: 100, top: 100, right: 300, bottom: 300 }

describe('the box drawn with a finger', () => {
  it('grows a tiny box to the smallest size, inside the canvas', () => {
    expect(
      fitBox({ left: 0, top: 498, right: 4, bottom: 500 }, bounds),
    ).toEqual({
      left: 0,
      top: 500 - MIN_BOX_SIZE,
      right: MIN_BOX_SIZE,
      bottom: 500,
    })
  })

  it('cuts a box down to a canvas that shrank', () => {
    expect(fitBox(box, { width: 150, height: 500 })).toEqual({
      left: 0,
      top: 100,
      right: 150,
      bottom: 300,
    })
  })

  it('moves without leaving the canvas or changing size', () => {
    expect(moveBox(box, 500, -500, bounds)).toEqual({
      left: 160,
      top: 0,
      right: 360,
      bottom: 200,
    })
  })

  it('resizes from one corner, keeping the opposite one', () => {
    expect(resizeBox(box, 'nw', -200, 20, bounds)).toEqual({
      left: 0,
      top: 120,
      right: 300,
      bottom: 300,
    })
  })

  it('stops at the smallest size instead of flipping over', () => {
    expect(resizeBox(box, 'se', -999, -999, bounds)).toEqual({
      left: 100,
      top: 100,
      right: 100 + MIN_BOX_SIZE,
      bottom: 100 + MIN_BOX_SIZE,
    })
  })

  it('tells corners, middle and outside apart', () => {
    expect(hitBox(box, { x: 82, y: 118 }, bounds)).toBe('nw')
    expect(hitBox(box, { x: 318, y: 318 }, bounds)).toBe('se')
    expect(hitBox(box, { x: 200, y: 200 }, bounds)).toBe('move')
    expect(hitBox(box, { x: 200, y: 105 }, bounds)).toBe('move')
    expect(hitBox(box, { x: 40, y: 200 }, bounds)).toBe('outside')
  })

  it('can still move and resize the smallest box', () => {
    const small = { left: 100, top: 100, right: 148, bottom: 148 }
    expect(hitBox(small, { x: 124, y: 124 }, bounds)).toBe('move')
    // 44px of touch area from each corner, reaching outwards
    expect(hitBox(small, { x: 70, y: 70 }, bounds)).toBe('nw')
    expect(hitBox(small, { x: 178, y: 178 }, bounds)).toBe('se')
  })

  it('keeps a corner at the edge of the canvas 44px wide', () => {
    const edge = { left: 0, top: 0, right: 48, bottom: 48 }
    expect(hitBox(edge, { x: 34, y: 2 }, bounds)).toBe('nw')
  })
})

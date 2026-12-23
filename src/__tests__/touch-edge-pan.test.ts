import { describe, expect, it } from 'vitest'
import {
  TOUCH_DRAG_EDGE_ZONE_PX,
  TOUCH_DRAG_MAX_FRAME_SECONDS,
  TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND,
  TOUCH_DRAG_LOCKED_SPEED_SCALE,
  advanceTouchEdgePanState,
  createTouchEdgePanState,
  getTouchEdgePanDistance,
  getTouchEdgePanElapsedSeconds,
  getTouchEdgePanSpeed,
  limitTouchEdgePanAtBounds,
  scaleTouchEdgePanSpeedForResistance,
} from '../world/drag/touchDragPan'

const viewport = { width: 400, height: 800 }

describe('touch drag edge panning', () => {
  it('slows camera movement under camera-lock resistance', () => {
    const speed = { x: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND, y: 180 }
    expect(scaleTouchEdgePanSpeedForResistance(speed, false)).toBe(speed)
    expect(scaleTouchEdgePanSpeedForResistance(speed, true)).toEqual({
      x: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND * TOUCH_DRAG_LOCKED_SPEED_SCALE,
      y: 180 * TOUCH_DRAG_LOCKED_SPEED_SCALE,
    })
  })

  it('starts in each edge zone and eases from zero to maximum speed', () => {
    const cases = [
      {
        start: { x: 120, y: 400 },
        point: { x: 0, y: 400 },
        direction: { x: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND, y: 0 },
      },
      {
        start: { x: 280, y: 400 },
        point: { x: 400, y: 400 },
        direction: { x: TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND, y: 0 },
      },
      {
        start: { x: 200, y: 300 },
        point: { x: 200, y: 64 },
        direction: { x: 0, y: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND },
      },
      {
        start: { x: 200, y: 650 },
        point: { x: 200, y: 800 },
        direction: { x: 0, y: TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND },
      },
    ]

    for (const { start, point, direction } of cases) {
      const state = advanceTouchEdgePanState(
        createTouchEdgePanState(start),
        point,
        viewport,
      )
      expect(getTouchEdgePanSpeed(state, viewport)).toEqual(direction)
    }

    const halfZonePoint = { x: TOUCH_DRAG_EDGE_ZONE_PX / 2, y: 400 }
    const middle = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 100, y: 400 }),
      halfZonePoint,
      viewport,
    )
    expect(getTouchEdgePanSpeed(middle, viewport).x).toBeCloseTo(
      -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND / 2,
    )

    const innerEdge = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 100, y: 400 }),
      { x: TOUCH_DRAG_EDGE_ZONE_PX, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(innerEdge, viewport).x).toBe(0)
  })

  it('uses the piece offset at the top and pans diagonally in corners', () => {
    const corner = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 100, y: 300 }),
      { x: 0, y: 64 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(corner, viewport)).toEqual({
      x: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND,
      y: -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND,
    })

    const top = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 200, y: 300 }),
      { x: 200, y: 64 + TOUCH_DRAG_EDGE_ZONE_PX / 2 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(top, viewport).y).toBeCloseTo(
      -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND / 2,
    )

    const marker = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 200, y: 100 }, 0),
      { x: 200, y: 0 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(marker, viewport).y).toBe(
      -TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND,
    )
  })

  it('does not pan on press within a zone, and stops on a turn away', () => {
    const start = createTouchEdgePanState({ x: 20, y: 400 })
    expect(getTouchEdgePanSpeed(start, viewport).x).toBe(0)

    const movingAway = advanceTouchEdgePanState(
      start,
      { x: 24, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(movingAway, viewport).x).toBe(0)

    const movingToward = advanceTouchEdgePanState(
      movingAway,
      { x: 18, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(movingToward, viewport).x).toBeLessThan(0)

    const jitter = advanceTouchEdgePanState(
      advanceTouchEdgePanState(
        createTouchEdgePanState({ x: 20, y: 400 }),
        { x: 0, y: 400 },
        viewport,
      ),
      { x: 4, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(jitter, viewport).x).toBeLessThan(0)

    const turnedBack = advanceTouchEdgePanState(
      jitter,
      { x: 5, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(turnedBack, viewport).x).toBe(0)

    const movingTowardAgain = advanceTouchEdgePanState(
      turnedBack,
      { x: 4, y: 400 },
      viewport,
    )
    expect(getTouchEdgePanSpeed(movingTowardAgain, viewport).x).toBeLessThan(0)
  })

  it('moves the same screen distance per second at 20 and 60 frames per second', () => {
    const state = advanceTouchEdgePanState(
      createTouchEdgePanState({ x: 100, y: 400 }),
      { x: 0, y: 400 },
      viewport,
    )
    const speed = getTouchEdgePanSpeed(state, viewport).x
    const traveled = (frames: number) =>
      Array.from({ length: frames }, () =>
        getTouchEdgePanDistance({ x: speed, y: 0 }, 1 / frames),
      ).reduce((total, distance) => total + distance.x, 0)

    expect(traveled(20)).toBeCloseTo(-TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND)
    expect(traveled(60)).toBeCloseTo(-TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND)
  })

  it('clamps fixed-map panning when its edge reaches the view center', () => {
    expect(
      limitTouchEdgePanAtBounds(
        { x: -360, y: 0 },
        { left: 100, right: 500, top: 100, bottom: 700 },
        { x: 300, y: 400 },
        1,
      ),
    ).toEqual({ x: -200, y: 0 })

    expect(
      limitTouchEdgePanAtBounds(
        { x: 360, y: -360 },
        { left: 100, right: 500, top: 100, bottom: 700 },
        { x: 300, y: 400 },
        1,
      ),
    ).toEqual({ x: 200, y: -300 })

    expect(
      limitTouchEdgePanAtBounds(
        { x: -360, y: 0 },
        { left: 300, right: 500, top: 100, bottom: 700 },
        { x: 300, y: 400 },
        1,
      ).x,
    ).toBe(0)
  })

  it('never counts a pause or a stalled frame as time to pan', () => {
    expect(getTouchEdgePanElapsedSeconds(null, 5000)).toBe(0)
    expect(getTouchEdgePanElapsedSeconds(1000, 1050)).toBeCloseTo(0.05)
    expect(getTouchEdgePanElapsedSeconds(1000, 9000)).toBe(
      TOUCH_DRAG_MAX_FRAME_SECONDS,
    )
  })
})

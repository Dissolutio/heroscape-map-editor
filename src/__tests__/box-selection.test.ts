import { describe, expect, it } from 'vitest'
import {
  addBoxSelectionGroups,
  excludeBoxSelectionMarkers,
  doesTriangleIntersectRectangle,
  getBoxSelectionMode,
  hasAdditionalNonTouchButtons,
  getPieceUIDsInRectangle,
  type BoxSelectionCandidate,
} from '../world/boxSelection'
import { Pieces } from '../types'

const candidate = (
  uid: string,
  hexCenters: BoxSelectionCandidate['hexCenters'],
  visible = true,
): BoxSelectionCandidate => ({
  uid,
  hexCenters,
  fallbackCenter: { x: 50, y: 50 },
  visible,
})

describe('box selection hit testing', () => {
  it('detects non-primary mouse buttons during an active gesture', () => {
    expect(hasAdditionalNonTouchButtons('mouse', 1)).toBe(false)
    expect(hasAdditionalNonTouchButtons('mouse', 3)).toBe(true)
    expect(hasAdditionalNonTouchButtons('mouse', 2)).toBe(true)
    expect(hasAdditionalNonTouchButtons('pen', 3)).toBe(true)
    expect(hasAdditionalNonTouchButtons('touch', 3)).toBe(false)
  })

  it('chooses X-ray at gesture start when Ctrl/Cmd and Shift are both held', () => {
    expect(getBoxSelectionMode(true, false, false)).toBe('shift')
    expect(getBoxSelectionMode(false, true, false)).toBe('xray')
    expect(getBoxSelectionMode(false, false, true)).toBe('xray')
    expect(getBoxSelectionMode(true, true, false)).toBe('xray')
    expect(getBoxSelectionMode(false, false, false)).toBeUndefined()
  })

  it('detects drawn-shape intersections even when the hex center is outside', () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 0, y: 30 },
    ] as const
    expect(
      doesTriangleIntersectRectangle(triangle, {
        left: 4,
        top: 20,
        right: 7,
        bottom: 24,
      }),
    ).toBe(true)
    expect(
      doesTriangleIntersectRectangle(triangle, {
        left: 25,
        top: 25,
        right: 28,
        bottom: 28,
      }),
    ).toBe(false)
  })

  it('skips a fully hidden piece with Shift but includes it in X-ray', () => {
    const buried = {
      ...candidate('buried', [], false),
      screenTriangles: [
        [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
          { x: 10, y: 30 },
        ] as const,
      ],
    }
    expect(
      getPieceUIDsInRectangle(
        [buried],
        { x: 15, y: 15 },
        { x: 20, y: 20 },
        'shift',
      ),
    ).toEqual([])
    expect(
      getPieceUIDsInRectangle(
        [buried],
        { x: 15, y: 15 },
        { x: 20, y: 20 },
        'xray',
      ),
    ).toEqual(['buried'])
  })

  it('selects a piece whose visible side alone touches the box in both modes', () => {
    const visibleSide = {
      ...candidate('visible-side', [], true),
      screenTriangles: [
        [
          { x: 10, y: 10 },
          { x: 20, y: 10 },
          { x: 10, y: 30 },
        ] as const,
      ],
    }
    const boxStart = { x: 13, y: 20 }
    const boxEnd = { x: 16, y: 24 }
    expect(
      getPieceUIDsInRectangle([visibleSide], boxStart, boxEnd, 'shift'),
    ).toEqual(['visible-side'])
    expect(
      getPieceUIDsInRectangle([visibleSide], boxStart, boxEnd, 'xray'),
    ).toEqual(['visible-side'])
  })

  it('selects a multi-hex piece when any hex center is inside', () => {
    expect(
      getPieceUIDsInRectangle(
        [
          candidate('multi', [
            { x: 10, y: 10 },
            { x: 30, y: 30 },
          ]),
        ],
        { x: 25, y: 25 },
        { x: 35, y: 35 },
      ),
    ).toEqual(['multi'])
  })

  it('includes centers on the rectangle edge', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('edge', [{ x: 20, y: 10 }])],
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ),
    ).toEqual(['edge'])
  })

  it('uses the drawn-piece fallback center when the piece has no hexes', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('edge-piece', [])],
        { x: 49, y: 49 },
        { x: 51, y: 51 },
      ),
    ).toEqual(['edge-piece'])
  })

  it('does not select pieces on hidden levels', () => {
    expect(
      getPieceUIDsInRectangle(
        [
          candidate('visible', [{ x: 15, y: 15 }]),
          candidate('hidden', [{ x: 15, y: 15 }], false),
        ],
        { x: 10, y: 10 },
        { x: 20, y: 20 },
      ),
    ).toEqual(['visible'])
  })

  it('excludes terrain marker pieces from box hits', () => {
    const selectablePieces = excludeBoxSelectionMarkers([
      { uid: 'void-marker', inventoryID: Pieces.voidMarker },
      { uid: 'land', inventoryID: 'g1' },
    ])
    const candidates = selectablePieces.map(({ uid }) =>
      candidate(uid, [{ x: 15, y: 15 }]),
    )

    expect(
      getPieceUIDsInRectangle(candidates, { x: 10, y: 10 }, { x: 20, y: 20 }),
    ).toEqual(['land'])
  })

  it('returns no pieces for an empty box', () => {
    expect(
      getPieceUIDsInRectangle(
        [candidate('outside', [{ x: 25, y: 25 }])],
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ),
    ).toEqual([])
  })

  it('supports all four drag directions', () => {
    const piece = candidate('center', [{ x: 50, y: 50 }])
    const directions = [
      [
        { x: 20, y: 20 },
        { x: 80, y: 80 },
      ],
      [
        { x: 80, y: 20 },
        { x: 20, y: 80 },
      ],
      [
        { x: 20, y: 80 },
        { x: 80, y: 20 },
      ],
      [
        { x: 80, y: 80 },
        { x: 20, y: 20 },
      ],
    ] as const

    for (const [start, end] of directions) {
      expect(getPieceUIDsInRectangle([piece], start, end)).toEqual(['center'])
    }
  })

  it('adds every seated group member without toggling existing selection', () => {
    expect(
      addBoxSelectionGroups(
        ['already-selected'],
        ['seated-obstacle', 'already-selected'],
        (uid) =>
          uid === 'seated-obstacle'
            ? ['seated-obstacle', 'seated-base']
            : [uid],
      ),
    ).toEqual(['already-selected', 'seated-obstacle', 'seated-base'])
  })
})

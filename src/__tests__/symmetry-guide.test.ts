import { describe, expect, it } from 'vitest'
import {
  getDefaultSymmetryCenter,
  getAllowedSymmetryCentersNear,
  getLandHexesAtSurface,
  getLandHexesBySurface,
  getMissingSymmetryHexCount,
  getSymmetryGuideLineLength,
  getSymmetryGuideTransition,
  getMissingSymmetryGroups,
  getMissingSymmetryHexes,
  getSymmetryImages,
  isAllowedSymmetryCenter,
  nearestAllowedSymmetryCenter,
  rememberSymmetryGuideTransition,
  transformSymmetryGuideCenter,
  getDefaultSymmetryGuideSettings,
  getSymmetryGuideSettingsForMap,
  sanitizeSymmetryGuideSettings,
  type SymmetryCenter,
  type SymmetryLayout,
} from '../data/symmetryGuide'
import {
  HexTerrain,
  type BoardHex,
  type BoardPiece,
  type CubeCoordinate,
  type HexMap,
} from '../types'
import tileTemplates from '../data/tileTemplates'

const key = ({ q, r }: SymmetryCenter) => `${q}~${r}`

const turn = (hex: SymmetryCenter, steps: number): SymmetryCenter => {
  let { q, r } = hex
  for (let step = 0; step < steps; step++) {
    const nextQ = -r
    r = q + r
    q = nextQ
  }
  return { q, r }
}

const tile24 = tileTemplates['24'].map(({ q, r }) => ({ q, r }))

describe('symmetry guide geometry', () => {
  it.each([
    ['halfTurn', { q: 0.5, r: 0 }],
    ['leftRight', { q: -0.5, r: 4 }],
    ['topBottom', { q: 0, r: 3 }],
    ['bothMirrors', { q: 1, r: 2 }],
    ['thirdTurns', { q: 1 / 3, r: 1 / 3 }],
    ['sixthTurns', { q: 2, r: -1 }],
  ] as const)(
    '%s maps whole hexes to whole hexes at allowed centers',
    (layout, center) => {
      expect(isAllowedSymmetryCenter(center, layout)).toBe(true)
      for (const hex of [
        { q: 0, r: 0 },
        { q: 3, r: -2 },
        { q: -6, r: 7 },
      ]) {
        for (const image of getSymmetryImages(hex, center, layout)) {
          expect(Number.isInteger(image.q)).toBe(true)
          expect(Number.isInteger(image.r)).toBe(true)
          expect(image.q + image.r + image.s).toBe(0)
        }
      }
    },
  )

  it('snaps to the nearest allowed center for each layout', () => {
    for (const layout of [
      'halfTurn',
      'leftRight',
      'topBottom',
      'bothMirrors',
      'thirdTurns',
      'sixthTurns',
    ] satisfies SymmetryLayout[]) {
      const center = nearestAllowedSymmetryCenter({ q: 0.47, r: 0.82 }, layout)
      expect(isAllowedSymmetryCenter(center, layout)).toBe(true)
    }
  })

  it('rejects centers that do not lie on a hex center, side or corner', () => {
    expect(isAllowedSymmetryCenter({ q: 0.5, r: 0.25 }, 'halfTurn')).toBe(false)
    expect(isAllowedSymmetryCenter({ q: 0.5, r: 0 }, 'thirdTurns')).toBe(false)
    expect(isAllowedSymmetryCenter({ q: 0.5, r: 0 }, 'sixthTurns')).toBe(false)
  })

  it('uses the origin for infinite maps and the board midpoint otherwise', () => {
    expect(
      getDefaultSymmetryCenter('halfTurn', [{ q: 0, r: 0 }], true),
    ).toEqual({ q: 0, r: 0 })
    expect(
      getDefaultSymmetryCenter(
        'halfTurn',
        [
          { q: -2, r: 1 },
          { q: 3, r: 8 },
        ],
        false,
      ),
    ).toEqual({ q: 0.5, r: 4.5 })
  })

  it('sanitizes saved settings and scopes them to one map', () => {
    const saved = sanitizeSymmetryGuideSettings({
      mapId: 'first-map',
      isOn: true,
      layout: 'halfTurn',
      center: { q: 0.51, r: 4.49 },
    })
    expect(saved).toEqual({
      mapId: 'first-map',
      isOn: true,
      layout: 'halfTurn',
      center: { q: 0.5, r: 4.5 },
    })
    expect(
      sanitizeSymmetryGuideSettings({
        mapId: 'first-map',
        isOn: true,
        layout: 'unknown',
        center: { q: 0, r: 0 },
      }),
    ).toBeUndefined()
    const secondMap = {
      id: 'second-map',
      name: '',
      author: '',
      shape: 'infinite',
      length: 0,
      width: 0,
    } satisfies HexMap
    if (!saved) throw new Error('Expected valid symmetry guide settings')
    expect(getSymmetryGuideSettingsForMap(saved, secondMap)).toEqual(
      getDefaultSymmetryGuideSettings(secondMap),
    )
  })

  it('finds the requested missing cells for a 24-hex footprint', () => {
    expect(
      getMissingSymmetryHexes(tile24, 'leftRight', { q: -0.5, r: 4 }),
    ).toHaveLength(7)
    expect(
      getMissingSymmetryHexes(tile24, 'topBottom', { q: 0, r: 3 }),
    ).toHaveLength(7)
    expect(
      getMissingSymmetryHexes(tile24, 'halfTurn', { q: 5.5, r: 3 }),
    ).toHaveLength(24)
    const rotated = tile24.map((hex) => {
      const turned = turn(hex, 3)
      return { q: turned.q + 11, r: turned.r + 6 }
    })
    expect(
      getMissingSymmetryHexes([...tile24, ...rotated], 'halfTurn', {
        q: 5.5,
        r: 3,
      }),
    ).toHaveLength(0)
  })

  it.each([
    'halfTurn',
    'leftRight',
    'topBottom',
    'bothMirrors',
    'thirdTurns',
    'sixthTurns',
  ] satisfies SymmetryLayout[])(
    'has a closed operation set for a completed %s layout',
    (layout) => {
      const center = nearestAllowedSymmetryCenter({ q: 1.1, r: 2.2 }, layout)
      const land = [{ q: 0, r: 0 }]
      const firstPass = getMissingSymmetryHexes(land, layout, center)
      const completed = [...land, ...firstPass]
      expect(getMissingSymmetryHexes(completed, layout, center)).toEqual([])
    },
  )

  it('joins connected missing hexes into one outline group', () => {
    expect(
      getMissingSymmetryGroups(tile24, 'leftRight', { q: -0.5, r: 4 }).length,
    ).toBeLessThan(7)
  })

  it('matches split and differently-terrain land on the viewed surface only', () => {
    const makeHex = (uid: string, q: number, terrain: string, altitude = 1) =>
      ({
        q,
        r: 0,
        s: -q,
        altitude,
        terrain,
        boardPieceUID: uid,
      }) as BoardHex
    const boardHexes = [
      makeHex('first-single', 0, HexTerrain.grass),
      makeHex('second-single', 1, HexTerrain.water),
      makeHex('other-level', 3, HexTerrain.rock, 2),
      makeHex('ignored-obstacle', 5, HexTerrain.tree),
    ].reduce<Record<string, BoardHex>>((hexes, hex) => {
      hexes[`${hex.altitude}~${hex.q}~${hex.r}`] = hex
      return hexes
    }, {})
    expect(getLandHexesAtSurface(boardHexes, 1).map(key).sort()).toEqual([
      '0~0',
      '1~0',
    ])
    expect(
      getMissingSymmetryHexes(
        getLandHexesAtSurface(boardHexes, 1),
        'halfTurn',
        { q: 0.5, r: 0 },
      ),
    ).toEqual([])
  })

  it('groups matching land by every visible surface, including half levels', () => {
    const makeHex = (
      uid: string,
      q: number,
      altitude: number,
      terrain = HexTerrain.grass,
    ) =>
      ({
        q,
        r: 0,
        s: -q,
        altitude,
        terrain,
        boardPieceUID: uid,
      }) as BoardHex
    const boardHexes = [
      makeHex('lower', 0, 1),
      makeHex('half', 1, 1.5, HexTerrain.water),
      makeHex('viewed', 2, 2),
      makeHex('higher', 3, 2.5),
    ].reduce<Record<string, BoardHex>>((hexes, hex) => {
      hexes[`${hex.altitude}~${hex.q}~${hex.r}`] = hex
      return hexes
    }, {})

    expect(
      getLandHexesBySurface(boardHexes, 2).map(({ level }) => level),
    ).toEqual([2])
    expect(
      getLandHexesBySurface(boardHexes, 2, true).map(({ level, hexes }) => [
        level,
        hexes.map(key),
      ]),
    ).toEqual([
      [1, ['0~0']],
      [1.5, ['1~0']],
      [2, ['2~0']],
    ])
    expect(
      getMissingSymmetryHexCount(
        getLandHexesBySurface(boardHexes, 2, true),
        'halfTurn',
        { q: 0.5, r: 0 },
      ),
    ).toBe(3)
  })

  it('extends infinite-map lines beyond land and outlined hexes', () => {
    expect(
      getSymmetryGuideLineLength({ q: 0, r: 0 }, [
        { q: 0, r: 0 },
        { q: 0, r: 12 },
        { q: -8, r: 5 },
      ]),
    ).toBe(15)
  })

  it('moves and turns the center with whole-map transforms', () => {
    expect(
      transformSymmetryGuideCenter({ q: 0.5, r: 0 }, 'halfTurn', {
        kind: 'translate',
        offset: { q: 3, r: -2 },
      }),
    ).toEqual({ q: 3.5, r: -2 })
    expect(
      transformSymmetryGuideCenter({ q: 0.5, r: 0 }, 'halfTurn', {
        kind: 'rotate',
        pivot: { q: 0, r: 0 },
        direction: 1,
      }),
    ).toEqual({ q: 0, r: 0.5 })
  })

  it('keeps forward and reverse transform metadata for undo and redo', () => {
    const before: BoardPiece[] = []
    const after: BoardPiece[] = []
    const beforeMap: HexMap = {
      id: 'transition-before',
      name: '',
      author: '',
      shape: 'infinite',
      length: 0,
      width: 0,
    }
    const afterMap = { ...beforeMap }
    const transform = {
      kind: 'rotate',
      pivot: { q: 0, r: 0 },
      direction: 1,
    } as const
    rememberSymmetryGuideTransition(
      before,
      beforeMap,
      after,
      afterMap,
      transform,
    )

    expect(
      getSymmetryGuideTransition(before, beforeMap, after, afterMap),
    ).toEqual(transform)
    const reverse = getSymmetryGuideTransition(
      after,
      afterMap,
      before,
      beforeMap,
    )
    expect(reverse).toEqual({ ...transform, direction: -1 })
    const turned = transformSymmetryGuideCenter(
      { q: 0.5, r: 0 },
      'halfTurn',
      transform,
    )
    if (!reverse) throw new Error('Expected a reverse symmetry transform')
    expect(transformSymmetryGuideCenter(turned, 'halfTurn', reverse)).toEqual({
      q: 0.5,
      r: 0,
    })
  })

  it.each([
    'halfTurn',
    'leftRight',
    'topBottom',
    'bothMirrors',
    'thirdTurns',
    'sixthTurns',
  ] satisfies SymmetryLayout[])(
    'finds nearby allowed center spots for %s',
    (layout) => {
      const spots = getAllowedSymmetryCentersNear(
        { q: 1 / 3, r: 1 / 3 },
        layout,
      )
      expect(spots.length).toBeGreaterThan(0)
      expect(spots.every((spot) => isAllowedSymmetryCenter(spot, layout))).toBe(
        true,
      )
      expect(
        spots.every((spot) => {
          const dq = spot.q - 1 / 3
          const dr = spot.r - 1 / 3
          return Math.sqrt(dq * dq + dq * dr + dr * dr) <= 3
        }),
      ).toBe(true)
    },
  )

  it('filters generated cells outside the bounded board', () => {
    const land = [{ q: 0, r: 0 }]
    expect(
      getMissingSymmetryHexes(land, 'halfTurn', { q: 5, r: 0 }, new Set()),
    ).toEqual([])
    expect(
      getMissingSymmetryHexes(
        land,
        'halfTurn',
        { q: 5, r: 0 },
        new Set(['10~0']),
      ),
    ).toHaveLength(1)
  })

  it('returns whole cube coordinates for missing cells', () => {
    const missing: CubeCoordinate[] = getMissingSymmetryHexes(
      tile24,
      'leftRight',
      { q: -0.5, r: 4 },
    )
    expect(missing.every((hex) => hex.q + hex.r + hex.s === 0)).toBe(true)
  })
})

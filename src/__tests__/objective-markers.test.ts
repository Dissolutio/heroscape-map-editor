import { readFileSync } from 'node:fs'
import JSONCrush from 'jsoncrush'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPossibleRotationsForPenMode } from '../controls/getPossibleRotationsForPenMode'
import snapshotUnits from '../data/units/heroscapeOrgUnits.json'
import {
  OFFICIAL_UNIT_GROUPS,
  UNIT_NAME_RULES,
  VC_UNIT_GROUPS,
} from '../data/units/unitNameRules'
import { buildupJsonFileMap } from '../data/buildupMap'
import { fitMapToPieces, mapTableHexes } from '../data/fitMapToPieces'
import {
  getUrlMapString,
  parseMapDataArrayFromCrushed,
} from '../data/jsonCrush'
import {
  getObjectiveMarkerNameSuggestions,
  normalizeObjectiveMarkerUnitNames,
} from '../data/objectiveMarkerNameSuggestions'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import { INFINITE_MAP_COORDINATE_LIMIT } from '../data/tableHex'
import {
  type ObjectiveMarker,
  getEffectiveObjectiveMarkerNumber,
  getObjectiveMarkerDraftContent,
  getNextObjectiveMarkerNumber,
  getObjectiveMarkerContentError,
  getObjectiveMarkerFootprint,
  getObjectiveMarkerHotkeyAction,
  getNextObjectiveMarkerRotation,
  normalizeObjectiveMarkerName,
  normalizeObjectiveMarkers,
  objectiveMarkersOverlap,
} from '../data/objectiveMarkers'
import { canShrinkMapWithoutDroppingPieces, resizeMap } from '../data/resizeMap'
import { loadMapFromLocalStorage } from '../local-storage/get-local-item'
import { LS_KEYS } from '../local-storage/keys'
import { createLocalMapAutosaveStorage } from '../local-storage/mapAutosave'
import { HexTerrain, Pieces, type BoardPiece, type HexMap } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { makeTable } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const hexMap: HexMap = {
  id: 'objective-markers',
  name: 'Objective marker tests',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 3,
  length: 3,
}

const marker = (
  uid: string,
  q: number,
  r = 0,
  options: Partial<ObjectiveMarker> = {},
): ObjectiveMarker => ({
  uid,
  anchor: { q, r, s: -q - r, altitude: 1 },
  size: 1,
  rotation: 0,
  style: 'black',
  content: { kind: 'number', value: 1 },
  ...options,
})

const storageValues = new Map<string, string>()
const localStorageMock = {
  getItem: vi.fn((key: string) => storageValues.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => storageValues.set(key, value)),
  removeItem: vi.fn((key: string) => storageValues.delete(key)),
}

describe('objective marker data', () => {
  it('maps marker hotkeys without taking over piece-size keys outside marker mode', () => {
    expect(getObjectiveMarkerHotkeyAction('1', false)).toBeNull()
    expect(getObjectiveMarkerHotkeyAction('2', false)).toBeNull()
    expect(getObjectiveMarkerHotkeyAction('1', true)).toEqual({
      draftUpdates: { size: 1 },
      selectPen: false,
    })

    expect(getObjectiveMarkerHotkeyAction('2', true)).toEqual({
      draftUpdates: { size: 2 },
      selectPen: false,
    })
    expect(getObjectiveMarkerHotkeyAction('m', false)).toEqual({
      draftUpdates: { style: 'black' },
      selectPen: true,
    })
    expect(getObjectiveMarkerHotkeyAction('shift+m', false)).toEqual({
      draftUpdates: { style: 'white' },
      selectPen: true,
    })
  })

  it('turns a marker one rotation step and wraps after the sixth', () => {
    expect(getNextObjectiveMarkerRotation(2)).toBe(3)
    expect(getNextObjectiveMarkerRotation(5)).toBe(0)
  })

  it('finds the next free number for the placed marker style', () => {
    expect(
      getNextObjectiveMarkerNumber([marker('one', 0, 0)], 'black', 1),
    ).toBe(2)
    expect(
      getNextObjectiveMarkerNumber(
        [
          marker('one', 0, 0),
          marker('two', 1, 0, { content: { kind: 'number', value: 2 } }),
          marker('four', 2, 0, { content: { kind: 'number', value: 4 } }),
        ],
        'black',
        1,
      ),
    ).toBe(3)
    expect(
      getNextObjectiveMarkerNumber(
        [
          marker('black-one', 0, 0),
          marker('white-two', 1, 0, {
            style: 'white',
            content: { kind: 'number', value: 2 },
          }),
        ],
        'black',
        1,
      ),
    ).toBe(2)
    expect(
      getNextObjectiveMarkerNumber(
        [
          marker('text-one', 0, 0, {
            content: { kind: 'text', value: 'A2' },
          }),
        ],
        'black',
        1,
      ),
    ).toBe(2)
    expect(
      getNextObjectiveMarkerNumber(
        [
          marker('ninety-nine', 0, 0, {
            content: { kind: 'number', value: 99 },
          }),
        ],
        'black',
        99,
      ),
    ).toBe(1)
  })

  it('returns no next number when the content is inapplicable or the range is full', () => {
    expect(getNextObjectiveMarkerNumber([], 'black', 0)).toBeUndefined()
    expect(getNextObjectiveMarkerNumber([], 'black', 100)).toBeUndefined()
    expect(
      getNextObjectiveMarkerNumber(
        Array.from({ length: 99 }, (_, index) =>
          marker(`used-${index + 1}`, index, 0, {
            content: { kind: 'number', value: index + 1 },
          }),
        ),
        'black',
        1,
      ),
    ).toBeUndefined()
  })

  it('derives the first available number from the base and marker style', () => {
    expect(getEffectiveObjectiveMarkerNumber([], 'black', 1)).toBe(1)
    expect(getEffectiveObjectiveMarkerNumber([], 'black', 99)).toBe(99)
    expect(
      getEffectiveObjectiveMarkerNumber([marker('one', 0)], 'black', 1),
    ).toBe(2)
    expect(
      getEffectiveObjectiveMarkerNumber(
        [
          marker('one', 0),
          marker('two', 1, 0, { content: { kind: 'number', value: 2 } }),
          marker('three', 2, 0, { content: { kind: 'number', value: 3 } }),
        ],
        'black',
        1,
      ),
    ).toBe(4)
    expect(
      getEffectiveObjectiveMarkerNumber(
        [
          marker('ninety-nine', 0, 0, {
            content: { kind: 'number', value: 99 },
          }),
        ],
        'black',
        99,
      ),
    ).toBe(1)
    expect(
      getEffectiveObjectiveMarkerNumber(
        [
          marker('black-one', 0),
          marker('white-two', 1, 0, {
            style: 'white',
            content: { kind: 'number', value: 1 },
          }),
        ],
        'black',
        1,
      ),
    ).toBe(2)
    expect(
      getEffectiveObjectiveMarkerNumber(
        Array.from({ length: 99 }, (_, index) =>
          marker(`used-${index + 1}`, index, 0, {
            content: { kind: 'number', value: index + 1 },
          }),
        ),
        'black',
        42,
      ),
    ).toBe(42)
  })

  it('previews the picked number even when that number is already on the map', () => {
    const draft = {
      size: 1 as const,
      style: 'black' as const,
      content: { kind: 'number' as const, value: 1 },
      name: undefined,
      pinNumber: false,
      pickedNumberOnce: true,
    }
    const markers = [
      marker('picked-one', 0),
      marker('existing-two', 1, 0, {
        content: { kind: 'number', value: 2 },
      }),
    ]

    expect(getObjectiveMarkerDraftContent(markers, draft)).toEqual({
      kind: 'number',
      value: 1,
    })
  })

  it('trims and caps optional marker names', () => {
    expect(normalizeObjectiveMarkerName('  10th Regiment of Foot  ')).toBe(
      '10th Regiment of Foot',
    )
    expect(normalizeObjectiveMarkerName('   ')).toBeUndefined()
    expect(normalizeObjectiveMarkerName('x'.repeat(61))).toBe('x'.repeat(60))
  })

  it('normalizes current and legacy unit-name JSON shapes', () => {
    expect(
      normalizeObjectiveMarkerUnitNames({
        official: ['Agent Carr (RotV)'],
        vc: ['Hrognak (1.0)'],
      }),
    ).toEqual({
      official: ['Agent Carr (RotV)'],
      vc: ['Hrognak (1.0)'],
    })
    expect(
      normalizeObjectiveMarkerUnitNames(['10th Regiment of Foot', '', 42]),
    ).toEqual({
      official: ['10th Regiment of Foot'],
      vc: [],
    })
    expect(() => normalizeObjectiveMarkerUnitNames(null)).toThrow(
      'Invalid unit-name data',
    )
    expect(() =>
      normalizeObjectiveMarkerUnitNames({ official: [], vc: 'all' }),
    ).toThrow('Invalid unit-name data')
  })

  it('keeps the snapshot and generated names in sync with the heroscape.org source model', () => {
    const generatedFile = readFileSync(
      new URL('../data/units/objectiveMarkerUnitNames.json', import.meta.url),
      'utf8',
    )
    const generatedNames = JSON.parse(generatedFile) as {
      official: string[]
      vc: string[]
    }
    const units = snapshotUnits as Array<{
      slug: string
      apiName: string
      name: string
      group: string
      official: boolean
      sets: Array<{ name: string; date: string }>
      figures: number | null
      hexes: number | null
      rarity: string | null
      type: string | null
      size: string | null
      height: number | null
    }>
    const officialNames = [
      ...new Set(
        units.filter((unit) => unit.official).map((unit) => unit.name),
      ),
    ].sort((first, second) =>
      first.localeCompare(second, 'en', { sensitivity: 'base' }),
    )
    const vcNames = [
      ...new Set(
        units.filter((unit) => !unit.official).map((unit) => unit.name),
      ),
    ].sort((first, second) =>
      first.localeCompare(second, 'en', { sensitivity: 'base' }),
    )

    expect(generatedNames).toEqual({
      official: officialNames,
      vc: vcNames,
    })
    expect(generatedFile.length).toBeLessThan(25_000)
  })

  it('applies exact Renegade repeat-unit names and group classifications', () => {
    expect(UNIT_NAME_RULES['syvarris-10']).toBe('Syvarris (RotV)')
    expect(UNIT_NAME_RULES['syvarris-20']).toBe('Syvarris (GS)')
    expect(UNIT_NAME_RULES['agent-carr-20']).toBe('Agent Carr (TT)')
    expect(OFFICIAL_UNIT_GROUPS.has('Hasbro')).toBe(true)
    expect(OFFICIAL_UNIT_GROUPS.has('GI Joe')).toBe(true)
    expect(OFFICIAL_UNIT_GROUPS.has('Prerelease')).toBe(true)
    expect(VC_UNIT_GROUPS.has('C3V')).toBe(true)
    expect(VC_UNIT_GROUPS.has('SoV')).toBe(true)
  })

  it('guards official repeat names and versioned API names', () => {
    const official = snapshotUnits.filter((unit) => unit.official)
    expect(
      official
        .filter((unit) => /\(\d+\.\d+\)\s*$/.test(unit.name))
        .map((unit) => unit.slug),
    ).toEqual([])

    const names = new Map<string, string[]>()
    for (const unit of official) {
      const slugs = names.get(unit.name) ?? []
      slugs.push(unit.slug)
      names.set(unit.name, slugs)
    }
    for (const [displayName, slugs] of names) {
      if (slugs.length > 1) {
        expect(
          slugs.every((slug) => Boolean(UNIT_NAME_RULES[slug])),
          `missing name rules for duplicate ${displayName}: ${slugs.join(', ')}`,
        ).toBe(true)
      }
    }
  })

  it('offers Renegade and VC repeat names according to the toggle', () => {
    const generatedFile = readFileSync(
      new URL('../data/units/objectiveMarkerUnitNames.json', import.meta.url),
      'utf8',
    )
    const names = JSON.parse(generatedFile) as {
      official: string[]
      vc: string[]
    }
    expect(
      getObjectiveMarkerNameSuggestions(names.official, 'Syvarris'),
    ).toEqual(['Syvarris (GS)', 'Syvarris (RotV)'])
    expect(
      getObjectiveMarkerNameSuggestions(names.official, 'Syvarris').some(
        (name) => /\(\d+\.\d+\)/.test(name),
      ),
    ).toBe(false)
    expect(
      getObjectiveMarkerNameSuggestions(names.official, 'Hrognak'),
    ).toEqual([])
    expect(
      getObjectiveMarkerNameSuggestions(
        [...names.official, ...names.vc],
        'Hrognak',
      ),
    ).toEqual(['Hrognak (1.0)', 'Hrognak (2.0)'])
  })

  it('orders unit-name suggestions by prefix, then substring, and limits results', () => {
    expect(
      getObjectiveMarkerNameSuggestions(
        [
          'Axegrinders of Burning Forge',
          'Einar Imperium',
          '10th Regiment of Foot',
          'The Axegrinders',
          'Axe of Stun',
        ],
        'axe',
      ),
    ).toEqual([
      'Axe of Stun',
      'Axegrinders of Burning Forge',
      'The Axegrinders',
    ])
    expect(
      getObjectiveMarkerNameSuggestions(
        Array.from({ length: 30 }, (_, index) => `Unit ${index}`),
        'unit',
      ),
    ).toHaveLength(20)
  })

  it('validates number and custom marker content without clamping', () => {
    expect(
      getObjectiveMarkerContentError({ kind: 'number', value: 1 }),
    ).toBeNull()
    expect(getObjectiveMarkerContentError({ kind: 'number', value: 1.5 })).toBe(
      'Enter a whole number from 1 to 99.',
    )
    expect(getObjectiveMarkerContentError({ kind: 'number', value: 100 })).toBe(
      'Enter a whole number from 1 to 99.',
    )
    expect(getObjectiveMarkerContentError({ kind: 'text', value: 'A2' })).toBe(
      null,
    )
    expect(
      getObjectiveMarkerContentError({ kind: 'text', value: 'ABCD' }),
    ).toBe('Use no more than 3 characters.')
    expect(getObjectiveMarkerContentError({ kind: 'text', value: '  ' })).toBe(
      'Enter 1 to 3 characters.',
    )
  })

  it('allows the table and requires surface support across the footprint', () => {
    const board = makeTable(5)
    const anchor = { ...board.center, altitude: 1 }
    const target = marker('', anchor.q, anchor.r, { anchor })
    const footprint = getObjectiveMarkerFootprint(target)
    const mapHexIDs = new Set(
      Object.values(board.boardHexes).map((hex) =>
        genBoardHexID({ ...hex, altitude: 0 }),
      ),
    )
    const supportedHexes = Object.values(board.boardHexes).map((hex) => {
      const surface = {
        ...hex,
        altitude: 1,
        terrain: HexTerrain.grass,
        inventoryID: Pieces.grass1,
        boardPieceUID: 'floor',
        isCap: true,
      }
      surface.id = genBoardHexID(surface)
      return [surface.id, surface] as const
    })
    const valid = {
      marker: target,
      boardHexes: {
        ...board.boardHexes,
        ...Object.fromEntries(supportedHexes),
      },
      mapHexIDs,
      markers: [],
    }

    expect(getObjectiveMarkerPlacementStatus(valid).status).toBe('ok')
    expect(
      getObjectiveMarkerPlacementStatus({
        ...valid,
        marker: { ...target, anchor: { ...anchor, altitude: 0 } },
        boardHexes: board.boardHexes,
      }),
    ).toMatchObject({ status: 'ok' })

    const twoHex = { ...target, size: 2 as const }
    const secondHex = getObjectiveMarkerFootprint(twoHex)[1]
    if (!secondHex) throw new Error('Expected a two-hex footprint')
    const unsupportedID = genBoardHexID(secondHex)
    expect(
      getObjectiveMarkerPlacementStatus({
        ...valid,
        marker: twoHex,
        boardHexes: {
          ...board.boardHexes,
          [unsupportedID]: {
            ...board.boardHexes[unsupportedID],
            isCap: false,
          },
        },
      }),
    ).toMatchObject({ status: 'blocked', reason: 'unsupported' })

    const missingFootprintMap = new Set([
      genBoardHexID({ ...footprint[0], altitude: 0 }),
    ])
    expect(
      getObjectiveMarkerPlacementStatus({
        ...valid,
        marker: twoHex,
        mapHexIDs: missingFootprintMap,
      }),
    ).toMatchObject({ status: 'blocked', reason: 'outOfBounds' })
    expect(
      getObjectiveMarkerPlacementStatus({
        ...valid,
        marker: twoHex,
        markers: [
          marker('other', secondHex.q, secondHex.r, { anchor: secondHex }),
        ],
      }),
    ).toMatchObject({ status: 'conflict' })
  })

  it('uses six integer rotation steps for the objective marker pen', () => {
    expect(getPossibleRotationsForPenMode('objectiveMarker')).toEqual([
      0, 1, 2, 3, 4, 5,
    ])
  })

  it('places markers on virtual infinite table cells and refuses beyond the limit', () => {
    const infiniteMap = { ...hexMap, shape: 'infinite' as const }
    const farCoords = { q: -30_000, r: 12_000, s: 18_000 }
    const farMarker = marker('far', farCoords.q, farCoords.r, {
      anchor: { ...farCoords, altitude: 0 },
    })
    const common = {
      boardHexes: {},
      mapHexIDs: mapTableHexes(infiniteMap),
      markers: [],
      hexMap: infiniteMap,
    }

    expect(
      getObjectiveMarkerPlacementStatus({
        ...common,
        marker: farMarker,
      }).status,
    ).toBe('ok')

    const outsideCoords = {
      q: INFINITE_MAP_COORDINATE_LIMIT + 1,
      r: 0,
      s: -(INFINITE_MAP_COORDINATE_LIMIT + 1),
    }
    expect(
      getObjectiveMarkerPlacementStatus({
        ...common,
        marker: marker('outside', outsideCoords.q, outsideCoords.r, {
          anchor: { ...outsideCoords, altitude: 0 },
        }),
      }),
    ).toMatchObject({ status: 'blocked', reason: 'coordinateLimit' })
  })

  it('normalizes values and drops malformed or duplicate entries', () => {
    const markers = normalizeObjectiveMarkers([
      {
        ...marker('first', 0, 0),
        rotation: 8,
        content: { kind: 'number', value: 120 },
        name: '  Hero\u0000 name  ',
      } as unknown,
      marker('first', 1),
      marker('text', 2, 0, {
        content: { kind: 'text', value: '  A\u0000BCDE  ' },
      }),
      { uid: 'broken', anchor: { q: 1, r: 1, s: 1, altitude: 0 } },
    ])

    expect(markers).toHaveLength(2)
    expect(markers[0]).toMatchObject({
      rotation: 5,
      content: { kind: 'number', value: 99 },
      name: 'Hero name',
    })
    expect(markers[1]?.content).toEqual({ kind: 'text', value: 'ABC' })
  })

  it('uses the shared footprint utility for all six size-two rotations', () => {
    const neighbors = new Set<string>()
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const current = marker('two', 0, 0, {
        size: 2,
        rotation: rotation as ObjectiveMarker['rotation'],
      })
      const footprint = getObjectiveMarkerFootprint(current)
      expect(footprint).toHaveLength(2)
      expect(footprint.every(({ altitude }) => altitude === 1)).toBe(true)
      neighbors.add(
        footprint
          .filter(({ q, r }) => q !== 0 || r !== 0)
          .map(({ q, r }) => `${q},${r}`)[0] ?? '',
      )
    }
    expect(neighbors.size).toBe(6)

    const single = getObjectiveMarkerFootprint(marker('one', 2, -1))
    expect(single).toEqual([{ q: 2, r: -1, s: -1, altitude: 1 }])
  })

  it('detects overlap by footprint and surface altitude', () => {
    const twoHex = marker('two', 0, 0, { size: 2 })
    expect(objectiveMarkersOverlap(twoHex, marker('neighbor', 1, 0))).toBe(true)
    expect(
      objectiveMarkersOverlap(
        twoHex,
        marker('upper', 1, 0, {
          anchor: { q: 1, r: 0, s: -1, altitude: 2 },
        }),
      ),
    ).toBe(false)
  })
})

describe('objective marker map integration', () => {
  it('grows maps and prevents shrinking past marker footprints', () => {
    const edgeMarker = marker('edge', 5, 2)
    const fitted = fitMapToPieces(
      { ...hexMap, objectiveMarkers: [edgeMarker] },
      [],
    )
    expect(fitted.changed).toBe(true)
    expect(fitted.hexMap.objectiveMarkers).toEqual([edgeMarker])
    expect(
      getObjectiveMarkerFootprint(edgeMarker).every((hex) =>
        mapTableHexes(fitted.hexMap).has(
          genBoardHexID({ ...hex, altitude: 0 }),
        ),
      ),
    ).toBe(true)

    const bottomMarker = Array.from({ length: 6 }, (_, rotation) =>
      marker('bottom', 0, 1, {
        size: 2,
        rotation: rotation as ObjectiveMarker['rotation'],
      }),
    ).find((candidate) =>
      getObjectiveMarkerFootprint(candidate).some(({ r }) => r === 2),
    )
    if (!bottomMarker) throw new Error('Expected a footprint on the bottom row')
    expect(
      canShrinkMapWithoutDroppingPieces(
        { ...hexMap, objectiveMarkers: [bottomMarker] },
        [],
        'length',
      ),
    ).toBe(false)

    const hexMapWithMarker = {
      ...hexMap,
      shape: 'hexagon',
      length: 4,
      width: 4,
      objectiveMarkers: [marker('hex-resize', 1, 1)],
    }
    const grown = resizeMap(hexMapWithMarker, [], 'length', 1)
    expect(grown.hexMap.objectiveMarkers?.[0]?.anchor).not.toEqual(
      hexMapWithMarker.objectiveMarkers[0]?.anchor,
    )
  })

  it('normalizes and grows markers when loading a saved map', () => {
    const savedMarker = marker('load-marker', 5, 2)
    const loaded = buildupJsonFileMap([], {
      ...hexMap,
      objectiveMarkers: [savedMarker],
    })

    expect(loaded.dimensionsAdjusted).toBe(true)
    expect(loaded.hexMap.objectiveMarkers).toEqual([savedMarker])
    expect(
      getObjectiveMarkerFootprint(savedMarker).every((hex) =>
        mapTableHexes(loaded.hexMap).has(
          genBoardHexID({ ...hex, altitude: 0 }),
        ),
      ),
    ).toBe(true)
  })

  it('preserves padding on a marker-only map when loading', () => {
    const savedMarker = marker('marker-only', 5, 4)
    const paddedMap = {
      ...hexMap,
      width: 12,
      length: 10,
      objectiveMarkers: [savedMarker],
    }
    const loaded = buildupJsonFileMap([], paddedMap)

    expect(loaded.boardPieces).toEqual([])
    expect(loaded.hexMap).toEqual(paddedMap)
    expect(loaded.hexMap.objectiveMarkers).toEqual([savedMarker])
    expect(mapTableHexes(loaded.hexMap).size).toBe(120)
  })

  it('drops markers that exceed the bounded map-growth limit', () => {
    const tooFar = marker('too-far', 100, 0)
    const loaded = buildupJsonFileMap([], {
      ...hexMap,
      objectiveMarkers: [tooFar],
    })

    expect(loaded.hexMap.objectiveMarkers).toEqual([])
    expect(loaded.droppedObjectiveMarkers).toEqual([tooFar])
  })

  it('round-trips objective marker names through JSON, autosave, and share links', () => {
    const markers = [
      marker('named', 1, 1, { name: '10th Regiment of Foot' }),
      marker('custom', 2, 1, {
        size: 2,
        rotation: 4,
        style: 'white',
        content: { kind: 'text', value: 'A1' },
      }),
    ]
    const mapWithMarkers = { ...hexMap, objectiveMarkers: markers }
    const fileMap = buildupJsonFileMap(
      [],
      JSON.parse(JSON.stringify(mapWithMarkers)) as HexMap,
    )
    expect(fileMap.hexMap.objectiveMarkers).toEqual(markers)

    storageValues.clear()
    vi.stubGlobal('localStorage', localStorageMock)
    expect(
      createLocalMapAutosaveStorage().save({
        hexMap: mapWithMarkers,
        boardPieces: [],
      }),
    ).toEqual({ ok: true })
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers,
    ).toEqual(markers)

    const shareData = parseMapDataArrayFromCrushed(
      getUrlMapString({ hexMap: mapWithMarkers, boardPieces: [] }),
    )
    expect(shareData.hexMap.objectiveMarkers).toEqual(markers)
    expect(
      buildupJsonFileMap([], shareData.hexMap).hexMap.objectiveMarkers,
    ).toEqual(markers)
  })

  it('loads legacy maps and links without objective markers unchanged', () => {
    const legacy = { ...hexMap }
    expect(buildupJsonFileMap([], legacy).hexMap).not.toHaveProperty(
      'objectiveMarkers',
    )
    const shareData = parseMapDataArrayFromCrushed(
      getUrlMapString({ hexMap: legacy, boardPieces: [] }),
    )
    expect(shareData.hexMap).not.toHaveProperty('objectiveMarkers')
  })

  it('round-trips forty named markers with all placed properties', () => {
    const markers = Array.from({ length: 40 }, (_, index) =>
      marker(`marker-${index}`, index + 1, 0, {
        size: index % 2 === 0 ? 1 : 2,
        rotation: (index % 6) as ObjectiveMarker['rotation'],
        style: index % 2 === 0 ? 'black' : 'white',
        content: { kind: 'number', value: index + 1 },
        name: `Objective marker ${String(index + 1).padStart(3, '0')}`,
      }),
    )
    const crushed = getUrlMapString({
      hexMap: { ...hexMap, width: 40, objectiveMarkers: markers },
      boardPieces: [],
    })

    expect(crushed.length).toBeLessThan(10_000)
    const parsed = parseMapDataArrayFromCrushed(crushed)
    expect(parsed.hexMap.objectiveMarkers).toEqual(markers)
    expect(
      buildupJsonFileMap([], parsed.hexMap).hexMap.objectiveMarkers,
    ).toEqual(markers)
  })

  it('keeps no-name links byte-identical and omits names only to meet the input cap', () => {
    const unnamedMarker = marker('unnamed', 1, 1)
    const mapWithoutNames = {
      ...hexMap,
      objectiveMarkers: [unnamedMarker],
    }
    const legacySafeMap = {
      ...mapWithoutNames,
      mapPortraitBase64: '',
      mapNotes: '',
    }
    expect(getUrlMapString({ hexMap: mapWithoutNames, boardPieces: [] })).toBe(
      encodeURIComponent(JSONCrush.crush(JSON.stringify([legacySafeMap]))),
    )

    const namedMarkers = Array.from({ length: 40 }, (_, index) =>
      marker(`large-${index}`, index + 1, 0, {
        name: `Objective marker ${String(index + 1).padStart(3, '0')}`,
      }),
    )
    const mapWithNamedMarkers = {
      ...hexMap,
      width: 40,
      objectiveMarkers: namedMarkers,
    }
    const nameLength =
      20_001 - JSON.stringify([{ ...mapWithNamedMarkers, name: '' }]).length
    const nearLimitMap = {
      ...mapWithNamedMarkers,
      name: 'x'.repeat(nameLength),
    }
    expect(JSON.stringify([nearLimitMap]).length).toBe(20_001)
    const parsed = parseMapDataArrayFromCrushed(
      getUrlMapString({ hexMap: nearLimitMap, boardPieces: [] }),
    )
    expect(parsed.hexMap.objectiveMarkers).toEqual(
      namedMarkers.map(({ name: _name, ...item }) => item),
    )
  })
})

describe('objective marker store actions', () => {
  let store: typeof import('../store/store').default

  beforeEach(async () => {
    storageValues.clear()
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.stubGlobal('localStorage', localStorageMock)
    vi.resetModules()
    ;({ default: store } = await import('../store/store'))
    const temporal = store.temporal.getState()
    temporal.pause()
    const storeHexMap = {
      ...hexMap,
      width: 7,
      length: 7,
      originQ: -3,
      originR: -3,
    }
    const emptyMap = buildupJsonFileMap([], storeHexMap)
    const floorPieces: BoardPiece[] = Object.values(emptyMap.boardHexes)
      .filter((hex) => hex.altitude === 0)
      .map((hex, index) => ({
        uid: `floor-${index}`,
        inventoryID: Pieces.grass1,
        pieceCoords: { q: hex.q, r: hex.r, s: hex.s },
        altitude: 0,
        rotation: 0,
      }))
    store.getState().loadMap(buildupJsonFileMap(floorPieces, storeHexMap), {
      holdAutosave: true,
    })
    temporal.clear()
    temporal.resume()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('keeps actions atomic in history and markers outside terrain state', () => {
    const boardPiecesBefore = store.getState().boardPieces
    const boardHexesBefore = store.getState().boardHexes
    const inventoryBefore = store.getState().userPieceInventory
    const uid = store
      .getState()
      .addObjectiveMarker(marker('', 0, 0, { name: 'Saved marker' }))
    if (!uid) throw new Error('Expected the marker to be added')
    expect(store.temporal.getState().pastStates).toHaveLength(1)
    vi.advanceTimersByTime(750)
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers?.[0]
        ?.name,
    ).toBe('Saved marker')

    store.getState().setSelectedObjectiveMarkerUID(uid ?? null)
    store.getState().toggleSelectedPieceID('')
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()
    store.getState().setSelectedObjectiveMarkerUID(uid ?? null)
    store.getState().toggleHoveredPieceID('hover-only')
    expect(store.temporal.getState().pastStates).toHaveLength(1)

    store.getState().updateObjectiveMarker(uid, {
      content: { kind: 'number', value: 7 },
    })
    vi.advanceTimersByTime(750)
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers?.[0]
        ?.content,
    ).toEqual({ kind: 'number', value: 7 })
    store.getState().moveObjectiveMarker(uid, {
      q: 2,
      r: 0,
      s: -2,
      altitude: 1,
    })
    vi.advanceTimersByTime(750)
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers?.[0]
        ?.anchor,
    ).toEqual({ q: 2, r: 0, s: -2, altitude: 1 })
    store.getState().updateObjectiveMarker(uid, { rotation: 2 })
    vi.advanceTimersByTime(750)
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers?.[0]
        ?.rotation,
    ).toBe(2)
    expect(store.temporal.getState().pastStates).toHaveLength(4)

    store.getState().removeObjectiveMarker(uid)
    vi.advanceTimersByTime(750)
    expect(
      loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.objectiveMarkers,
    ).toEqual([])
    expect(store.temporal.getState().pastStates).toHaveLength(5)
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()
    expect(store.getState().boardPieces).toBe(boardPiecesBefore)
    expect(store.getState().boardHexes).toBe(boardHexesBefore)
    expect(store.getState().userPieceInventory).toBe(inventoryBefore)

    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.anchor.q).toBe(2)
    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.rotation).toBe(0)
    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.anchor.q).toBe(0)
    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.content).toEqual({
      kind: 'number',
      value: 1,
    })
    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers).toBeUndefined()
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers).toHaveLength(1)
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.content).toEqual({
      kind: 'number',
      value: 7,
    })
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.anchor.q).toBe(2)
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.rotation).toBe(2)
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers).toEqual([])

    store.getState().setSelectedObjectiveMarkerUID('stale')
    store.getState().loadMap(buildupJsonFileMap([], hexMap), {
      holdAutosave: true,
    })
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()
  })

  it('updates a marker name as one undoable map-state action', () => {
    const uid = store.getState().addObjectiveMarker(marker('', 0, 0))
    if (!uid) throw new Error('Expected the marker to be added')

    store.getState().updateObjectiveMarker(uid, {
      name: '10th Regiment of Foot',
    })
    expect(store.temporal.getState().pastStates).toHaveLength(2)
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.name).toBe(
      '10th Regiment of Foot',
    )

    store.temporal.getState().undo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.name).toBeUndefined()
    expect(store.getState().hexMap.objectiveMarkers).toHaveLength(1)
    store.temporal.getState().redo()
    expect(store.getState().hexMap.objectiveMarkers?.[0]?.name).toBe(
      '10th Regiment of Foot',
    )
  })

  it('uses a selected marker as the pen without changing its selection', () => {
    const numberUID = store.getState().addObjectiveMarker(
      marker('', 0, 0, {
        size: 2,
        rotation: 4,
        style: 'white',
        content: { kind: 'number', value: 7 },
        name: 'Elite',
      }),
    )
    if (!numberUID) throw new Error('Expected the number marker to be added')
    store.getState().setSelectedObjectiveMarkerUID(numberUID)

    store.getState().pickObjectiveMarkerAsPen(numberUID)

    expect(store.getState().penMode).toBe('objectiveMarker')
    expect(store.getState().objectiveMarkerDraft).toMatchObject({
      size: 2,
      style: 'white',
      content: { kind: 'number', value: 7 },
      name: 'Elite',
      pinNumber: false,
      pickedNumberOnce: true,
    })
    expect(store.getState().penModeRotation).toBe(4)
    expect(store.getState().selectedObjectiveMarkerUID).toBe(numberUID)

    const textUID = store.getState().addObjectiveMarker(
      marker('text-marker', 2, 0, {
        style: 'black',
        content: { kind: 'text', value: 'A2' },
      }),
    )
    if (!textUID) throw new Error('Expected the text marker to be added')
    store.getState().setSelectedObjectiveMarkerUID(textUID)

    store.getState().pickObjectiveMarkerAsPen(textUID)

    expect(store.getState().objectiveMarkerDraft).toMatchObject({
      style: 'black',
      content: { kind: 'text', value: 'A2' },
      pickedNumberOnce: false,
    })
    expect(store.getState().selectedObjectiveMarkerUID).toBe(textUID)
  })

  it('allows overlapping markers and marks each one conflicted', () => {
    const addMarker = store.getState().addObjectiveMarker
    const firstUID = addMarker(marker('', 0, 0, { size: 2 }))
    if (!firstUID) throw new Error('Expected the first marker to be added')
    const secondUID = addMarker(marker('', 2, 0))
    if (!secondUID) throw new Error('Expected the second marker to be added')
    const overlappingUID = addMarker(marker('', 1, 0))
    if (!overlappingUID) throw new Error('Expected the overlap to be added')

    expect(store.getState().conflictedPieceUIDs).toContain(firstUID)
    expect(store.getState().conflictedPieceUIDs).toContain(overlappingUID)
    store.getState().moveObjectiveMarker(secondUID, {
      q: 1,
      r: 0,
      s: -1,
      altitude: 1,
    })
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((item) => item.uid === secondUID)
        ?.anchor,
    ).toEqual({ q: 1, r: 0, s: -1, altitude: 1 })
    expect(store.getState().conflictedPieceUIDs).toContain(secondUID)
  })

  it('preserves untouched marker references during edit undo and redo', () => {
    const firstUID = store.getState().addObjectiveMarker(marker('', 0, 0))
    const secondUID = store.getState().addObjectiveMarker(marker('', 2, 0))
    if (!firstUID || !secondUID) throw new Error('Expected markers to be added')
    const unchanged = store
      .getState()
      .hexMap.objectiveMarkers?.find((item) => item.uid === firstUID)
    if (!unchanged) throw new Error('Expected first marker')

    store.getState().updateObjectiveMarker(secondUID, {
      content: { kind: 'number', value: 8 },
    })
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((item) => item.uid === firstUID),
    ).toBe(unchanged)
    expect(store.temporal.getState().pastStates).toHaveLength(3)

    store.temporal.getState().undo()
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((item) => item.uid === firstUID),
    ).toBe(unchanged)
    store.temporal.getState().redo()
    expect(
      store
        .getState()
        .hexMap.objectiveMarkers?.find((item) => item.uid === firstUID),
    ).toBe(unchanged)
  })

  it('clears marker selection when undo or redo removes that marker', async () => {
    const uid = store.getState().addObjectiveMarker(marker('', 0, 0))
    if (!uid) throw new Error('Expected the marker to be added')
    const { redoWithSelectionRestore, undoWithSelectionRestore } = await import(
      '../utils/undoWithSelectionRestore'
    )

    store.getState().setSelectedObjectiveMarkerUID(uid)
    undoWithSelectionRestore()
    expect(store.getState().hexMap.objectiveMarkers).toBeUndefined()
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()

    redoWithSelectionRestore()
    expect(store.getState().hexMap.objectiveMarkers).toHaveLength(1)
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()
    store.getState().setSelectedObjectiveMarkerUID(uid)
    store.getState().removeObjectiveMarker(uid)
    undoWithSelectionRestore()
    store.getState().setSelectedObjectiveMarkerUID(uid)
    redoWithSelectionRestore()
    expect(store.getState().hexMap.objectiveMarkers).toEqual([])
    expect(store.getState().selectedObjectiveMarkerUID).toBeNull()
  })
})

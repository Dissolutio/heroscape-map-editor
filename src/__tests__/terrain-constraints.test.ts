import { readFileSync } from 'node:fs'
import { parse } from 'papaparse'
/**
 * INVENTORY AND TERRAIN CONSTRAINTS
 *
 * A map can be limited to what a person actually owns: the boxed sets they
 * picked, their personal inventory, or an inventory file they loaded. These
 * functions turn any of those into one "what can I still place" inventory.
 * This is the foundation for the TODO items "display inventory in the pen mode
 * selector", "convert this map to fit my inventory" and "which sets could build
 * this map".
 */
import { describe, expect, it } from 'vitest'
import { terrainSetsByShortID } from '../data/terrainSets'
import { blankPieceInventory } from '../inventory/blankInventory'
import { Pieces } from '../types'
import {
  describeInventoryImport,
  describeSkippedInventoryRows,
  normalizePieceInventory,
  parsePieceInventoryRows,
} from '../utils/piece-inventory'
import {
  getAvailableLandPrefixesForSets,
  getAvailableLandPrefixesForInventory,
  getConstrainedLandInventoryByTerrainAndSize,
  getConstrainedLandInventoryByTerrainAndSizeFromInventory,
  getEffectiveTerrainConstraintInventory,
  getSetConstrainedInventory,
  hasActiveTerrainConstraints,
  isInventoryPieceAvailable,
  isPenModePieceAvailable,
} from '../utils/terrain-constraints'

describe('normalizePieceInventory', () => {
  it('returns a full inventory: every known piece present, defaulting to 0', () => {
    const result = normalizePieceInventory(undefined)
    expect(Object.keys(result).sort()).toEqual(
      Object.keys(blankPieceInventory).sort(),
    )
    expect(Object.values(result).every((n) => n === 0)).toBe(true)
  })

  it('clamps negatives to 0, floors fractions, zeroes NaN, and drops unknown pieces', () => {
    const result = normalizePieceInventory({
      g1: -3,
      g2: 2.9,
      g3: Number.NaN,
      'not-a-piece': 5,
    })
    expect(result).toMatchObject({ g1: 0, g2: 2, g3: 0 })
    expect(result).not.toHaveProperty('not-a-piece')
  })
})

describe('parsePieceInventoryRows (CSV/TSV rows from a loaded inventory file)', () => {
  it('accepts the common header spellings for the id and count columns', () => {
    const { inventory, importedRows } = parsePieceInventoryRows([
      { ID: 'g1', Count: '4' },
      { id: 'g2', qty: '3' },
      { 'Piece ID': 'g3', Quantity: '2' },
      { PieceID: 'g7', count: '1' },
    ])
    expect(importedRows).toBe(4)
    expect(inventory).toMatchObject({ g1: 4, g2: 3, g3: 2, g7: 1 })
  })

  it('skips rows for pieces it does not know, and reads bad counts as 0', () => {
    const { inventory, importedRows } = parsePieceInventoryRows([
      { ID: 'not-a-piece', Count: '9' },
      { ID: 'g1', Count: 'lots' },
      { ID: '', Count: '2' },
    ])
    expect(importedRows).toBe(1) // only g1 counted as a row
    expect(inventory.g1).toBe(0)
  })

  it('imports every piece of a HeroscapeHelper.com export', () => {
    const rows = parse<Record<string, string>>(
      readFileSync(
        'src/__tests__/fixtures/inventory/heroscape-helper-export.csv',
        'utf8',
      ),
      { header: true, skipEmptyLines: 'greedy' },
    ).data
    const { inventory, importedRows, skippedRows } =
      parsePieceInventoryRows(rows)

    expect(rows).toHaveLength(133)
    expect(importedRows).toBe(133)
    expect(skippedRows).toEqual([])
    for (const row of rows) {
      expect(inventory[row.ID], row.Title).toBe(Number(row.Count))
    }
  })

  it('reports glyphs and unknown rows it leaves out', () => {
    const { inventory, importedRows, skippedRows } = parsePieceInventoryRows([
      { ID: 'g1', Title: 'Grass (1 hex)', Count: '4' },
      { ID: 'y2', Title: '', Count: '1' },
      { ID: 'glyph-of-something-new', Title: 'Something New', Count: '1' },
      { ID: '17', Title: 'Wannok', Count: '1' },
      { ID: 'zz9', Title: 'Moon Rock (9 hex)', Count: '2' },
      { ID: 'zz1', Title: 'Moon Rock (1 hex)', Count: '0' },
    ])
    expect(importedRows).toBe(1)
    expect(inventory.g1).toBe(4)
    expect(skippedRows.map((row) => row.isGlyph)).toEqual([
      true,
      true,
      true,
      false,
    ])
    expect(describeSkippedInventoryRows(skippedRows)).toBe(
      "3 glyph rows were left out: Hexoscape inventories don't track glyphs. 1 row was not recognized and left out: Moon Rock (9 hex).",
    )
    expect(describeSkippedInventoryRows([])).toBe('')
    expect(
      describeInventoryImport({ inventory, importedRows, skippedRows }, 'OK.'),
    ).toMatchObject({
      severity: 'warning',
      message: expect.stringMatching(/^OK\. 3 glyph rows/),
    })
  })
})

describe('set-based constraints', () => {
  const [setID] = Object.keys(terrainSetsByShortID)
  const setInventory = terrainSetsByShortID[
    setID as keyof typeof terrainSetsByShortID
  ].inventory as Record<string, number>
  const [pieceInSet, perSet] =
    Object.entries(setInventory).find(([, n]) => n > 0) ?? []

  it('two copies of a set doubles its pieces; unknown set ids are ignored', () => {
    expect(pieceInSet).toBeDefined()
    const single = getSetConstrainedInventory([setID])
    const double = getSetConstrainedInventory([setID, setID, 'not-a-set'])
    expect(single[pieceInSet as string]).toBe(perSet)
    expect(double[pieceInSet as string]).toBe((perSet as number) * 2)
  })

  it('registers the three new terrain sets with their expected inventories', () => {
    expect(terrainSetsByShortID.CC).toMatchObject({
      name: 'Toxic Wastelands of Valhalla',
      abbreviation: 'TWoV',
      setType: 'Terrain Expansion',
      releaseDate: '02/2027',
      era: 'contemporary',
    })
    expect(terrainSetsByShortID.DD).toMatchObject({
      name: 'Tournament Organizer Terrain Kit 2',
      abbreviation: 'TOTK2',
    })
    expect(terrainSetsByShortID.EE).toMatchObject({
      name: 'Organized Play Expeditions Kits Promo',
      abbreviation: 'OPEKP',
    })
    for (const setID of ['CC', 'DD', 'EE'] as const) {
      expect(terrainSetsByShortID[setID]).toMatchObject({
        setType: 'Terrain Expansion',
        releaseDate: '02/2027',
        era: 'contemporary',
      })
      expect(terrainSetsByShortID[setID]).not.toHaveProperty('hsOrgId')
    }
    expect(Object.keys(terrainSetsByShortID)).toEqual(
      expect.arrayContaining(['CC', 'DD', 'EE']),
    )

    expect(getSetConstrainedInventory(['CC'])).toMatchObject({
      [Pieces.toxic1]: 8,
      [Pieces.toxic3]: 4,
      [Pieces.toxicWater1]: 12,
      [Pieces.toxicOutcrop1]: 3,
      [Pieces.toxicOutcrop3]: 1,
    })
    expect(getSetConstrainedInventory(['DD'])).toMatchObject({
      [Pieces.grass1]: 34,
      [Pieces.rock1]: 15,
      [Pieces.water1]: 46,
      [Pieces.laurWallSquarePillar]: 16,
      [Pieces.laurPalm14]: 3,
      [Pieces.outcrop1]: 3,
    })
    expect(getSetConstrainedInventory(['EE'])).toMatchObject({
      [Pieces.laurWallTrianglePillar]: 2,
      [Pieces.laurWallArch]: 1,
    })
  })

  it.each([
    ['CC', ['x'], { 1: Pieces.toxic1, 3: Pieces.toxic3 }],
    ['DD', ['g', 'r', 's', 'w'], undefined],
    ['EE', [], undefined],
  ] as const)(
    'limits land availability to set %s',
    (setID, expectedPrefixes, toxicLand) => {
      const prefixes = getAvailableLandPrefixesForSets([setID])
      for (const prefix of expectedPrefixes) {
        expect(prefixes.has(prefix)).toBe(true)
      }

      if (setID === 'CC') {
        expect(prefixes.has('g')).toBe(false)
        expect(
          Object.fromEntries(
            getConstrainedLandInventoryByTerrainAndSize([setID]).get('toxic') ??
              [],
          ),
        ).toEqual(toxicLand)
      } else if (setID === 'DD') {
        expect(prefixes.has('x')).toBe(false)
      } else {
        expect(prefixes.has('x')).toBe(false)
        expect(prefixes.has('g')).toBe(false)
      }
    },
  )

  it('"none" (or no source) means no constraint at all', () => {
    expect(getEffectiveTerrainConstraintInventory({})).toEqual({})
    expect(
      getEffectiveTerrainConstraintInventory({
        terrainConstraintSource: 'none',
        setsUsed: [setID],
      }),
    ).toEqual({})
    expect(
      hasActiveTerrainConstraints({ terrainConstraintSource: 'none' }),
    ).toBe(false)
  })

  it('"setsUsed" is only active once at least one set is chosen', () => {
    expect(
      hasActiveTerrainConstraints({
        terrainConstraintSource: 'setsUsed',
        setsUsed: [],
      }),
    ).toBe(false)
    expect(
      hasActiveTerrainConstraints({
        terrainConstraintSource: 'setsUsed',
        setsUsed: [setID],
      }),
    ).toBe(true)
  })

  it('personal inventory and file inventory are normalized to full inventories', () => {
    const personal = getEffectiveTerrainConstraintInventory({
      terrainConstraintSource: 'personalInventory',
      userPieceInventory: { g1: 2 },
    })
    expect(personal.g1).toBe(2)
    expect(personal.g2).toBe(0)
    const fromFile = getEffectiveTerrainConstraintInventory({
      terrainConstraintSource: 'inventoryFile',
      customConstraintInventory: { r3: 1 },
    })
    expect(fromFile.r3).toBe(1)
  })
})

describe('what an inventory makes available', () => {
  it('offers the uninventoried Void Marker with the Void Mat', () => {
    const mats = { [Pieces.voidMat]: 10 }
    expect(isPenModePieceAvailable(Pieces.voidMarker, {}, true)).toBe(false)
    expect(isPenModePieceAvailable(Pieces.voidMarker, mats, true)).toBe(true)
    expect(isPenModePieceAvailable(Pieces.voidMarker, {}, false)).toBe(true)
  })

  it('uses the same aliases for pen-mode availability as the selector', () => {
    expect(
      isPenModePieceAvailable(
        Pieces.castleArchNoDoor,
        {
          [Pieces.castleArch]: 1,
        },
        true,
      ),
    ).toBe(true)
    expect(isPenModePieceAvailable(Pieces.castleArchNoDoor, {}, true)).toBe(
      false,
    )
    expect(isPenModePieceAvailable(Pieces.castleArchNoDoor, {}, false)).toBe(
      true,
    )
  })

  it('requires a Laur variant to have its own inventory when constrained', () => {
    const inventory = { [Pieces.laurWallShortStackable]: 1 }
    expect(
      isInventoryPieceAvailable(Pieces.laurWallShortStackable, inventory, true),
    ).toBe(true)
    expect(
      isInventoryPieceAvailable(Pieces.laurWallShort, inventory, true),
    ).toBe(false)
    expect(
      isInventoryPieceAvailable(Pieces.laurWallShort, inventory, false),
    ).toBe(true)
  })

  it('lists the land prefixes that have at least one piece in stock', () => {
    const prefixes = getAvailableLandPrefixesForInventory({
      g1: 1,
      r3: 0,
      w3: 2,
    })
    expect(prefixes.has('g')).toBe(true) // grass
    expect(prefixes.has('w')).toBe(true) // water
    expect(prefixes.has('r')).toBe(false) // rock is out of stock
  })

  it('maps each terrain to its in-stock sizes, one piece per size', () => {
    const lookup = getConstrainedLandInventoryByTerrainAndSizeFromInventory({
      g1: 1,
      g3: 2,
      g7: 0,
      r1: 0,
    })
    expect(Object.fromEntries(lookup.get('grass') ?? [])).toEqual({
      1: 'g1',
      3: 'g3',
    })
    expect(lookup.has('rock')).toBe(false)
  })
})

import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { replayWithConflictContacts } from './helpers/replayWithConflictContacts'
/**
 * EDGE/NODE CELLS (data/hexGrid/pieceCells.ts)
 *
 * The Fortified Wall and Ruins 2/3 stand between hexes, on edges and nodes.
 * Every piece fills cells (hex interior, edge, node) over level ranges, and
 * two pieces conflict when they fill the same cell at an overlapping level.
 * Undeclared pieces fill the hex cell, 6 edges and 6 nodes of every hex they
 * write; the walls fill only their footprint's edges and nodes. Ships use
 * their derived model cells against cell pieces and compare only hex cells
 * with whole-hex pieces. The Cannon fills its center; glyphs are overlays.
 *
 * Wall at origin O, rotation 0 (see pieceFootprints.ts for the diagram):
 * - FW at O+(-2,1) shares edge:-2,1,1 with it (two walls end to end);
 * - FW at O+SE (0,1) shares three template hexes but no cell.
 */
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import {
  hexesForEdge,
  hexesForNode,
  type HexEdgeId,
  type HexNodeId,
} from '../data/hexGrid/edgesAndNodes'
import {
  getPieceFootprintCells,
  getEdgeNodePieceColumns,
  hasCellFootprint,
  isEdgeNodePieceID,
  isFootprintPieceID,
  isHexCenterPieceID,
} from '../data/hexGrid/pieceCells'
import { getLaurAddonFootprint } from '../data/laurAddonFootprints'
import { getPortPieceRotations } from '../data/portPieces'
import { pieceCellDeclarations } from '../data/hexGrid/pieceFeatures'
import { pieceFootprints } from '../data/hexGrid/pieceFootprints'
import { piecesSoFar } from '../data/pieces'
import { getPlacementPreviewState } from '../data/placementPreview'
import { SHIP_NOTCH_OFFSETS } from '../data/tileTemplates'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getSmartPlacementAltitude } from '../data/smartPlacement'
import {
  type BoardPiece,
  type CubeCoordinate,
  type HexMap,
  HexTerrain,
  Pieces,
} from '../types'
import { hexUtilsAdd, hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import getPieceTemplateCoords from '../data/rotationTransforms'
import {
  getHexObstructionOffsets,
  getObstructedLevelOffsets,
  verticalObstructionTemplates,
} from '../data/vertical-obstruction-templates'
import fortifiedWallsAndRuins from './fixtures/fortified-walls-and-ruins.json'
import wallFootprint from './fixtures/fortified-wall-footprint.json'
import twinIronsDockyard from './fixtures/twin-irons-dockyard.json'
import {
  type Board,
  hexAt,
  makeTable,
  place,
  remove,
  withGrassFloor,
} from './helpers/board'

const toCube = (key: string) => {
  const [q, r, s] = key.split(',').map(Number)
  return { q, r, s }
}

const floor = withGrassFloor(makeTable())
const O = floor.center
const at = (q: number, r: number): CubeCoordinate =>
  hexUtilsAdd(O, { q, r, s: -q - r })
const SE = at(0, 1)
const WEST2 = at(-2, 1)

const bp = (
  uid: string,
  inventoryID: string,
  coords: CubeCoordinate,
  altitude = 1,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, altitude, rotation, pieceCoords: coords })

const floorPieces = floor.boardPieces
/** Replay the grass floor plus `pieces`; the conflicted uids, sorted. */
const conflictsOn = (...pieces: BoardPiece[]) =>
  computeConflictedPieceUIDs([...floorPieces, ...pieces]).sort()

const loadFixture = (fixture: { hexMap: unknown; boardPieces: unknown }) => {
  const map = buildupJsonFileMap(
    fixture.boardPieces as BoardPiece[],
    fixture.hexMap as HexMap,
  )
  return { map, conflicted: computeConflictedPieceUIDs(map.boardPieces) }
}

describe('fixture maps built physically', () => {
  it('fortified-walls-and-ruins loads with zero conflicted pieces', () => {
    const { map, conflicted } = loadFixture(fortifiedWallsAndRuins)
    expect(map.droppedPieces).toEqual([])
    expect(map.boardPieces).toHaveLength(14)
    expect(conflicted).toEqual([])
  })

  it('keeps start zones beside the ship walls clear in the dockyard', () => {
    // Four zones lie on land under the walls' overhang (owner, 2026-12-29)
    const { map, conflicted } = loadFixture(twinIronsDockyard)
    expect(map.droppedPieces).toEqual([])
    expect(conflicted).toEqual([])
  })
})

describe('the supplied Fortified Wall footprint', () => {
  it('keeps the two rock tiles clear and reports each lava tile at every rotation', () => {
    for (let rotation = 0; rotation < 6; rotation++) {
      const pieces = wallFootprint.boardPieces.map((piece) => ({
        ...piece,
        rotation: (piece.rotation + rotation) % 6,
        pieceCoords: hexUtilsRotateAroundOrigin_000(
          piece.pieceCoords,
          rotation,
        ),
      }))
      for (const ordered of [pieces, [...pieces].reverse()]) {
        const conflicts = replayWithConflictContacts(
          ordered,
          {},
        ).conflictedPieceUIDs
        for (const piece of pieces.filter(
          ({ inventoryID }) => inventoryID === 'r1',
        )) {
          expect(
            conflicts,
            `rock ${piece.uid}, rotation ${rotation}`,
          ).not.toContain(piece.uid)
        }
        for (const piece of pieces.filter(
          ({ inventoryID }) => inventoryID === 'l1',
        )) {
          expect(
            conflicts,
            `lava ${piece.uid}, rotation ${rotation}`,
          ).toContain(piece.uid)
        }
      }
    }
  })
})

describe('the cell rule', () => {
  it('two Fortified Walls sharing an edge at overlapping levels conflict', () => {
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('next', Pieces.fortifiedWall, WEST2),
      ),
    ).toEqual(['next', 'wall'])
  })

  it('two walls in the same hexes but on different edges do not conflict', () => {
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('beside', Pieces.fortifiedWall, SE),
      ),
    ).toEqual([])
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('ruin', Pieces.ruins2, at(-2, 1)),
      ),
    ).toEqual([])
  })

  it('a wall above or below another does not conflict; overlapping levels do', () => {
    // The Fortified Wall stands 7 levels: at altitude 1 it fills [1, 8).
    expect(
      conflictsOn(
        bp('lower', Pieces.fortifiedWall, O, 1),
        bp('upper', Pieces.fortifiedWall, O, 8),
      ),
    ).toEqual([])
    expect(
      conflictsOn(
        bp('lower', Pieces.fortifiedWall, O, 1),
        bp('upper', Pieces.fortifiedWall, O, 7),
      ),
    ).toEqual(['lower', 'upper'])
  })

  it('a land tile at the wall level, in a hex next to the wall edge, conflicts', () => {
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('land', 'g1', SE)),
    ).toEqual(['land', 'wall'])
    // in either order
    expect(
      conflictsOn(bp('land', 'g1', SE), bp('wall', Pieces.fortifiedWall, O)),
    ).toEqual(['land', 'wall'])
    // A hex touching only the end node has room for land.
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('land', 'g1', at(-2, 0)),
      ),
    ).toEqual([])
  })

  it('land at the wall top or above does not conflict', () => {
    expect(conflictsOn(bp('wall', Pieces.fortifiedWall, O))).toEqual([])
    // Placed at altitude 8, the tile rests at the wall's top boundary.
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('high', 'g1', SE, 8)),
    ).toEqual([])
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('higher', 'g1', SE, 9),
      ),
    ).toEqual([])
  })

  it('a cannon in a hex next to the wall edge does not conflict', () => {
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('cannon', 'cn', SE)),
    ).toEqual([])
    expect(
      conflictsOn(bp('cannon', 'cn', SE), bp('wall', Pieces.ruins2, at(1, 0))),
    ).toEqual([])
    // but it still conflicts with land in its own hex, as before
    expect(conflictsOn(bp('cannon', 'cn', SE), bp('land', 'g1', SE))).toEqual([
      'cannon',
      'land',
    ])
  })

  it('a Ship Wall in the wall row, its knub on the wall origin, does not conflict (the dockyard)', () => {
    // The hull runs along the north half of the row; the wall stands on the
    // row's south edges.
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('ship', Pieces.shipWall, at(-3, 0)),
      ),
    ).toEqual([])
  })

  it('a Ship Wall one row south, its hull on the wall edges, conflicts', () => {
    expect(
      conflictsOn(
        bp('wall', Pieces.fortifiedWall, O),
        bp('ship', Pieces.shipWall, SE),
      ),
    ).toEqual(['ship', 'wall'])
  })

  it('ships conflict with overlapping whole-hex cells and preserve ship-vs-ship rules', () => {
    expect(
      conflictsOn(bp('ship', Pieces.shipWall, O), bp('land', 'g1', at(1, 0))),
    ).toEqual(['land', 'ship'])
    expect(
      conflictsOn(
        bp('ship', Pieces.shipWall, O),
        bp('other', Pieces.shipWall, at(3, 0)),
      ),
    ).toEqual(['other', 'ship'])
  })

  it('a Ship Wall notch conflicts with level 2 land in either placement order', () => {
    const ship = bp('ship', Pieces.shipWall, O)
    for (const notch of [at(1, -1), at(2, -1)]) {
      const land = bp('land', 'g1', notch, 2)
      expect(conflictsOn(ship, land)).toEqual(['land', 'ship'])
      expect(conflictsOn(land, ship)).toEqual(['land', 'ship'])
    }
  })

  it('a Ship Wall at rotation 3 leaves level 7 open in both notches', () => {
    const ship = bp('ship', Pieces.shipWall, O, 0, 3)
    const notches = SHIP_NOTCH_OFFSETS.map((offset) =>
      hexUtilsAdd(O, hexUtilsRotateAroundOrigin_000(offset, 3)),
    )

    for (const [index, notch] of notches.entries()) {
      expect(
        computeConflictedPieceUIDs([
          ship,
          bp(`deck-${index}`, 'g1', notch, 6),
        ]).sort(),
      ).toEqual([])
      expect(
        computeConflictedPieceUIDs([
          ship,
          bp(`level-2-${index}`, 'g1', notch, 1),
        ]).sort(),
      ).toEqual([`level-2-${index}`, 'ship'])
    }
  })

  it('a Ship Wall does not conflict with pieces beside its notch', () => {
    const ship = bp('ship', Pieces.shipWall, O)
    const besideNotch = at(3, -2)

    expect(conflictsOn(ship, bp('tree', Pieces.tree10, besideNotch))).toEqual(
      [],
    )
    expect(
      conflictsOn(ship, bp('outcrop', Pieces.outcrop3, besideNotch)),
    ).toEqual([])
    expect(
      conflictsOn(
        ship,
        bp('land-lower', 'g1', besideNotch, 1),
        bp('land-upper', 'g1', besideNotch, 2),
      ),
    ).toEqual([])
  })

  it('a tree in a Ship Wall hex conflicts', () => {
    expect(
      conflictsOn(bp('ship', Pieces.shipWall, O), bp('tree', Pieces.tree10, O)),
    ).toEqual(['ship', 'tree'])
    expect(
      conflictsOn(bp('tree', Pieces.tree10, O), bp('ship', Pieces.shipWall, O)),
    ).toEqual(['ship', 'tree'])
  })

  it('glyphs conflict with ship center cells, but not edge walls or land below', () => {
    expect(
      conflictsOn(
        bp('ship', Pieces.shipWall, O),
        bp('glyph', Pieces.glyphPower, O),
      ),
    ).toEqual(['glyph', 'ship'])
    expect(
      conflictsOn(
        bp('glyph', Pieces.glyphPower, O),
        bp('ship', Pieces.shipWall, O),
      ),
    ).toEqual(['glyph', 'ship'])
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('glyph', 'y0', O)),
    ).toEqual([])
    expect(conflictsOn(bp('glyph', 'y0', O))).toEqual([])
  })

  it('ships conflict with overlapping Laur attachment cells in either order', () => {
    const ship = bp('ship', Pieces.shipWall, O)
    const shortAddon = bp('short-addon', Pieces.laurWallShort, O)
    const longAddon = bp('long-addon', Pieces.laurWallLong, O, 1, 0.5)
    const wall = bp('wall', Pieces.fortifiedWall, O)

    expect(conflictsOn(ship, shortAddon)).toEqual(['ship', 'short-addon'])
    expect(conflictsOn(shortAddon, ship)).toEqual(['ship', 'short-addon'])
    expect(conflictsOn(ship, longAddon)).toEqual(['long-addon', 'ship'])
    expect(conflictsOn(longAddon, ship)).toEqual(['long-addon', 'ship'])
    expect(conflictsOn(wall, shortAddon)).toEqual(['short-addon', 'wall'])
    expect(conflictsOn(shortAddon, wall)).toEqual(['short-addon', 'wall'])
  })

  it('the Ship Bow figurehead conflicts only at its blocked levels', () => {
    const figurehead = at(-1, 0)
    const bow = bp('bow', Pieces.shipBow, O)

    expect(conflictsOn(bow, bp('land-below', 'g1', figurehead, 2))).toEqual([])
    expect(
      conflictsOn(bow, bp('land-same-level', 'g1', figurehead, 3)),
    ).toEqual(['bow', 'land-same-level'])
  })

  it('glyphs fit on edge cells and do not conflict with land below', () => {
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('glyph', 'y0', SE)),
    ).toEqual([])
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('glyph', 'y31', SE)),
    ).toEqual([])
    expect(conflictsOn(bp('glyph', 'y0', SE))).toEqual([])
  })

  it('a tree beside the wall: the default (all 6 edges and nodes) conflicts', () => {
    expect(
      conflictsOn(bp('wall', Pieces.fortifiedWall, O), bp('tree', 'tr10', SE)),
    ).toEqual(['tree', 'wall'])
  })

  it("a wall's hexes never take a hex from another piece", () => {
    const board = place({
      board: floor,
      pieceID: 'cn',
      at: O,
      altitude: 1,
      uid: 'cannon',
    }).board
    const walled = place({
      board,
      pieceID: Pieces.fortifiedWall,
      at: O,
      altitude: 1,
      uid: 'wall',
      permissive: true,
    })
    expect(walled.displacedUIDs).toEqual([])
    expect(hexAt(walled.board, O, 2)?.boardPieceUID).toBe('cannon')
  })
})

describe('the declarations', () => {
  it('declares glyphs as center cells alongside walls, ships, attached pieces and Laur jungle pieces', () => {
    const glyphIDs = Object.values(piecesSoFar)
      .filter(
        (piece) =>
          piece.terrain === HexTerrain.glyphPower ||
          piece.terrain === HexTerrain.glyphTreasure,
      )
      .map((piece) => piece.id)
    expect(glyphIDs.length).toBeGreaterThan(60)
    expect(
      Object.entries(pieceCellDeclarations)
        .map(([id, declaration]) => `${id}:${declaration.fills}`)
        .sort(),
    ).toEqual(
      [
        'bt:blocked-hexes',
        'cn:hex-center',
        'fb:blocked-hexes',
        'fw:edges-and-nodes',
        'lb10:blocked-hexes',
        'ld:blocked-hexes',
        'lp13:blocked-hexes',
        'lp14:blocked-hexes',
        'lp15:blocked-hexes',
        'rl:blocked-hexes',
        'rs2:edges-and-nodes',
        'rs3:edges-and-nodes',
        'rw:blocked-hexes',
        'sb10:blocked-hexes',
        'sb:footprint',
        'sl:footprint',
        'vc2:footprint',
        'vc3:footprint',
        'vc4:edges-and-nodes',
        ...glyphIDs.map((id) => `${id}:hex-center`),
        ...[
          Pieces.laurWallArch,
          Pieces.laurWallLong,
          Pieces.laurWallLongStackable,
          Pieces.laurWallRuin1,
          Pieces.laurWallRuin2,
          Pieces.laurWallRuin3,
          Pieces.laurWallShort,
          Pieces.laurWallShortStackable,
        ].map((id) => `${id}:laur-addon`),
      ].sort(),
    )
    for (const id of glyphIDs) {
      expect(pieceCellDeclarations[id]?.fills).toBe('hex-center')
    }
    for (const id of Object.keys(pieceCellDeclarations)) {
      expect(piecesSoFar[id], id).toBeDefined()
    }
    expect(isEdgeNodePieceID(Pieces.fortifiedWall)).toBe(true)
    expect(isEdgeNodePieceID(Pieces.laurWallLong)).toBe(true)
    expect(hasCellFootprint(Pieces.laurWallLong)).toBe(true)
    expect(isEdgeNodePieceID('g1')).toBe(false)
    expect(isHexCenterPieceID(Pieces.cannon)).toBe(true)
    expect(isHexCenterPieceID(Pieces.glyphPower)).toBe(true)
    expect(isFootprintPieceID(Pieces.shipWall)).toBe(true)
  })
})

describe('footprints', () => {
  const walls = [Pieces.fortifiedWall, Pieces.ruins2, Pieces.ruins3]
  const footprintPieces = [...walls, Pieces.shipWall, Pieces.shipBow]
  const origin = { q: 0, r: 0, s: 0 }
  const cellsAt = (inventoryID: string, rotation: number, altitude = 0) =>
    getPieceFootprintCells({
      inventoryID,
      pieceCoords: origin,
      rotation,
      altitude,
    })
  const touching = (cell: string) =>
    (cell.startsWith('hex:')
      ? [toCube(cell.slice(4))]
      : cell.startsWith('edge:')
        ? hexesForEdge(cell as HexEdgeId)
        : hexesForNode(cell as HexNodeId)
    )
      .map(({ q, r, s }) => `${q + 0},${r + 0},${s + 0}`)
      .sort()

  it.each(footprintPieces)(
    '%s at rotation 0 matches the model table and ship notch cells',
    (inventoryID) => {
      const expected = new Map(
        Object.entries(pieceFootprints[inventoryID]).map(([cell, entry]) => {
          const offsets = getObstructedLevelOffsets(entry)
          return [cell, [Math.min(...offsets), Math.max(...offsets) + 1]]
        }),
      )
      if (inventoryID === Pieces.shipWall || inventoryID === Pieces.shipBow) {
        const notchEntries =
          verticalObstructionTemplates[inventoryID]?.slice(
            -SHIP_NOTCH_OFFSETS.length,
          ) ?? []
        expect(notchEntries).toHaveLength(SHIP_NOTCH_OFFSETS.length)
        for (const [index, offset] of SHIP_NOTCH_OFFSETS.entries()) {
          const entry = notchEntries[index]
          if (!entry) throw new Error(`Missing ${inventoryID} notch levels`)
          const coords = hexUtilsRotateAroundOrigin_000(offset, 0)
          const cell = `hex:${coords.q},${coords.r},${coords.s}`
          const levels = getObstructedLevelOffsets(entry)
          expected.set(cell, [Math.min(...levels), Math.max(...levels) + 1])
        }
      }
      expect(
        Object.fromEntries(
          cellsAt(inventoryID, 0).map(({ cell, bottom, top }) => [
            cell,
            [bottom, top],
          ]),
        ),
      ).toEqual(Object.fromEntries(expected))
    },
  )

  it('the tables are the derived shapes', () => {
    const summary = (inventoryID: string) => {
      const cells = Object.keys(pieceFootprints[inventoryID])
      return {
        edges: cells.filter((cell) => cell.startsWith('edge:')).length,
        nodes: cells.filter((cell) => cell.startsWith('node:')).length,
        tallest: Math.max(
          ...Object.values(pieceFootprints[inventoryID]).map(Number),
        ),
      }
    }
    expect(summary(Pieces.fortifiedWall)).toEqual({
      edges: 7,
      nodes: 8,
      tallest: 7,
    })
    expect(summary(Pieces.ruins2)).toEqual({ edges: 5, nodes: 6, tallest: 10 })
    expect(summary(Pieces.ruins3)).toEqual({ edges: 7, nodes: 8, tallest: 10 })
  })

  it.each(footprintPieces)(
    '%s at each of the 6 rotations is the rotation-0 table, rotated',
    (inventoryID) => {
      const base = cellsAt(inventoryID, 0)
      for (let rotation = 0; rotation < 6; rotation++) {
        const rotated = cellsAt(inventoryID, rotation)
        expect(rotated).toHaveLength(base.length)
        // Rotating a cell rotates the hexes it borders (checked through the
        // hexes, not the scaled ids the code rotates).
        expect(
          rotated.map(({ cell, bottom, top }) => ({
            hexes: touching(cell),
            bottom,
            top,
          })),
        ).toEqual(
          base.map(({ cell, bottom, top }) => ({
            hexes: touching(cell)
              .map((key) => {
                const [q, r, s] = key.split(',').map(Number)
                const hex = hexUtilsRotateAroundOrigin_000(
                  { q, r, s },
                  rotation,
                )
                return `${hex.q + 0},${hex.r + 0},${hex.s + 0}`
              })
              .sort(),
            bottom,
            top,
          })),
        )
      }
    },
  )

  // The derive script carries copies of the ships' templates: its output must
  // stay within the real ones (src/data/vertical-obstruction-templates.ts).
  it.each([Pieces.shipWall, Pieces.shipBow])(
    '%s cells stay within its obstruction template',
    (inventoryID) => {
      const template = getPieceTemplateCoords({
        clickedHex: origin,
        rotation: 0,
        template: piecesSoFar[inventoryID].template,
        isVsTile: false,
      })
      const levelsOf = new Map(
        template.map((hex, index) => {
          const offsets = getHexObstructionOffsets(
            piecesSoFar[inventoryID],
            index,
          )
          return [
            `${hex.q + 0},${hex.r + 0},${hex.s + 0}`,
            [Math.min(...offsets), Math.max(...offsets) + 1],
          ]
        }),
      )
      for (const { cell, bottom, top } of cellsAt(inventoryID, 0)) {
        const allowed = touching(cell)
          .map((hex) => levelsOf.get(hex))
          .filter((levels) => levels !== undefined)
        expect(allowed.length, cell).toBeGreaterThan(0)
        expect(bottom, cell).toBeGreaterThanOrEqual(
          Math.min(...allowed.map(([from]) => from)),
        )
        expect(top, cell).toBeLessThanOrEqual(
          Math.max(...allowed.map(([, to]) => to)),
        )
      }
    },
  )

  it('the Ship Wall knub hex fills only its own level, and only where it meets the wall', () => {
    const knub = '3,0,-3'
    const cells = cellsAt(Pieces.shipWall, 0)
    // no hex cell: the hull ends at the knub hex's west edge
    expect(cells.map(({ cell }) => cell)).not.toContain(`hex:${knub}`)
    // every cell of the knub hex also borders a full-height wall hex
    for (const { cell } of cells.filter(({ cell }) =>
      touching(cell).includes(knub),
    )) {
      expect(
        touching(cell).some((hex) =>
          ['0,0,0', '1,0,-1', '2,0,-2'].includes(hex),
        ),
        cell,
      ).toBe(true)
    }
  })

  it("the Ship Bow figurehead's lowest two levels are free", () => {
    const figurehead = '-1,0,1'
    const cells = cellsAt(Pieces.shipBow, 0)
    expect(
      cells.find(({ cell }) => cell === `hex:${figurehead}`),
    ).toMatchObject({ bottom: 2, top: 13 })
    // nothing that borders only the figurehead (among the bow's hexes)
    // reaches below level 3
    const bowHexes = new Set(
      getPieceTemplateCoords({
        clickedHex: origin,
        rotation: 0,
        template: Pieces.shipBow,
        isVsTile: false,
      }).map(({ q, r, s }) => `${q + 0},${r + 0},${s + 0}`),
    )
    for (const { cell, bottom } of cells) {
      const inBow = touching(cell).filter((hex) => bowHexes.has(hex))
      if (inBow.length === 1 && inBow[0] === figurehead) {
        expect(bottom, cell).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('ships sit on the full level: a half-level altitude rounds up', () => {
    const cells = getPieceFootprintCells({
      inventoryID: Pieces.shipWall,
      pieceCoords: origin,
      rotation: 0,
      altitude: 1.5,
    })
    expect(Math.min(...cells.map(({ bottom }) => bottom))).toBe(2)
  })

  it('cells follow the piece origin and altitude', () => {
    const moved = getPieceFootprintCells({
      inventoryID: Pieces.fortifiedWall,
      pieceCoords: { q: 2, r: -1, s: -1 },
      rotation: 0,
      altitude: 3,
    })
    expect(moved.map(({ cell }) => cell)).toContain('edge:5,-2,-3') // 2*(2,-1,-1) + (1,0,-1)
    expect(moved.every(({ bottom, top }) => bottom === 3 && top === 10)).toBe(
      true,
    )
  })

  it('a wall borders the hexes of its template, plus the hexes at its two ends', () => {
    const columns = getEdgeNodePieceColumns({
      inventoryID: Pieces.fortifiedWall,
      pieceCoords: origin,
      rotation: 0,
      altitude: 0,
    })
    expect(columns).toHaveLength(10)
  })

  const laurAddonIDs = [
    Pieces.laurWallShort,
    Pieces.laurWallShortStackable,
    Pieces.laurWallLong,
    Pieces.laurWallLongStackable,
    Pieces.laurWallArch,
    Pieces.laurWallRuin1,
    Pieces.laurWallRuin2,
    Pieces.laurWallRuin3,
  ]
  const laurAddonCases = laurAddonIDs.flatMap((inventoryID) =>
    (getPortPieceRotations(inventoryID) ?? []).map((rotation) => ({
      inventoryID,
      rotation,
    })),
  )

  it.each(laurAddonCases)(
    '$inventoryID cells use attachment, blocked hexes and height at rotation $rotation',
    ({ inventoryID, rotation }) => {
      const origin = { q: 0, r: 0, s: 0 }
      const footprint = getLaurAddonFootprint({
        inventoryID,
        anchor: origin,
        altitude: 1,
        rotation,
      })
      if (!footprint) throw new Error('Expected a Laur add-on footprint')
      const cells = getPieceFootprintCells({
        inventoryID,
        pieceCoords: origin,
        rotation,
        altitude: 1,
      })

      expect(cells.map(({ cell }) => cell).sort()).toEqual(
        [
          footprint.featureId,
          ...footprint.blockedHexes.map(({ q, r, s }) => `hex:${q},${r},${s}`),
        ].sort(),
      )
      expect(
        cells.every(
          ({ bottom, top }) =>
            bottom === footprint.altitude &&
            top === footprint.altitude + footprint.heightInLevels,
        ),
      ).toBe(true)
    },
  )

  it('a Laur long wall only conflicts with cell pieces that share its cells', () => {
    const addon = bp('addon', Pieces.laurWallLong, O, 1, 0.5)
    const pillarPair = [
      bp('pillar-a', Pieces.laurWallSquarePillar, O, 1, 5),
      bp('pillar-b', Pieces.laurWallSquarePillar, at(1, 1), 1, 2),
    ]

    expect(rebuildBoardStateFromPieces([addon]).boardHexes).toEqual({})
    expect(conflictsOn(...pillarPair, addon)).toEqual([])
    expect(
      conflictsOn(addon, bp('adjacent-wall', Pieces.fortifiedWall, SE, 1)),
    ).toEqual([])
    expect(
      conflictsOn(bp('adjacent-wall', Pieces.fortifiedWall, SE, 1), addon),
    ).toEqual([])
    expect(
      conflictsOn(
        addon,
        bp('overlapping-wall', Pieces.fortifiedWall, at(1, 0), 1),
      ),
    ).toEqual(['addon', 'overlapping-wall'])
    expect(
      conflictsOn(
        bp('overlapping-wall', Pieces.fortifiedWall, at(1, 0), 1),
        addon,
      ),
    ).toEqual(['addon', 'overlapping-wall'])
    expect(
      conflictsOn(addon, bp('adjacent-ship', Pieces.shipWall, at(-2, 0), 1)),
    ).toEqual([])
    expect(
      conflictsOn(bp('adjacent-ship', Pieces.shipWall, at(-2, 0), 1), addon),
    ).toEqual([])
    expect(
      conflictsOn(addon, bp('overlapping-ship', Pieces.shipWall, O, 1)),
    ).toEqual(['addon', 'overlapping-ship'])
    expect(
      conflictsOn(
        addon,
        bp('adjacent-castle-wall', Pieces.castleWallStraight, at(-1, 0), 1),
      ),
    ).toEqual([])
    expect(
      conflictsOn(
        bp('adjacent-castle-wall', Pieces.castleWallStraight, at(-1, 0), 1),
        addon,
      ),
    ).toEqual([])
    expect(
      conflictsOn(
        addon,
        bp('overlapping-castle-wall', Pieces.castleWallStraight, at(1, 0), 1),
      ),
    ).toEqual(['addon', 'overlapping-castle-wall'])
    expect(
      conflictsOn(
        bp('overlapping-castle-wall', Pieces.castleWallStraight, at(1, 0), 1),
        addon,
      ),
    ).toEqual(['addon', 'overlapping-castle-wall'])
  })
})

describe('the same rule in previews and smart placement', () => {
  const walled: Board = place({
    board: floor,
    pieceID: Pieces.fortifiedWall,
    at: O,
    altitude: 1,
    uid: 'wall',
  }).board
  const pointerAt = (coords: CubeCoordinate) => {
    const hex = hexAt(walled, coords, 1)
    if (!hex) throw new Error('no floor hex')
    return hex
  }

  it('previews a Fortified Wall on the table and over a Void Marker', () => {
    const bareTable = makeTable()
    const tableHex = hexAt(bareTable, O, 0)
    if (!tableHex) throw new Error('test setup: no table hex')
    const onTable = getPlacementPreviewState(
      piecesSoFar[Pieces.fortifiedWall],
      tableHex,
      0,
      bareTable,
    )
    expect(onTable.evaluation.status).toBe('ok')

    const voidMarker = place({
      board: bareTable,
      pieceID: Pieces.voidMarker,
      at: O,
      altitude: 0,
      uid: 'void-marker',
    }).board
    const overVoid = getPlacementPreviewState(
      piecesSoFar[Pieces.fortifiedWall],
      tableHex,
      0,
      voidMarker,
    )
    expect(overVoid.evaluation.status).toBe('ok')
  })

  it('hovering a Fortified Wall beside a wall that shares no cell shows ok', () => {
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.fortifiedWall],
      pointerAt(SE),
      0,
      walled,
    )
    expect(preview.evaluation.status).toBe('ok')
  })

  it('hovering a Fortified Wall that shares an edge shows conflict', () => {
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.fortifiedWall],
      pointerAt(WEST2),
      0,
      walled,
    )
    expect(preview.evaluation.status).toBe('conflict')
    expect(preview.evaluation.displacedUIDs).toEqual(['wall'])
  })

  it('hovering land or a cannon next to the wall edge', () => {
    expect(
      getPlacementPreviewState(piecesSoFar.g1, pointerAt(SE), 0, walled)
        .evaluation.status,
    ).toBe('conflict')
    expect(
      getPlacementPreviewState(piecesSoFar.cn, pointerAt(SE), 0, walled)
        .evaluation.status,
    ).toBe('ok')
  })

  it('smart placement does not settle on a level that shares a wall cell', () => {
    // A g2 from SE (borders the wall) to SE+east (does not), over a raised
    // g1 on SE+east: level 2 is clean by hexes alone, but at SE it would
    // stand in the wall's edges.
    const raised = place({
      board: walled,
      pieceID: 'g1',
      at: at(1, 1),
      altitude: 1,
      uid: 'raised',
    }).board
    const altitude = (boardPieces: Board['boardPieces']) =>
      getSmartPlacementAltitude({
        boardHexes: raised.boardHexes,
        boardPieces,
        piece: piecesSoFar.g2,
        pieceCoords: SE,
        altitude: 1,
        rotation: 0,
      })
    expect(altitude([])).toBe(2)
    // No level is clean: it keeps the hovered level, as it always does then.
    expect(altitude(raised.boardPieces)).toBe(1)
  })

  it('smart placement offers land the Fortified Wall top level', () => {
    const topHex = Object.values(walled.boardHexes).find(
      (hex) => hex.boardPieceUID === 'wall' && hex.altitude === 8,
    )
    if (!topHex) throw new Error('test setup: no Fortified Wall top hex')
    const resolveAt = (altitude: number) =>
      getSmartPlacementAltitude({
        boardHexes: walled.boardHexes,
        boardPieces: walled.boardPieces,
        piece: piecesSoFar.g1,
        pieceCoords: topHex,
        altitude,
        rotation: 0,
      })

    expect(resolveAt(8)).toBe(8)
    expect(resolveAt(7)).toBe(8)
    const placed = place({
      board: walled,
      pieceID: Pieces.grass1,
      at: topHex,
      altitude: resolveAt(8),
      uid: 'land-on-wall',
    })
    expect(placed.error).toBeUndefined()
  })
})

describe('replay', () => {
  it("removing a piece that held a wall's origin hex gives the hex back, as a fresh replay does", () => {
    let board: Board = floor
    board = place({
      board,
      pieceID: Pieces.fortifiedWall,
      at: O,
      altitude: 1,
      uid: 'wall',
      permissive: true,
    }).board
    const wallOrigin = hexAt(board, O, 2)
    expect(wallOrigin).toMatchObject({
      boardPieceUID: 'wall',
      isObstacleOrigin: true,
    })
    board = place({
      board,
      pieceID: Pieces.cannon,
      at: O,
      altitude: 1,
      uid: 'cannon',
      permissive: true,
    }).board
    expect(hexAt(board, O, 2)?.boardPieceUID).toBe('cannon')

    board = remove(board, 'cannon').board
    expect(hexAt(board, O, 2)).toEqual(wallOrigin)
    const replayed = rebuildBoardStateFromPieces(
      board.boardPieces,
      makeTable().boardHexes,
    )
    expect(board.boardHexes).toEqual(replayed.boardHexes)
  })

  it('a fresh replay of a board with walls gives the same boardHexes as placing one at a time', () => {
    const pieces = [
      ...floorPieces,
      bp('wall', Pieces.fortifiedWall, O),
      bp('beside', Pieces.fortifiedWall, SE),
      bp('cannon', 'cn', at(1, 1)),
      bp('ruin', Pieces.ruins3, at(-3, 4), 1, 2),
      bp('land', 'g1', at(-2, 0)),
    ]
    let board: Board = { boardHexes: makeTable().boardHexes, boardPieces: [] }
    for (const piece of pieces) {
      board = place({
        board,
        pieceID: piece.inventoryID,
        at: piece.pieceCoords,
        altitude: piece.altitude,
        rotation: piece.rotation,
        uid: piece.uid,
        permissive: true,
      }).board
    }
    const replayed = rebuildBoardStateFromPieces(pieces, makeTable().boardHexes)
    expect(replayed.boardHexes).toEqual(board.boardHexes)
    expect(replayed.conflictedPieceUIDs).toEqual([])
  })
})

it('reports contacts for overlapping wall, Laur, ship, and whole-hex footprints', () => {
  const cases = [
    [
      bp('wall-a', Pieces.fortifiedWall, O),
      bp('wall-b', Pieces.fortifiedWall, O),
    ],
    [
      bp('addon', Pieces.laurWallLong, O, 1, 0.5),
      bp('wall', Pieces.fortifiedWall, at(1, 0), 1),
    ],
    [
      bp('ship', Pieces.shipWall, O),
      bp('short-addon', Pieces.laurWallShort, O),
    ],
    [bp('rock', Pieces.rock1, O), bp('grass', Pieces.grass1, O)],
  ]
  for (const pieces of cases)
    expect(replayWithConflictContacts(pieces).conflictedPieceUIDs).toHaveLength(
      2,
    )
})

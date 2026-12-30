import { describe, expect, it } from 'vitest'
import { ROAD_WALL_INTERLOCK_OFFSETS } from '../data/attachedPieceSupport'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { getUnsupportedReasonText } from '../data/supportReasonText'
import { evaluatePlacement, evaluatePlacementPlan } from '../data/placement'
import {
  getMostImportantPlacementPreviewProblem,
  getPlacementPreviewProblem,
  getPlacementPreviewState,
} from '../data/placementPreview'
import type { PlacementPolicy, PlacementStatus } from '../data/placement'
import type { BoardHex, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { getPlacementPreviewStyle } from '../world/placementPreviewStyle'
import {
  type Board,
  cloneBoard,
  hexAt,
  makeTable,
  place,
  withGrassFloor,
} from './helpers/board'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { hexUtilsAdd, hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import { makeRectangleScenario } from '../utils/map-gen'

const table = withGrassFloor(makeTable(9))
const center = table.center
const attachedSupportTable = (() => {
  let board: Board = withGrassFloor(makeTable(9))
  for (const base of [...board.boardPieces]) {
    if (base.inventoryID !== Pieces.grass1) continue
    board = place({
      board,
      pieceID: Pieces.grass1,
      at: base.pieceCoords,
      altitude: 1,
      permissive: true,
    }).board
  }
  return board
})()

/** The floor, one level higher in the 5 hexes a road wall holds on to. */
const roadWallLedge = (rotation: number) => {
  let board: Board = withGrassFloor(makeTable(9))
  for (const offset of ROAD_WALL_INTERLOCK_OFFSETS) {
    board = place({
      board,
      pieceID: Pieces.grass1,
      at: hexUtilsAdd(center, hexUtilsRotateAroundOrigin_000(offset, rotation)),
      altitude: 1,
      permissive: true,
    }).board
  }
  return board
}

function requiredHex(
  board: Board,
  coords: CubeCoordinate,
  altitude: number,
): BoardHex {
  const hex = hexAt(board, coords, altitude)
  if (!hex) throw new Error(`missing hex at ${JSON.stringify(coords)}`)
  return hex
}

function preview(
  board: Board,
  pieceID: string,
  pointerHex?: BoardHex,
  rotation = 0,
  policy?: PlacementPolicy,
) {
  const piece = piecesSoFar[pieceID]
  if (!piece) throw new Error(`missing piece ${pieceID}`)
  return getPlacementPreviewState(
    piece,
    pointerHex ?? requiredHex(board, center, 1),
    rotation,
    board,
    undefined,
    true,
    policy,
  )
}

describe('placement preview state', () => {
  it('says that an identical piece is already there', () => {
    expect(
      getPlacementPreviewProblem('blocked', 'duplicatePiece', false),
    ).toEqual({ kind: 'refused', text: 'An identical piece is already there' })
  })

  it.each([undefined, { mode: 'exact' as const, displayedLevel: 1 }])(
    'previews on empty infinite table like on a fixed table (%o)',
    (policy) => {
      const coords = { q: -40, r: 7, s: 33 }
      const infinite = {
        boardHexes: {},
        boardPieces: [],
        hexMap: { shape: 'infinite' as const },
      }
      const onTable = (
        board: typeof infinite | Omit<typeof infinite, 'hexMap'>,
      ) =>
        getPlacementPreviewState(
          piecesSoFar[Pieces.grass3],
          createEmptyBoardHex(coords),
          2,
          board,
          undefined,
          true,
          policy,
        )
      const state = onTable(infinite)
      expect(state.evaluation.status).toBe('ok')
      expect(state.unsupported).toBe(false)
      expect(state.evaluation.footprintHexes).toHaveLength(3)
      // Without the infinite shape there is no table there.
      const { hexMap: _shape, ...fixed } = infinite
      expect(onTable(fixed).evaluation.reason).toBe('offMap')
    },
  )

  it.each(
    [
      Pieces.ladder,
      Pieces.ropeLadder,
      Pieces.battlement,
      Pieces.roadWall,
    ].flatMap((pieceID) =>
      Array.from({ length: 6 }, (_, rotation) => [pieceID, rotation] as const),
    ),
  )('%s rotation %s matches placed support and reason', (pieceID, rotation) => {
    const empty = makeTable(9)
    const pointerHex = requiredHex(empty, center, 0)
    const unsupportedPreview = preview(empty, pieceID, pointerHex, rotation)
    if ('blocked' in unsupportedPreview.resolution) {
      throw new Error(`${pieceID} was unexpectedly blocked`)
    }
    const unsupportedPlaced = place({
      board: cloneBoard(empty),
      pieceID,
      at: unsupportedPreview.resolution.coords,
      altitude: unsupportedPreview.resolution.altitude,
      rotation: unsupportedPreview.resolution.rotation,
      uid: 'preview',
      permissive: true,
    }).board
    const unsupportedUIDs = new Set(getUnsupportedPieceUIDs(unsupportedPlaced))
    const unsupportedPiece = unsupportedPlaced.boardPieces.find(
      ({ uid }) => uid === 'preview',
    )
    if (!unsupportedPiece) throw new Error('Missing placed preview piece')
    expect(unsupportedPreview.unsupported).toBe(true)
    expect(unsupportedPreview.unsupported).toBe(unsupportedUIDs.has('preview'))
    expect(unsupportedPreview.unsupportedReason).toBe(
      getUnsupportedReasonText(
        unsupportedPlaced,
        unsupportedPiece,
        unsupportedUIDs,
      ),
    )

    // A road wall stands beside a ledge; the others hang on it.
    const supported =
      pieceID === Pieces.roadWall
        ? roadWallLedge(rotation)
        : attachedSupportTable
    const supportedPreview = preview(
      supported,
      pieceID,
      requiredHex(supported, center, 1),
      rotation,
    )
    if ('blocked' in supportedPreview.resolution) {
      throw new Error(`${pieceID} was unexpectedly blocked`)
    }
    const supportedPlaced = place({
      board: cloneBoard(supported),
      pieceID,
      at: supportedPreview.resolution.coords,
      altitude: supportedPreview.resolution.altitude,
      rotation: supportedPreview.resolution.rotation,
      uid: 'preview',
      permissive: true,
    }).board
    expect(supportedPreview.unsupported).toBe(false)
    expect(supportedPreview.unsupported).toBe(
      getUnsupportedPieceUIDs(supportedPlaced).includes('preview'),
    )

    const footprint = supportedPreview.evaluation.footprintHexes[0]
    if (!footprint) throw new Error('Missing attached-piece footprint')
    const conflictBoard = place({
      board: cloneBoard(supported),
      permissive: true,
      // On top of a tree, a road wall would be lifted over it, like any piece
      // that stands. Land one level higher beside it is always in its way.
      ...(pieceID === Pieces.roadWall
        ? {
            pieceID: Pieces.grass1,
            at: hexUtilsAdd(
              center,
              hexUtilsRotateAroundOrigin_000(
                ROAD_WALL_INTERLOCK_OFFSETS[1],
                rotation,
              ),
            ),
            altitude: 2,
          }
        : { pieceID: 'tr10', at: footprint, altitude: footprint.altitude }),
    }).board
    const conflictedPreview = preview(
      conflictBoard,
      pieceID,
      requiredHex(conflictBoard, center, 1),
      rotation,
    )
    expect(conflictedPreview.evaluation.status).toBe('conflict')
    if ('blocked' in conflictedPreview.resolution) {
      throw new Error(`${pieceID} was unexpectedly blocked`)
    }
    const conflictedPlaced = place({
      board: conflictBoard,
      pieceID,
      at: conflictedPreview.resolution.coords,
      altitude: conflictedPreview.resolution.altitude,
      rotation: conflictedPreview.resolution.rotation,
      uid: 'preview',
      permissive: true,
    }).board
    expect(computeConflictedPieceUIDs(conflictedPlaced.boardPieces)).toContain(
      'preview',
    )
  })

  it.each(
    [Pieces.ladder, Pieces.battlement, Pieces.roadWall].flatMap((pieceID) =>
      Array.from({ length: 6 }, (_, rotation) => [pieceID, rotation] as const),
    ),
  )(
    '%s rotation %s matches placed support and reason at an exact level',
    (pieceID, rotation) => {
      const exactPolicy = { mode: 'exact' as const, displayedLevel: 2 }
      const scenarios = [
        {
          board: makeTable(9),
          supported: false,
        },
        {
          board: attachedSupportTable,
          supported: true,
        },
      ]

      for (const { board, supported } of scenarios) {
        const pointerHex = requiredHex(board, center, 0)
        const exactPreview = preview(
          board,
          pieceID,
          pointerHex,
          rotation,
          exactPolicy,
        )
        if ('blocked' in exactPreview.resolution) {
          throw new Error(
            `${pieceID} was unexpectedly blocked: ${exactPreview.resolution.blocked}`,
          )
        }
        const placed = place({
          board: cloneBoard(board),
          pieceID,
          at: exactPreview.resolution.coords,
          altitude: exactPreview.resolution.altitude,
          rotation: exactPreview.resolution.rotation,
          uid: 'preview',
          permissive: true,
        }).board
        const unsupportedUIDs = new Set(getUnsupportedPieceUIDs(placed))
        const previewPiece = placed.boardPieces.find(
          ({ uid }) => uid === 'preview',
        )
        if (!previewPiece) throw new Error('Missing placed preview piece')
        expect(exactPreview.unsupported).toBe(!supported)
        expect(exactPreview.unsupported).toBe(unsupportedUIDs.has('preview'))
        expect(exactPreview.unsupportedReason).toBe(
          exactPreview.unsupported
            ? getUnsupportedReasonText(placed, previewPiece, unsupportedUIDs)
            : undefined,
        )
      }
    },
  )

  it('explains refusals and conflicts, but stays quiet for a clear preview', () => {
    expect(getPlacementPreviewProblem('blocked', 'offMap', false)).toEqual({
      kind: 'refused',
      text: 'That piece would hang off the edge of the map.',
    })
    expect(
      getPlacementPreviewProblem(
        'conflict',
        'Overlaps other pieces',
        true,
        'No land beside the ladder to hold it',
      ),
    ).toEqual({
      kind: 'conflicted',
      text: 'Conflicted: Overlaps other pieces',
    })
    expect(
      getPlacementPreviewProblem(
        'ok',
        undefined,
        true,
        'No land beside the ladder to hold it',
      ),
    ).toEqual({
      kind: 'unsupported',
      text: 'Unsupported: No land beside the ladder to hold it',
    })
    expect(getPlacementPreviewProblem('ok', undefined, false)).toBeNull()
    expect(
      getPlacementPreviewProblem(
        'blocked',
        'landTileNotOnHex',
        false,
        undefined,
        'exact',
      ),
    ).toEqual({
      kind: 'refused',
      text: 'This piece cannot be placed on that surface.',
    })
  })

  it('chooses a refused or conflicted problem before unsupported group members', () => {
    const unsupported = {
      status: 'ok' as const,
      reason: null,
      unsupported: true,
      unsupportedReason: 'Nothing under it',
    }
    const conflicted = {
      status: 'conflict' as const,
      reason: 'Overlaps other pieces',
      unsupported: false,
    }
    const refused = {
      status: 'blocked' as const,
      reason: 'offMap',
      unsupported: false,
    }

    expect(
      getMostImportantPlacementPreviewProblem([unsupported, conflicted]),
    ).toMatchObject({
      diagnostic: conflicted,
      problem: {
        kind: 'conflicted',
        text: 'Conflicted: Overlaps other pieces',
      },
    })
    expect(
      getMostImportantPlacementPreviewProblem([
        unsupported,
        conflicted,
        refused,
      ]),
    ).toMatchObject({
      diagnostic: refused,
      problem: {
        kind: 'refused',
        text: 'That piece would hang off the edge of the map.',
      },
    })
  })

  it('previews the Hive at its built-in-base altitude', () => {
    let fixture: Board = makeRectangleScenario({
      width: 6,
      length: 6,
      mapName: 'e2e-fixture-map',
    })
    for (const [pieceID, coords, altitude] of [
      [Pieces.grass1, { q: 0, r: 2, s: -2 }, 0],
      [Pieces.grass1, { q: 1, r: 2, s: -3 }, 0],
      [Pieces.grass1, { q: 2, r: 2, s: -4 }, 0],
      [Pieces.sand1, { q: 1, r: 3, s: -4 }, 0],
      [Pieces.rock1, { q: 1, r: 2, s: -3 }, 1],
    ] as const) {
      fixture = place({
        board: fixture,
        pieceID,
        at: coords,
        altitude,
        permissive: true,
      }).board
    }

    const pointerHex = requiredHex(fixture, { q: 1, r: 0, s: -1 }, 0)
    const state = preview(fixture, Pieces.hive, pointerHex)

    expect(state).toMatchObject({
      resolution: {
        coords: { q: 1, r: 0, s: -1 },
        altitude: 0,
        rotation: 0,
      },
      evaluation: { status: 'ok' },
    })
    expect(state.automaticBases).toBeUndefined()
  })

  it('reports a free land placement as ok', () => {
    const emptyTable = makeTable(9)
    expect(
      preview(emptyTable, 'g1', requiredHex(emptyTable, center, 0)).evaluation
        .status,
    ).toBe('ok')
  })

  it.each(Array.from({ length: 6 }, (_, rotation) => rotation))(
    'previews the base and ruin together at rotation %s',
    (rotation) => {
      const state = preview(table, Pieces.marvel, undefined, rotation)

      expect(state).toMatchObject({
        resolution: {
          coords: center,
          altitude: 2,
          rotation,
        },
        automaticBases: [
          {
            coords: center,
            altitude: 1,
            rotation,
          },
        ],
        evaluation: {
          status: 'ok',
          footprintHexes: expect.arrayContaining([
            expect.objectContaining({ altitude: 1 }),
            expect.objectContaining({ altitude: 2 }),
          ]),
        },
      })
      expect(state.evaluation.footprintHexes).toHaveLength(12)
    },
  )

  it('previews a Rock Outcrop 3 at its built-in-base altitude', () => {
    const state = preview(table, Pieces.outcrop3, undefined, 2)

    expect(state.automaticBases).toBeUndefined()
    expect(state.resolution).toMatchObject({ altitude: 1 })
    expect(state.evaluation).toMatchObject({
      status: 'ok',
    })
    expect(state.evaluation.footprintHexes).toHaveLength(3)
  })

  it('uses the classic Shadow-3 base for Rock Outcrop 3 on classic-only maps', () => {
    const hex = requiredHex(table, center, 1)
    const state = getPlacementPreviewState(
      piecesSoFar[Pieces.outcrop3],
      hex,
      0,
      { ...table, setsUsed: ['S'] },
    )

    expect(state.automaticBases).toBeUndefined()
    expect(state.resolution).toMatchObject({ altitude: 1 })
  })

  it('blocks a Marvel Ruin when its Concrete-6 base is not placeable', () => {
    // Water under all of the base; one hex off it would hold the base up.
    let waterBoard: ReturnType<typeof place>['board'] = cloneBoard(table)
    for (const at of getPieceTemplateCoords({
      clickedHex: center,
      rotation: 3,
      template: piecesSoFar[Pieces.concrete6].template,
      isVsTile: false,
    }))
      waterBoard = place({
        board: waterBoard,
        pieceID: Pieces.water1,
        at,
        altitude: 1,
      }).board
    const waterCap = requiredHex(waterBoard, center, 2)

    expect(preview(waterBoard, Pieces.marvel, waterCap, 3)).toMatchObject({
      resolution: { blocked: 'landTileNotOnHex' },
      evaluation: { status: 'blocked', reason: 'landTileNotOnHex' },
    })
  })

  it('carries a Concrete-6 conflict into the combined preview', () => {
    const tree = place({
      board: cloneBoard(table),
      pieceID: 'tr10',
      at: center,
      altitude: 1,
      uid: 'tree',
      permissive: true,
    }).board
    const automaticBase = {
      piece: piecesSoFar[Pieces.concrete6],
      coords: center,
      altitude: 1,
      rotation: 0,
      rule: 'land' as const,
    }
    const plan = {
      automaticBases: [automaticBase],
      resolution: {
        piece: piecesSoFar[Pieces.marvel],
        coords: center,
        altitude: 2,
        rotation: 0,
        rule: 'default' as const,
      },
    }
    const baseAlone = evaluatePlacement(tree, automaticBase)

    expect(baseAlone.status).toBe('conflict')
    expect(evaluatePlacementPlan(tree, plan).status).toBe(baseAlone.status)
  })

  it('reports an overlap as conflict', () => {
    const tree = place({
      board: cloneBoard(table),
      pieceID: 'tr10',
      at: center,
      altitude: 1,
      uid: 'tree',
      permissive: true,
    }).board
    expect(preview(tree, 'rs2').evaluation.status).toBe('conflict')
  })

  it('reports a Laur add-on on grass as unsupported without a conflict', () => {
    expect(preview(table, 'lws')).toMatchObject({
      evaluation: { status: 'ok' },
      unsupported: true,
    })
  })

  it('reports a Laur add-on supported by matching pillars at both ends', () => {
    const supportedBoard = place({
      board: place({
        board: cloneBoard(table),
        pieceID: 'lwp',
        at: center,
        altitude: 1,
        uid: 'anchor-pillar',
        permissive: true,
      }).board,
      pieceID: 'lwp',
      at: { q: center.q + 1, r: center.r, s: center.s - 1 },
      altitude: 1,
      uid: 'far-pillar',
      permissive: true,
    }).board
    expect(preview(supportedBoard, 'lws')).toMatchObject({
      evaluation: { status: 'ok' },
      unsupported: false,
    })
  })

  it('shows a same-edge Laur add-on preview as a conflict', () => {
    const existing = place({
      board: cloneBoard(table),
      pieceID: 'lws',
      at: center,
      altitude: 1,
      rotation: 0,
      uid: 'existing-addon',
      permissive: true,
    }).board
    expect(preview(existing, 'lws2')).toMatchObject({
      evaluation: { status: 'conflict' },
      unsupported: true,
    })
  })

  it('blocks a duplicate same-edge Laur add-on preview', () => {
    const existing = place({
      board: cloneBoard(table),
      pieceID: 'lws',
      at: center,
      altitude: 1,
      rotation: 0,
      uid: 'existing-addon',
      permissive: true,
    }).board
    const result = preview(existing, 'lws')
    expect(result.evaluation.status).toBe('blocked')
    expect(result.evaluation.reason).toContain('duplicatePiece')
    expect(result.unsupported).toBe(true)
  })

  it('reports an arch on a castle wall top as blocked', () => {
    const wall = place({
      board: cloneBoard(table),
      pieceID: 'cws',
      at: center,
      altitude: 1,
      uid: 'wall',
      permissive: true,
    }).board
    const top = requiredHex(wall, center, 2)
    expect(preview(wall, 'ca', top).evaluation).toMatchObject({
      status: 'blocked',
      reason: 'castleArchNeedsLand',
      footprintHexes: [],
    })
  })

  it('reports an off-map footprint as blocked and includes its hexes', () => {
    const corner = { q: 0, r: 0, s: 0 }
    const state = preview(table, 'g24', requiredHex(table, corner, 1))
    expect(state.evaluation).toMatchObject({
      status: 'blocked',
      reason: 'offMap',
    })
    expect(state.evaluation.footprintHexes).toHaveLength(24)
  })

  it('reports a castle wall on an arch top as ok', () => {
    const arch = place({
      board: cloneBoard(table),
      pieceID: 'ca',
      at: center,
      altitude: 1,
      uid: 'arch',
      permissive: true,
    }).board
    expect(
      preview(arch, 'cws', requiredHex(arch, center, 2)).evaluation.status,
    ).toBe('ok')
  })

  it('does not mutate the board', () => {
    const before = cloneBoard(table)
    preview(table, 'g7')
    preview(table, 'lws')
    preview(table, 'g24', requiredHex(table, { q: 0, r: 0, s: 0 }, 1))
    expect(table).toEqual(before)

    const overlappingTree = place({
      board: cloneBoard(table),
      pieceID: 'tr10',
      at: center,
      altitude: 1,
      uid: 'tree',
      permissive: true,
    }).board
    const treeBefore = cloneBoard(overlappingTree)
    preview(overlappingTree, 'tr10')
    expect(overlappingTree).toEqual(treeBefore)
  })
})

describe('placement preview styles', () => {
  it('distinguishes ready, conflicting, blocked and unsupported footprints', () => {
    const statuses: PlacementStatus[] = ['ok', 'conflict', 'blocked']
    const styles = statuses.map((status) => getPlacementPreviewStyle(status))
    styles.push(getPlacementPreviewStyle('ok', true))
    expect(
      new Set(styles.map(({ color, pattern }) => `${color}:${pattern}`)).size,
    ).toBe(4)
    expect(getPlacementPreviewStyle('ok', true)).toMatchObject({
      color: '--warning',
      pattern: 'dashed',
    })
    expect(getPlacementPreviewStyle('conflict', true)).toMatchObject({
      color: '--destructive',
      pattern: 'solid',
    })
  })
})

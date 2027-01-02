import { afterEach, describe, expect, it } from 'vitest'
import { addPiece } from '../data/addPiece'
import { buildupJsonFileMap } from '../data/buildupMap'
import { decideDrop, evaluateDragTarget } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import {
  getPlacementPolicy,
  resolvePlacement,
  resolvePlacementPlan,
} from '../data/placement'
import {
  getDisplayedLevelAtPlacement,
  getPieceDisplayedLevel,
  getPlacementAltitudeForDisplayedLevel,
} from '../data/placementLevels'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getPlacementPreviewState } from '../data/placementPreview'
import { getMarkerTargetAltitude } from '../data/overlayLevels'
import { isPlacedPieceVisibleAtLevel } from '../data/startZoneVisibility'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import useBoundStore from '../store/store'
import { type CubeCoordinate, HexTerrain, Pieces } from '../types'
import { type Board, hexAt, makeTable, place } from './helpers/board'

const exact = (displayedLevel: number) => ({
  mode: 'exact' as const,
  displayedLevel,
})

function required<T>(value: T | null | undefined): T {
  if (value == null) throw new Error('Expected fixture value')
  return value
}

describe("Bird's eye placement policy", () => {
  it('selects exact only for Bird’s eye and keeps smart placement unchanged', () => {
    const table = makeTable(9)
    const { center } = table
    const board = place({
      board: table,
      pieceID: Pieces.rock1,
      at: center,
      altitude: 0,
    }).board
    const hit = required(hexAt(board, center, 1))
    const piece = piecesSoFar[Pieces.grass1]
    expect(getPlacementPolicy('free', 1)).toEqual({ mode: 'smart' })
    expect(getPlacementPolicy('birdsEye', 1)).toEqual(exact(1))
    expect(resolvePlacement(piece, hit, 0, board)).toMatchObject({
      altitude: 1,
    })
    const preview = getPlacementPreviewState(
      piece,
      hit,
      0,
      board,
      undefined,
      true,
      exact(1),
    )
    expect(preview.resolution).toMatchObject({ altitude: 0 })
    expect(preview.evaluation.status).toBe('conflict')
  })

  it('converts whole and half-level fluid surfaces in both directions', () => {
    const table = makeTable(9)
    const at = table.center
    const water = piecesSoFar[Pieces.water1]
    const grass = piecesSoFar[Pieces.grass1]
    const first = place({
      board: table,
      pieceID: water.id,
      at,
      altitude: 0,
      uid: 'water1',
    }).board
    expect(
      getPlacementAltitudeForDisplayedLevel(water, at, 0, 1.5, first),
    ).toBe(1)
    const second = place({
      board: first,
      pieceID: water.id,
      at,
      altitude: 1,
      uid: 'water2',
    }).board
    const bp = required(
      second.boardPieces.find((item) => item.uid === 'water2'),
    )
    expect(getPieceDisplayedLevel(water, bp, second)).toBe(1.5)
    expect(getPlacementAltitudeForDisplayedLevel(grass, at, 0, 2, second)).toBe(
      1.5,
    )
    expect(
      getPlacementAltitudeForDisplayedLevel(water, at, 0, 1.25, second),
    ).toBeNull()
  })

  it('recovers a displaced fluid surface from canonical replay', () => {
    const table = makeTable(9)
    const at = table.center
    let board = place({
      board: table,
      pieceID: Pieces.water1,
      at,
      altitude: 0,
      uid: 'lower',
    }).board
    board = place({
      board,
      pieceID: Pieces.water1,
      at,
      altitude: 1,
      uid: 'upper',
    }).board
    board = place({
      board,
      pieceID: Pieces.grass1,
      at,
      altitude: 0.5,
      uid: 'cover-upper',
      permissive: true,
    }).board
    board = place({
      board,
      pieceID: Pieces.rock1,
      at,
      altitude: 0,
      uid: 'cover-lower',
      permissive: true,
    }).board
    const upper = required(board.boardPieces.find((bp) => bp.uid === 'upper'))
    expect(
      Object.values(board.boardHexes).some(
        (hex) => hex.boardPieceUID === 'upper',
      ),
    ).toBe(false)
    expect(
      getPieceDisplayedLevel(piecesSoFar[Pieces.water1], upper, board),
    ).toBe(1.5)
  })

  it('previews unsupported land amber and commits the same exact altitude', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    const piece = piecesSoFar[Pieces.grass1]
    const preview = getPlacementPreviewState(
      piece,
      hit,
      0,
      board,
      undefined,
      true,
      exact(4),
    )
    expect(preview.resolution).toMatchObject({ altitude: 3 })
    expect(preview.evaluation.status).toBe('ok')
    expect(preview.unsupported).toBe(true)
    if ('blocked' in preview.resolution) throw new Error('unexpected refusal')
    const placed = addPiece({
      piece,
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      pieceCoords: preview.resolution.coords,
      placementAltitude: preview.resolution.altitude,
      rotation: preview.resolution.rotation,
      isVsTile: false,
      uid: 'exact',
      permissive: true,
    })
    expect(placed.surfaceAltitude).toBe(4)
    expect(
      placed.newBoardPieces.find((item) => item.uid === 'exact')?.altitude,
    ).toBe(3)
  })

  it('previews unsupported obstacles as amber without silently lowering them', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.tree10],
      hit,
      0,
      board,
      undefined,
      true,
      exact(4),
    )
    expect(preview.resolution).toMatchObject({ altitude: 3 })
    expect(preview.evaluation.status).toBe('ok')
    expect(preview.unsupported).toBe(true)
    const placed = place({
      board,
      pieceID: Pieces.tree10,
      at: board.center,
      altitude: 3,
      uid: 'tree',
      permissive: true,
    }).board
    expect(getUnsupportedPieceUIDs(placed)).toContain('tree')
  })

  it('shows an obstacle as unsupported when its land support is floating', () => {
    const table = makeTable(9)
    const land = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 2,
      uid: 'floating',
      permissive: true,
    }).board
    const tree = place({
      board: land,
      pieceID: Pieces.tree10,
      at: table.center,
      altitude: 3,
      uid: 'tree',
      permissive: true,
    }).board
    expect(getUnsupportedPieceUIDs(tree)).toEqual(['floating', 'tree'])
  })

  it('refuses fixed mats and unsupported glyphs instead of snapping', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    expect(
      resolvePlacement(piecesSoFar[Pieces.voidMat], hit, 0, board, {
        policy: exact(2),
      }),
    ).toEqual({ blocked: 'exactLevelUnavailable' })
    expect(
      getPlacementPreviewState(
        piecesSoFar[Pieces.glyphPower],
        hit,
        0,
        board,
        undefined,
        true,
        exact(3),
      ).evaluation.status,
    ).toBe('blocked')
    const grass = place({
      board,
      pieceID: Pieces.grass1,
      at: board.center,
      altitude: 0,
    }).board
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.glyphPower],
      hit,
      0,
      grass,
      undefined,
      true,
      exact(2),
    )
    expect(preview.resolution).toMatchObject({ altitude: 1 })
    expect(preview.evaluation.status).not.toBe('blocked')
    expect(piecesSoFar[Pieces.startZone1].terrain).toBe(HexTerrain.startZone)
    expect(
      resolvePlacement(piecesSoFar[Pieces.startZone1], hit, 0, board, {
        policy: exact(3),
      }),
    ).toMatchObject({ altitude: 2 })
  })

  it('puts objective markers one level above their surface and refuses missing support', () => {
    const board = makeTable(9)
    const marker: ObjectiveMarker = {
      uid: 'marker',
      anchor: {
        ...board.center,
        altitude: getMarkerTargetAltitude(
          exact(3),
          0,
          board.center,
          board.boardHexes,
        ),
      },
      size: 1,
      style: 'black',
      content: { kind: 'number', value: 1 },
      rotation: 0,
    }
    const status = getObjectiveMarkerPlacementStatus({
      marker,
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      markers: [],
      mapHexIDs: new Set(Object.keys(board.boardHexes)),
    })

    expect(marker.anchor.altitude).toBe(2)
    expect(status).toMatchObject({ status: 'blocked', reason: 'unsupported' })
    expect(
      getMarkerTargetAltitude({ mode: 'smart' }, 2, board.center, {}),
    ).toBe(2)
  })

  it('shows glyphs and start zones one level above their surface', () => {
    const board = makeTable(9)
    for (const inventoryID of [Pieces.glyphPower, Pieces.startZone1]) {
      const piece = { inventoryID, altitude: 2 }
      expect(isPlacedPieceVisibleAtLevel(piece, 2)).toBe(false)
      expect(isPlacedPieceVisibleAtLevel(piece, 3)).toBe(true)
      expect(
        getPieceDisplayedLevel(
          piecesSoFar[inventoryID],
          { ...piece, uid: 'overlay', rotation: 0, pieceCoords: board.center },
          board,
        ),
      ).toBe(3)
    }
  })

  it('plans automatic seated bases at the requested level, not the hit level', () => {
    const board = makeTable(15)
    const hit = required(hexAt(board, board.center, 0))
    const plan = resolvePlacementPlan(
      piecesSoFar[Pieces.marvel],
      hit,
      0,
      board,
      { policy: exact(4) },
    )
    expect(plan.resolution).toMatchObject({ altitude: 3 })
    expect(plan.automaticBases).toHaveLength(1)
    expect(plan.automaticBases?.[0]).toMatchObject({
      altitude: 2,
      piece: { id: Pieces.concrete6 },
    })
  })

  it('keeps edge and port pieces at the exact requested level', () => {
    const board = makeTable(15)
    const hit = required(hexAt(board, board.center, 0))
    for (const id of [
      Pieces.battlement,
      Pieces.roadWall,
      Pieces.laurWallShort,
    ]) {
      for (let rotation = 0; rotation < 6; rotation++) {
        const piece = piecesSoFar[id]
        const resolution = resolvePlacement(piece, hit, rotation, board, {
          policy: exact(4),
        })
        expect(resolution, `${id}, rotation ${rotation}`).toMatchObject({
          altitude: 3,
        })
        if (id === Pieces.roadWall) {
          expect(resolution).toMatchObject({ coords: board.center })
        }
      }
    }
    expect(
      resolvePlacement(piecesSoFar[Pieces.grass1], hit, 0, board, {
        policy: exact(101),
      }),
    ).toEqual({ blocked: 'exactLevelUnavailable' })
  })

  it('keeps dragged pieces on their original displayed level regardless of the hit', () => {
    const table = makeTable(9)
    const from = table.center
    const to = { q: from.q + 1, r: from.r, s: from.s - 1 }
    let board = place({
      board: table,
      pieceID: Pieces.grass1,
      at: from,
      altitude: 0,
      uid: 'moving',
    }).board
    board = place({
      board,
      pieceID: Pieces.rock1,
      at: to,
      altitude: 0,
      uid: 'target',
    }).board
    const moving = required(board.boardPieces.find((bp) => bp.uid === 'moving'))
    const hit = required(hexAt(board, to, 1))
    const target = evaluateDragTarget(
      board,
      piecesSoFar[Pieces.grass1],
      moving,
      hit,
      { q: 0, r: 0, s: 0 },
      [moving],
      undefined,
      exact(1),
    )
    expect(target.resolution).toMatchObject({ altitude: 0, coords: to })
    expect(target.evaluation.status).toBe('conflict')
    expect(decideDrop(moving.uid, target)).toMatchObject({
      type: 'move',
      newAltitude: 0,
    })
  })

  it('preserves the displayed levels of rigid group drags', () => {
    const table = makeTable(9)
    const from = table.center
    const other = { q: from.q + 1, r: from.r, s: from.s - 1 }
    const to = { q: from.q, r: from.r + 1, s: from.s - 1 }
    let board = place({
      board: table,
      pieceID: Pieces.grass1,
      at: from,
      altitude: 1,
      uid: 'one',
      permissive: true,
    }).board
    board = place({
      board,
      pieceID: Pieces.rock1,
      at: other,
      altitude: 3,
      uid: 'two',
      permissive: true,
    }).board
    const one = required(board.boardPieces.find((bp) => bp.uid === 'one'))
    const two = required(board.boardPieces.find((bp) => bp.uid === 'two'))
    const target = evaluateDragTarget(
      board,
      piecesSoFar[Pieces.grass1],
      one,
      required(hexAt(board, to, 0)),
      { q: 0, r: 0, s: 0 },
      [one, two],
      undefined,
      exact(2),
    )
    expect(target.evaluation.status).not.toBe('blocked')
    expect(
      target.members.map((member) =>
        'blocked' in member.resolution ? null : member.resolution.altitude,
      ),
    ).toEqual([1, 3])
  })

  it('previews and moves the automatically coupled base with a seated obstacle', () => {
    const table = makeTable(15)
    const from = table.center
    const to = { q: from.q + 1, r: from.r, s: from.s - 1 }
    let board = place({
      board: table,
      pieceID: Pieces.concrete6,
      at: from,
      altitude: 0,
      uid: 'base',
      permissive: true,
    }).board
    board = place({
      board,
      pieceID: Pieces.marvel,
      at: from,
      altitude: 1,
      uid: 'ruin',
      permissive: true,
    }).board
    const ruin = required(board.boardPieces.find((bp) => bp.uid === 'ruin'))
    const target = evaluateDragTarget(
      board,
      piecesSoFar[Pieces.marvel],
      ruin,
      required(hexAt(board, to, 0)),
      { q: 0, r: 0, s: 0 },
      [ruin],
      undefined,
      exact(2),
    )
    expect(target.members.map((member) => member.uid)).toEqual(['ruin', 'base'])
    expect(target.evaluation.status).not.toBe('blocked')
    expect(decideDrop('ruin', target)).toMatchObject({
      type: 'move',
      moves: [
        { uid: 'ruin', newAltitude: 1 },
        { uid: 'base', newAltitude: 0 },
      ],
    })
  })
})

describe('exact store commit', () => {
  const original = useBoundStore.getState()
  afterEach(() => {
    useBoundStore.setState(original)
    useBoundStore.temporal.getState().clear()
  })

  it('re-resolves against the live board, preserves the chosen level and undoes/redoes atomically', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 4,
      isOverlayPiecesFollowLand: true,
    })
    useBoundStore.temporal.getState().clear()
    const piece = piecesSoFar[Pieces.grass1]
    const error = useBoundStore.getState().paintTile({
      piece,
      clickedHexCoords: board.center,
      altitude: 0,
      rotation: 0,
      placementPolicy: exact(4),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error).toBeUndefined()
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(3)
    expect(useBoundStore.getState().viewingLevel).toBe(4)
    useBoundStore.temporal.getState().undo()
    expect(useBoundStore.getState().boardPieces).toHaveLength(0)
    useBoundStore.temporal.getState().redo()
    expect(useBoundStore.getState().boardPieces[0].altitude).toBe(3)
    expect(useBoundStore.getState().viewingLevel).toBe(4)
  })

  it('round-trips an exact floating placement without changing its altitude', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    const hexMap = {
      id: 'exact-roundtrip',
      name: 'Exact roundtrip',
      author: '',
      version: 1,
      shape: 'rectangle' as const,
      width: 9,
      length: 9,
    }
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: [],
      hexMap,
      cameraMode: 'birdsEye',
      viewingLevel: 4,
    })
    const error = useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.grass1],
      clickedHexCoords: board.center,
      altitude: 0,
      rotation: 0,
      placementPolicy: exact(4),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error).toBeUndefined()
    const saved = JSON.parse(
      JSON.stringify(useBoundStore.getState().boardPieces),
    )
    const loaded = buildupJsonFileMap(saved, hexMap)
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toMatchObject([
      { inventoryID: Pieces.grass1, altitude: 3 },
    ])
  })

  it('commits and undoes an exact seated obstacle and its automatic base together', () => {
    const board = makeTable(15)
    const hit = required(hexAt(board, board.center, 0))
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 4,
    })
    useBoundStore.temporal.getState().clear()
    const error = useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.marvel],
      clickedHexCoords: board.center,
      altitude: 0,
      rotation: 0,
      placementPolicy: exact(4),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error).toBeUndefined()
    const pieces = useBoundStore.getState().boardPieces
    expect(
      pieces.find((piece) => piece.inventoryID === Pieces.concrete6)?.altitude,
    ).toBe(2)
    expect(
      pieces.find((piece) => piece.inventoryID === Pieces.marvel)?.altitude,
    ).toBe(3)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(1)
    useBoundStore.temporal.getState().undo()
    expect(useBoundStore.getState().boardPieces).toHaveLength(0)
  })

  it('refuses stale viewing levels without making an undo entry', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 5,
    })
    useBoundStore.temporal.getState().clear()
    const error = useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.grass1],
      clickedHexCoords: board.center,
      altitude: 3,
      rotation: 0,
      placementPolicy: exact(4),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error?.message).toContain('viewing level changed')
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('rechecks blocked exact glyph placement before writing', () => {
    const board = makeTable(9)
    const hit = required(hexAt(board, board.center, 0))
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 4,
    })
    useBoundStore.temporal.getState().clear()
    const error = useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.glyphPower],
      clickedHexCoords: board.center,
      altitude: 0,
      rotation: 0,
      placementPolicy: exact(4),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error?.message).toContain('Glyphs need')
    expect(useBoundStore.getState().boardPieces).toHaveLength(0)
    expect(useBoundStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('commits permitted overlaps and records both conflicting piece IDs', () => {
    const table = makeTable(9)
    const board = place({
      board: table,
      pieceID: Pieces.rock1,
      at: table.center,
      altitude: 0,
      uid: 'existing',
    }).board
    const hit = required(hexAt(board, table.center, 1))
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      conflictedPieceUIDs: [],
      cameraMode: 'birdsEye',
      viewingLevel: 1,
    })
    useBoundStore.temporal.getState().clear()
    const error = useBoundStore.getState().paintTile({
      piece: piecesSoFar[Pieces.grass1],
      clickedHexCoords: table.center,
      altitude: 0,
      rotation: 0,
      placementPolicy: exact(1),
      placementRequest: { pointerHex: hit, rotation: 0 },
    })
    expect(error).toBeUndefined()
    const state = useBoundStore.getState()
    expect(state.boardPieces).toHaveLength(2)
    expect(state.conflictedPieceUIDs).toContain('existing')
    expect(state.conflictedPieceUIDs).toContain(state.boardPieces[1].uid)
  })
})

describe('fluid settles half a level', () => {
  const original = useBoundStore.getState()
  afterEach(() => {
    useBoundStore.setState(original)
    useBoundStore.temporal.getState().clear()
  })
  const water = piecesSoFar[Pieces.water1]
  const stack = (board: Board, at: CubeCoordinate, altitude: number) =>
    place({
      board,
      pieceID: Pieces.water1,
      at,
      altitude,
      uid: `water-${altitude}`,
    }).board
  const altitudeFor = (
    board: Board,
    at: CubeCoordinate,
    level: number,
    piece = water,
  ) => getPlacementAltitudeForDisplayedLevel(piece, at, 0, level, board)

  it('drops onto fluid only when the level itself is not possible', () => {
    const table = makeTable(9)
    const at = table.center
    const one = stack(table, at, 0)
    expect(altitudeFor(one, at, 1)).toBe(0)
    expect(altitudeFor(one, at, 2)).toBe(1)
    expect(altitudeFor(one, at, 3)).toBe(2)
    const two = stack(one, at, 1)
    expect(altitudeFor(two, at, 2)).toBe(1.5)
    expect(altitudeFor(two, at, 2.5)).toBe(1.5)
    expect(altitudeFor(two, at, 3)).toBe(2)
  })

  it('never drops solid land', () => {
    const table = makeTable(9)
    const at = table.center
    const two = stack(stack(table, at, 0), at, 1)
    const grass = piecesSoFar[Pieces.grass1]
    expect(altitudeFor(two, at, 2, grass)).toBe(1.5)
    expect(getDisplayedLevelAtPlacement(grass, at, 0, 1.5, two)).toBe(2)
  })

  it('paints at the viewing level without moving it, and undoes', () => {
    const table = makeTable(9)
    const at = table.center
    const board = stack(table, at, 0)
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 2,
    })
    useBoundStore.temporal.getState().clear()
    const paint = () =>
      useBoundStore.getState().paintTile({
        piece: water,
        clickedHexCoords: at,
        altitude: 0,
        rotation: 0,
        placementPolicy: exact(2),
        placementRequest: {
          pointerHex: required(hexAt(board, at, 1)),
          rotation: 0,
        },
      })
    expect(paint()).toBeUndefined()
    expect(paint()).toBeUndefined()
    expect(
      useBoundStore.getState().boardPieces.map((bp) => bp.altitude),
    ).toEqual([0, 1, 1.5])
    expect(useBoundStore.getState().viewingLevel).toBe(2)
    useBoundStore.temporal.getState().undo()
    useBoundStore.temporal.getState().undo()
    expect(useBoundStore.getState().boardPieces).toHaveLength(1)
  })

  it('settles a 3-hex tile over water and empty, not over water and grass', () => {
    const table = makeTable(9)
    const at = table.center
    const piece = piecesSoFar[Pieces.water3]
    const wet = stack(table, at, 0)
    expect(altitudeFor(wet, at, 2, piece)).toBe(1)
    expect(getDisplayedLevelAtPlacement(piece, at, 0, 1, wet)).toBe(1.5)
    const other = required(
      getPieceTemplateCoords({
        clickedHex: at,
        rotation: 0,
        template: piece.template,
        isVsTile: false,
      }).find((hex) => hex.q !== at.q || hex.r !== at.r),
    )
    const mixed = place({
      board: wet,
      pieceID: Pieces.grass1,
      at: other,
      altitude: 0,
    }).board
    expect(altitudeFor(mixed, at, 2, piece)).toBe(1)
    expect(getDisplayedLevelAtPlacement(piece, at, 0, 1, mixed)).toBe(2)
  })

  it('drags a lone fluid tile down onto fluid', () => {
    const table = makeTable(9)
    const at = table.center
    const to = { q: at.q + 2, r: at.r, s: at.s - 2 }
    let board = stack(table, to, 0)
    board = place({ board, pieceID: Pieces.grass1, at, altitude: 0 }).board
    board = place({
      board,
      pieceID: Pieces.water1,
      at,
      altitude: 1,
      uid: 'moving',
    }).board
    const bp = required(board.boardPieces.find((p) => p.uid === 'moving'))
    const target = evaluateDragTarget(
      board,
      water,
      bp,
      required(hexAt(board, to, 1)),
      { q: 0, r: 0, s: 0 },
      [bp],
      undefined,
      exact(2),
    )
    const decision = decideDrop(bp.uid, target)
    if (decision.type !== 'move') throw new Error(decision.reason)
    useBoundStore.setState({
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      cameraMode: 'birdsEye',
      viewingLevel: 2,
    })
    useBoundStore
      .getState()
      .movePieces({ moves: [decision], preserveExactLevels: true })
    expect(
      useBoundStore.getState().boardPieces.find((p) => p.uid === 'moving'),
    ).toMatchObject({ pieceCoords: to, altitude: 1 })
  })
})

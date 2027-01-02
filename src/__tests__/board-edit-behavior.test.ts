import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { rotateSelectedPieces } from '../controls/rotateSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import { createRotationPivot } from '../data/rotationPivot'
import store from '../store/store'
import { Pieces } from '../types'
import {
  redoWithSelectionRestore,
  undoWithSelectionRestore,
} from '../utils/undoWithSelectionRestore'
import {
  type BoardEditTrace,
  captureBoardEditTrace,
  compareBoardEditTraces,
  coords,
  encodeBoardEditTrace,
  loadBoardEditMap,
  savedPiece,
} from './helpers/boardEditBehavior'

const uidSequence = vi.hoisted(() => ({ next: 0 }))
vi.mock('nanoid', () => ({
  nanoid: () => `paint-${String(++uidSequence.next).padStart(4, '0')}`,
}))
vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

beforeEach(() => {
  uidSequence.next = 0
  vi.useFakeTimers()
  store.getState().setIsTouchFirst(false)
  store.getState().setCameraMode('free')
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

const state = store.getState
function paint(inventoryID: string, q: number, r: number, altitude = 0) {
  return state().paintTile({
    piece: piecesSoFar[inventoryID],
    clickedHexCoords: coords(q, r),
    altitude,
    rotation: 0,
  })
}

function row(trace: BoardEditTrace, action: string) {
  const result = trace.find((entry) => entry.action === action)
  if (!result) throw new Error(`Missing trace action ${action}`)
  return result
}

function tileEdits() {
  loadBoardEditMap('tile-edits', [
    savedPiece('pivot-tile', Pieces.grass2, 4, 4),
    savedPiece('group-tile', Pieces.rock1, 4, 6),
  ])
  const trace = captureBoardEditTrace([
    ['Paint one tile', () => paint(Pieces.grass1, 2, 2)],
    ['Reject identical paint', () => paint(Pieces.grass1, 2, 2)],
    [
      'Select the painted tile',
      () => state().setSelectedPieceIDs(['paint-0001']),
    ],
    [
      'Move to its own spot',
      () =>
        state().movePiece({
          uid: 'paint-0001',
          newPieceCoords: coords(2, 2),
        }),
    ],
    [
      'Reject a move to a different displayed level',
      () =>
        state().movePieces({
          moves: [
            { uid: 'paint-0001', newPieceCoords: coords(3, 2), newAltitude: 2 },
          ],
          preserveExactLevels: true,
        }),
    ],
    [
      'Move one tile',
      () =>
        state().movePiece({
          uid: 'paint-0001',
          newPieceCoords: coords(3, 2),
        }),
    ],
    ['Change the viewing level', () => state().toggleViewingLevel(3)],
    [
      'Select the rotation group',
      () => state().setSelectedPieceIDs(['group-tile', 'pivot-tile']),
    ],
    [
      'Set the pivot on a non-origin hex',
      () => {
        const tile = state().boardPieces.find(({ uid }) => uid === 'pivot-tile')
        const hex = Object.values(state().boardHexes).find(
          ({ q, r, boardPieceUID }) =>
            boardPieceUID === 'pivot-tile' && (q !== 4 || r !== 4),
        )
        if (!tile || !hex) throw new Error('Missing pivot tile or second hex')
        state().setRotationPivot(createRotationPivot(tile, hex))
      },
    ],
    ['Rotate the group', () => rotateSelectedPieces(1, { showBlocked: false })],
    ['Undo the rotation', undoWithSelectionRestore],
    ['Undo the single move', undoWithSelectionRestore],
    ['Redo the single move', redoWithSelectionRestore],
    [
      'Erase the painted tile and clear redo',
      () => state().unpaintTile('paint-0001'),
    ],
    ['Attempt redo after the new edit', redoWithSelectionRestore],
    ['Undo the erase', undoWithSelectionRestore],
  ])

  const painted = row(trace, 'Paint one tile')
  expect(painted.current.boardHexes['1~2~2']).toMatchObject({
    boardPieceUID: 'paint-0001',
    isCap: true,
  })
  const duplicate = row(trace, 'Reject identical paint')
  expect(duplicate.result).toEqual({
    message: 'An identical piece is already there',
  })
  for (const name of [
    'Move to its own spot',
    'Reject a move to a different displayed level',
  ]) {
    const rejected = row(trace, name)
    expect(rejected.current.boardPieces).toEqual(painted.current.boardPieces)
    expect(rejected.current.boardHexes).toEqual(painted.current.boardHexes)
    expect(rejected.pastStates).toHaveLength(1)
  }
  expect(
    row(trace, 'Move one tile').current.boardHexes['1~3~2']?.boardPieceUID,
  ).toBe('paint-0001')
  const rotated = row(trace, 'Rotate the group')
  expect(rotated.result).toBe(true)
  expect(rotated.current.boardPieces.map(({ rotation }) => rotation)).toEqual([
    1, 1, 0,
  ])
  expect(rotated.current.rotationPivot).toMatchObject({ uid: 'pivot-tile' })
  expect(rotated.current.viewingLevel).toBe(3)
  const undone = row(trace, 'Undo the single move')
  expect(undone.pastStates).toHaveLength(1)
  expect(undone.futureStates).toHaveLength(2)
  expect(row(trace, 'Redo the single move').futureStates).toHaveLength(1)
  expect(
    row(trace, 'Erase the painted tile and clear redo').futureStates,
  ).toEqual([])
  expect(
    row(trace, 'Attempt redo after the new edit').current.boardPieces,
  ).toHaveLength(2)
  expect(row(trace, 'Undo the erase').current.boardPieces).toHaveLength(3)
  return trace
}

function overlayEdits(followLand: boolean) {
  loadBoardEditMap(
    'overlay-edits',
    [
      savedPiece('glyph-base', Pieces.grass1, 2, 2),
      savedPiece('glyph', Pieces.glyphPower, 2, 2, 1),
      savedPiece('zone-base', Pieces.grass1, 4, 2),
      savedPiece('zone', Pieces.startZone1, 4, 2, 1),
      savedPiece('marker-base', Pieces.grass2, 6, 2),
      savedPiece('marker-mover', Pieces.grass1, 6, 4),
      savedPiece('zone-mover', Pieces.grass1, 5, 4),
    ],
    { followLand },
  )
  const zoneMoves = [
    { uid: 'zone', newPieceCoords: coords(3, 4), newAltitude: 3 },
    { uid: 'zone-mover', newPieceCoords: coords(3, 4) },
  ]
  const trace = captureBoardEditTrace([
    [
      'Add a two-hex marker',
      () =>
        state().addObjectiveMarker({
          uid: 'marker',
          anchor: { ...coords(6, 2), altitude: 1 },
          size: 2,
          rotation: 0,
          style: 'white',
          content: { kind: 'number', value: 7 },
        }),
    ],
    [
      'Select the marker',
      () => state().setSelectedObjectiveMarkerUID('marker'),
    ],
    [
      'Rename the marker',
      () => state().updateObjectiveMarker('marker', { name: 'Hill' }),
    ],
    [
      'Move land away from the glyph',
      () =>
        state().movePiece({
          uid: 'glyph-base',
          newPieceCoords: coords(2, 3),
        }),
    ],
    [
      'Move land away from the start zone',
      () =>
        state().movePiece({
          uid: 'zone-base',
          newPieceCoords: coords(4, 3),
        }),
    ],
    [
      'Move land onto one hex of the marker',
      () =>
        state().movePiece({
          uid: 'marker-mover',
          newPieceCoords: coords(6, 2),
          newAltitude: 1,
        }),
    ],
    [
      'Move an excluded overlay with land',
      () =>
        state().movePieces({
          moves: zoneMoves,
          keepMovedOverlaysAtRequestedLevel: true,
        }),
    ],
    ['Undo the excluded overlay move', undoWithSelectionRestore],
    [
      'Allow the moved overlay to follow land',
      () => state().movePieces({ moves: zoneMoves }),
    ],
    [
      'Move and rotate the marker',
      () =>
        state().moveObjectiveMarker(
          'marker',
          { ...coords(8, 4), altitude: 0 },
          2,
        ),
    ],
    ['Remove the marker', () => state().removeObjectiveMarker('marker')],
    ['Undo the marker removal', undoWithSelectionRestore],
    ['Redo the marker removal', redoWithSelectionRestore],
  ])
  expect(row(trace, 'Add a two-hex marker').result).toBe('marker')
  expect(
    row(trace, 'Rename the marker').current.hexMap.objectiveMarkers?.[0]?.name,
  ).toBe('Hill')
  const altitudeOf = (action: string, uid: string) =>
    row(trace, action).current.boardPieces.find((piece) => piece.uid === uid)
      ?.altitude
  expect(altitudeOf('Move land away from the glyph', 'glyph')).toBe(
    followLand ? 0 : 1,
  )
  expect(altitudeOf('Move land away from the start zone', 'zone')).toBe(
    followLand ? 0 : 1,
  )
  const [footprint] = row(
    trace,
    'Move land onto one hex of the marker',
  ).markerFootprints
  expect(footprint?.footprint.map(({ altitude }) => altitude)).toEqual(
    followLand ? [2, 2] : [1, 1],
  )
  expect(altitudeOf('Move an excluded overlay with land', 'zone')).toBe(3)
  expect(altitudeOf('Allow the moved overlay to follow land', 'zone')).toBe(
    followLand ? 1 : 3,
  )
  expect(
    row(trace, 'Move and rotate the marker').current.hexMap
      .objectiveMarkers?.[0],
  ).toMatchObject({
    anchor: { ...coords(8, 4), altitude: 0 },
    rotation: 2,
  })
  expect(row(trace, 'Redo the marker removal').markerFootprints).toEqual([])
  return trace
}

const mixedSeed = 0x7161e842
function mixedEdits() {
  let seed = mixedSeed
  const random = (bound: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % bound
  }
  const terrain = [Pieces.grass1, Pieces.sand1, Pieces.rock1]
  const background = Array.from({ length: 96 }, (_, index) =>
    savedPiece(
      `terrain-${index}`,
      terrain[random(terrain.length)],
      -8 + (index % 8),
      -6 + Math.floor(index / 8),
    ),
  )
  loadBoardEditMap(
    'mixed-edits',
    [
      ...background,
      savedPiece('contested-grass', Pieces.grass1, 3, 3),
      savedPiece('contested-rock', Pieces.rock1, 3, 3),
      savedPiece('stack-base', Pieces.grass1, 6, 6),
      savedPiece('stack-top', Pieces.rock1, 6, 6, 1),
      savedPiece('fluid-base', Pieces.water1, 2, 9),
      savedPiece('fluid-middle', Pieces.water1, 2, 9, 1),
      savedPiece('fluid-top', Pieces.water1, 2, 9, 1.5),
      savedPiece('laur-pillar-a', Pieces.laurWallSquarePillar, 4, 0),
      savedPiece('laur-pillar-b', Pieces.laurWallSquarePillar, 5, 0),
      savedPiece('laur-short', Pieces.laurWallShort, 4, 0),
      savedPiece('laur-stackable', Pieces.laurWallShortStackable, 5, 0, 0, 3),
      savedPiece('castle-base', Pieces.castleBaseCorner, 14, 6),
      savedPiece('castle-wall', Pieces.castleWallCorner, 14, 6, 1),
      savedPiece('fortified-wall', Pieces.fortifiedWall, 12, 6),
      savedPiece('road-wall', Pieces.roadWall, 9, 2),
      savedPiece('ladder-bottom', Pieces.ladder, 9, 4, 1),
      savedPiece('ladder-top', Pieces.ladder, 9, 4, 2),
      savedPiece('rope-below-table', Pieces.ropeLadder, 12, 1),
    ],
    { shape: 'infinite' },
  )

  const trace = captureBoardEditTrace(
    [
      [
        'Move the winning tile out of a contested hex',
        () =>
          state().movePiece({
            uid: 'contested-rock',
            newPieceCoords: coords(5, 3),
          }),
      ],
      [
        'Select the mixed stack',
        () => state().setSelectedPieceIDs(['stack-top', 'stack-base']),
      ],
      [
        'Move the stack as one edit',
        () =>
          state().movePieces({
            moves: [
              { uid: 'stack-top', newPieceCoords: coords(6, 7) },
              { uid: 'stack-base', newPieceCoords: coords(6, 7) },
            ],
          }),
      ],
      [
        'Move the stack support away',
        () =>
          state().movePiece({
            uid: 'stack-base',
            newPieceCoords: coords(7, 7),
          }),
      ],
      ['Paint a cap on stacked fluids', () => paint(Pieces.sand1, 2, 9, 2)],
      ['Erase the middle fluid', () => state().unpaintTile('fluid-middle')],
      [
        'Move a Laur add-on away from the shared edge',
        () =>
          state().movePiece({
            uid: 'laur-stackable',
            newPieceCoords: coords(6, 0),
          }),
      ],
      [
        'Move a rope ladder up to table clearance',
        () =>
          state().movePiece({
            uid: 'rope-below-table',
            newPieceCoords: coords(12, 1),
            newAltitude: 5,
          }),
      ],
      ['Undo the rope ladder move', undoWithSelectionRestore],
      ['Undo the Laur add-on move', undoWithSelectionRestore],
      ['Redo the Laur add-on move', redoWithSelectionRestore],
      ['Erase the lower ladder', () => state().unpaintTile('ladder-bottom')],
    ],
    [
      'contested-grass',
      'contested-rock',
      'laur-short',
      'laur-stackable',
      'rope-below-table',
    ],
  )

  expect(trace[0]?.current.boardPieces).toHaveLength(114)
  expect(trace[0]?.current.boardHexes['1~3~3']).toMatchObject({
    boardPieceUID: 'contested-rock',
  })
  expect(trace[0]?.current.boardHexes['2~2~9']).toMatchObject({
    boardPieceUID: 'fluid-top',
    isCap: true,
  })
  expect(trace[0]?.contacts[0]?.conflicts[0]?.otherUID).toBe('contested-rock')
  expect(trace[0]?.contacts[2]?.conflicts[0]?.otherUID).toBe('laur-stackable')
  expect(trace[0]?.contacts[4]?.conflicts[0]?.otherUID).toBeNull()
  expect(
    row(trace, 'Move the winning tile out of a contested hex').current
      .boardHexes['1~3~3']?.boardPieceUID,
  ).toBe('contested-grass')
  expect(row(trace, 'Move the stack as one edit').pastStates).toHaveLength(2)
  expect(
    row(trace, 'Move the stack support away').current.unsupportedPieceUIDs,
  ).toContain('stack-top')
  expect(
    row(trace, 'Paint a cap on stacked fluids').current.boardHexes['2~2~9']
      ?.isCap,
  ).toBe(false)
  expect(
    row(trace, 'Move a rope ladder up to table clearance').contacts.find(
      ({ uid }) => uid === 'rope-below-table',
    )?.conflicts,
  ).toEqual([])
  return trace
}

// Full traces captured before replay changes, on 7161e842.
const referenceDir = fileURLToPath(
  new URL('./fixtures/board-edit-behavior/', import.meta.url),
)
const captureDir = process.env.BOARD_EDIT_BEHAVIOR_CAPTURE

type Scenario = [name: string, run: () => BoardEditTrace]
it.each<Scenario>([
  ['tile-edits', tileEdits],
  ['overlays-follow-land', () => overlayEdits(true)],
  ['overlays-fixed-level', () => overlayEdits(false)],
  ['mixed-edits', mixedEdits],
])('matches the reference store trace for %s', (name, run) => {
  const filename = `${name}.json.br`
  const actual = encodeBoardEditTrace(run())
  if (captureDir) {
    mkdirSync(captureDir, { recursive: true })
    writeFileSync(
      join(captureDir, filename),
      brotliCompressSync(actual, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: 6,
          [constants.BROTLI_PARAM_LGWIN]: 24,
        },
      }),
    )
    return
  }
  const file = join(
    process.env.BOARD_EDIT_BEHAVIOR_REFERENCE ?? referenceDir,
    filename,
  )
  const expected = brotliDecompressSync(readFileSync(file)).toString('utf8')
  compareBoardEditTraces(name, JSON.parse(expected), JSON.parse(actual))
})

it('identifies the first changed action and nested history field', () => {
  const expected = [
    { action: 'Load', pastStates: [] },
    {
      action: 'Move',
      pastStates: [{ boardHexes: { '1~3~3': { isCap: true } } }],
    },
    { action: 'Undo', pastStates: [] },
  ]
  const actual = structuredClone(expected)
  actual[1].pastStates[0].boardHexes['1~3~3'].isCap = false
  actual[2].action = 'Redo'
  expect(() => compareBoardEditTraces('diagnostic', expected, actual)).toThrow(
    'diagnostic, action 1 (Move): trace.pastStates[0].boardHexes["1~3~3"].isCap: expected true, received false',
  )
})

import { isDeepStrictEqual } from 'node:util'
import { expect } from 'vitest'
import { buildupJsonFileMap } from '../../data/buildupMap'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from '../../data/objectiveMarkers'
import { getPieceConflicts } from '../../data/rebuildBoardState'
import store from '../../store/store'
import type { BoardPiece, CubeCoordinate, HexMap } from '../../types'

export type BoardEditStep = readonly [action: string, run: () => unknown]

export function loadBoardEditMap(
  id: string,
  boardPieces: BoardPiece[],
  {
    followLand = true,
    shape = 'rectangle',
  }: {
    followLand?: boolean
    shape?: 'rectangle' | 'infinite'
  } = {},
) {
  const hexMap: HexMap = {
    id,
    name: id,
    author: '',
    version: 1,
    shape,
    width: 14,
    length: 12,
  }
  const temporal = store.temporal.getState()
  temporal.pause()
  store.getState().loadMap(buildupJsonFileMap(boardPieces, hexMap), {
    holdAutosave: true,
  })
  store.getState().setSelectedPieceIDs([])
  store.getState().toggleViewingLevel(0)
  store.getState().toggleIsOverlayPiecesFollowLand(followLand)
  temporal.clear()
  temporal.resume()
}

export function coords(q: number, r: number): CubeCoordinate {
  return { q, r, s: -q - r || 0 }
}

export function savedPiece(
  uid: string,
  inventoryID: string,
  q: number,
  r: number,
  altitude = 0,
  rotation = 0,
): BoardPiece {
  return { uid, inventoryID, pieceCoords: coords(q, r), altitude, rotation }
}

export function captureBoardEditTrace(
  steps: BoardEditStep[],
  contactUIDs: string[] = [],
) {
  const retainedSnapshots = new Map<object, { action: string; copy: object }>()
  return [['Load', () => undefined] as const, ...steps].map(([action, run]) => {
    const result = run()
    const state = store.getState()
    const { pastStates, futureStates } = store.temporal.getState()
    const objectiveMarkers: ObjectiveMarker[] =
      state.hexMap.objectiveMarkers ?? []
    const markerFootprints = objectiveMarkers.map((marker) => ({
      uid: marker.uid,
      footprint: getObjectiveMarkerFootprint(marker),
    }))
    const contacts = contactUIDs.map((uid) => ({
      uid,
      conflicts: getPieceConflicts(
        state.boardPieces,
        uid,
        state.isOverlayPiecesFollowLand,
        objectiveMarkers,
      ),
    }))
    const current = {
      hexMap: state.hexMap,
      boardPieces: state.boardPieces,
      boardHexes: state.boardHexes,
      conflictedPieceUIDs: state.conflictedPieceUIDs,
      unsupportedPieceUIDs: state.unsupportedPieceUIDs,
      selectedPieceIDs: state.selectedPieceIDs,
      selectedObjectiveMarkerUID: state.selectedObjectiveMarkerUID,
      rotationPivot: state.rotationPivot,
      viewingLevel: state.viewingLevel,
      followLand: state.isOverlayPiecesFollowLand,
      pendingUndoSelectionRestore: state.pendingUndoSelectionRestore,
      pendingUndoSelectionRestoreStack: state.pendingUndoSelectionRestoreStack,
      pendingRedoSelectionRestoreStack: state.pendingRedoSelectionRestoreStack,
    }

    // Keep the old references as well as their copies. This also checks
    // snapshots discarded by a new edit after undo.
    for (const [snapshot, { action: capturedAt, copy }] of retainedSnapshots) {
      expect(
        isDeepStrictEqual(snapshot, copy),
        `${action} mutated a snapshot from ${capturedAt}`,
      ).toBe(true)
    }
    for (const snapshot of [current, ...pastStates, ...futureStates]) {
      if (!retainedSnapshots.has(snapshot)) {
        retainedSnapshots.set(snapshot, {
          action,
          copy: structuredClone(snapshot),
        })
      }
    }

    return {
      action,
      result,
      current,
      markerFootprints,
      contacts,
      pastStates: pastStates.map(
        ({ symmetryGuide: _symmetryGuide, ...snapshot }) => snapshot,
      ),
      futureStates: futureStates.map(
        ({ symmetryGuide: _symmetryGuide, ...snapshot }) => snapshot,
      ),
    }
  })
}

export type BoardEditTrace = ReturnType<typeof captureBoardEditTrace>

// JSON drops own properties with undefined values unless they are encoded.
export function encodeBoardEditTrace(trace: BoardEditTrace): string {
  return JSON.stringify(trace, (_key, value) =>
    value === undefined ? { $undefined: true } : value,
  )
}

type Fields = Record<string, unknown>

function firstDifference(
  expected: unknown,
  actual: unknown,
  path: string,
): string | undefined {
  if (Object.is(expected, actual)) return
  if (
    expected &&
    actual &&
    typeof expected === 'object' &&
    typeof actual === 'object' &&
    Array.isArray(expected) === Array.isArray(actual)
  ) {
    const expectedFields = expected as Fields
    const actualFields = actual as Fields
    const keys = new Set([
      ...Object.keys(expectedFields),
      ...Object.keys(actualFields),
    ])
    for (const key of keys) {
      const field =
        /^\w+$/.test(key) && !Array.isArray(expected)
          ? `${path}.${key}`
          : `${path}[${Array.isArray(expected) ? key : JSON.stringify(key)}]`
      if (!Object.prototype.hasOwnProperty.call(expectedFields, key))
        return `${field}: unexpected field`
      if (!Object.prototype.hasOwnProperty.call(actualFields, key))
        return `${field}: missing field`
      const difference = firstDifference(
        expectedFields[key],
        actualFields[key],
        field,
      )
      if (difference) return difference
    }
    return
  }
  return `${path}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`
}

export function compareBoardEditTraces(
  scenario: string,
  expected: { action: string }[],
  actual: { action: string }[],
) {
  const length = Math.max(expected.length, actual.length)
  for (let index = 0; index < length; index += 1) {
    const row = actual[index]
    const reference = expected[index]
    const label = `${scenario}, action ${index} (${reference?.action ?? row?.action})`
    if (!reference || !row) {
      throw new Error(
        `${label}: ${reference ? 'missing action' : 'unexpected action'}`,
      )
    }
    if (isDeepStrictEqual(reference, row)) continue
    throw new Error(`${label}: ${firstDifference(reference, row, 'trace')}`)
  }
}

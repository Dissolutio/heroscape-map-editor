import type { ThreeEvent } from '@react-three/fiber'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('notistack', () => ({
  closeSnackbar: vi.fn(),
  enqueueSnackbar: vi.fn(),
}))

import { mapTableHexes } from '../data/fitMapToPieces'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import { type BoardHex, Pieces, SELECT_PEN_MODE } from '../types'
import { makeRectangleScenario } from '../utils/map-gen'
import { createMapClickHandler } from '../world/mapDisplayClickHandler'
import { buildupJsonFileMap } from '../data/buildupMap'

const original = useBoundStore.getState()
afterEach(() => useBoundStore.setState(original))

/** Clicks a 1-hex grass at level 1, in 2D. */
function clickLand(penMode: string, viewingLevel: number) {
  const { hexMap } = makeRectangleScenario({
    mapName: 'Markers',
    width: 6,
    length: 6,
  })
  const board = buildupJsonFileMap(
    [
      {
        uid: 'land',
        inventoryID: Pieces.grass1,
        altitude: 0,
        rotation: 0,
        pieceCoords: { q: 2, r: 2, s: -4 },
      },
    ],
    hexMap,
  )
  useBoundStore.getState().loadMap(board)
  useBoundStore.setState({
    cameraMode: 'birdsEye',
    viewingLevel,
    penMode,
    selectedPieceIDs: [],
    isShowObjectiveMarkers: true,
  })
  const state = useBoundStore.getState()
  const hex = Object.values(state.boardHexes).find(
    (candidate) => candidate.boardPieceUID === 'land',
  ) as BoardHex
  createMapClickHandler({
    ...state,
    objectiveMarkerMapHexIDs: mapTableHexes(state.hexMap),
  })(
    {
      button: 0,
      stopPropagation: () => undefined,
      point: { x: 0, z: 0 },
    } as unknown as ThreeEvent<PointerEvent>,
    hex,
  )
  return useBoundStore.getState()
}

describe('clicking land in 2D', () => {
  it('places an objective marker on it from the level above', () => {
    const state = clickLand(OBJECTIVE_MARKER_PEN_MODE, 2)
    expect(state.hexMap.objectiveMarkers).toHaveLength(1)
    expect(state.hexMap.objectiveMarkers?.[0].anchor).toMatchObject({
      q: 2,
      r: 2,
      altitude: 1,
    })
    expect(state.boardPieces).toHaveLength(1)
  })

  it.each([SELECT_PEN_MODE, OBJECTIVE_MARKER_PEN_MODE])(
    'selects the land on its own level (%s)',
    (penMode) => {
      const state = clickLand(penMode, 1)
      expect(state.selectedPieceIDs).toEqual(['land'])
      expect(state.hexMap.objectiveMarkers ?? []).toEqual([])
    },
  )
})

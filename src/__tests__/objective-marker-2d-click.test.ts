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

/** Clicks a 1-hex grass at level 1, in 2D, with level 1 shown. */
function clickLand(penMode: string) {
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
    viewingLevel: 1,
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
  it('places an objective marker on it in marker mode', () => {
    const state = clickLand(OBJECTIVE_MARKER_PEN_MODE)
    expect(state.hexMap.objectiveMarkers).toHaveLength(1)
    expect(state.hexMap.objectiveMarkers?.[0].anchor).toMatchObject({
      q: 2,
      r: 2,
      altitude: 1,
    })
    expect(state.boardPieces).toHaveLength(1)
  })

  it('still selects the land otherwise', () => {
    const state = clickLand(SELECT_PEN_MODE)
    expect(state.selectedPieceIDs).toEqual(['land'])
    expect(state.hexMap.objectiveMarkers ?? []).toEqual([])
  })
})

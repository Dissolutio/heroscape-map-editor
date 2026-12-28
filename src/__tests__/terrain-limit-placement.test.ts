import { afterEach, describe, expect, it, vi } from 'vitest'

const enqueueSnackbar = vi.hoisted(() => vi.fn())
vi.mock('notistack', () => ({ closeSnackbar: vi.fn(), enqueueSnackbar }))

import { terrainSetsByShortID } from '../data/terrainSets'
import useBoundStore from '../store/store'
import { type BoardHex, Pieces } from '../types'
import { makeRectangleScenario } from '../utils/map-gen'
import { getPiecesLeft } from '../utils/pieceStock'
import { placeFromGesture } from '../world/mapDisplayClickHandler'

const original = useBoundStore.getState()
afterEach(() => {
  useBoundStore.setState(original)
  enqueueSnackbar.mockClear()
})

const WELLSPRING = 'E'
const LIMIT = terrainSetsByShortID[WELLSPRING].inventory[Pieces.grass1] ?? 0

function paintRow(setsUsed: string[], count: number) {
  const scenario = makeRectangleScenario({
    mapName: 'Limits',
    width: 12,
    length: 6,
  })
  useBoundStore
    .getState()
    .loadMap({ ...scenario, hexMap: { ...scenario.hexMap, setsUsed } })
  useBoundStore.setState({
    terrainConstraintSource: 'setsUsed',
    cameraMode: 'birdsEye',
    viewingLevel: 1,
  })
  for (let q = 0; q < count; q++) {
    const hex = useBoundStore.getState().boardHexes[`0~${q}~0`] as BoardHex
    placeFromGesture(Pieces.grass1, 0, hex)
  }
  return useBoundStore.getState().boardPieces.length
}

describe('placing pieces on a map limited to terrain sets', () => {
  it('stops at the number the sets hold, and says so', () => {
    expect(LIMIT).toBe(4)
    expect(paintRow([WELLSPRING], LIMIT)).toBe(LIMIT)
    const limitMessage = expect.objectContaining({
      message: expect.stringContaining('No 1-hex Grass left'),
      preventDuplicate: true,
    })
    expect(enqueueSnackbar).not.toHaveBeenCalledWith(limitMessage)
    expect(getPiecesLeft(useBoundStore.getState(), Pieces.grass1)).toBe(0)

    expect(paintRow([WELLSPRING], LIMIT + 3)).toBe(LIMIT)
    expect(enqueueSnackbar).toHaveBeenCalledWith(limitMessage)
  })

  it('has no limit when the map names no sets', () => {
    expect(paintRow([], LIMIT + 3)).toBe(LIMIT + 3)
    expect(getPiecesLeft(useBoundStore.getState(), Pieces.grass1)).toBe(
      undefined,
    )
  })
})

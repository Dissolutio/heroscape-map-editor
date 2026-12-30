import { createStore } from 'zustand/vanilla'
import { describe, expect, it, vi } from 'vitest'
import type { AppState } from './store'

const { loadTerrainTextureArrays } = vi.hoisted(() => ({
  loadTerrainTextureArrays: vi.fn(),
}))

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))
vi.mock('../world/textures/terrainTextureArrays', () => ({
  loadTerrainTextureArrays,
}))

async function createUISliceStore() {
  vi.resetModules()
  const { default: createUISlice } = await import('./ui-slice')
  return createStore<AppState>()(
    (...args) =>
      ({
        ...createUISlice(...args),
        selectedPieceIDs: ['selected-piece'],
        selectedObjectiveMarkerUID: 'selected-marker',
      }) as AppState,
  )
}

describe('Move pieces switch', () => {
  it('starts on and changes without changing the pen mode', async () => {
    const store = await createUISliceStore()
    const initialMode = store.getState().penMode

    expect(store.getState().isMovePiecesEnabled).toBe(true)
    store.getState().setIsMovePiecesEnabled(false)

    expect(store.getState()).toMatchObject({
      isMovePiecesEnabled: false,
      penMode: initialMode,
      selectedPieceIDs: ['selected-piece'],
      selectedObjectiveMarkerUID: 'selected-marker',
    })
  })
})

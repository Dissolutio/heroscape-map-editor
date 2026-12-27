/**
 * The 3D view skips hexes and pieces that are the same object as before, so a
 * turn has to hand back the unchanged ones.
 */
import { beforeEach, expect, it, vi } from 'vitest'
import { rotateSelectedPieces } from '../controls/rotateSelectedPieces'
import { piecesSoFar } from '../data/pieces'
import store from '../store/store'
import type { BoardHex } from '../types'
import { coords } from './helpers/boardEditBehavior'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const state = store.getState

beforeEach(() => {
  state().setIsTouchFirst(false)
  state().setCameraMode('free')
})

it('keeps the objects a turn did not change', () => {
  store.setState({
    hexMap: { ...state().hexMap, shape: 'infinite' },
    boardPieces: [],
    boardHexes: {},
  })
  for (const q of [0, 6]) {
    state().paintTile({
      piece: piecesSoFar.g3,
      clickedHexCoords: coords(q, 0),
      altitude: 0,
      rotation: 0,
    })
  }
  const [turned, other] = state().boardPieces
  state().setSelectedPieceIDs([turned.uid])
  const before = state()

  expect(rotateSelectedPieces(1)).toBe(true)

  const after = state()
  expect(after.boardPieces.find((p) => p.uid === other.uid)).toBe(other)
  expect(after.boardPieces.find((p) => p.uid === turned.uid)).not.toBe(turned)
  const ownedBy = (hexes: Record<string, BoardHex>, uid: string) =>
    Object.values(hexes).filter((hex) => hex.boardPieceUID === uid)
  const untouched = ownedBy(before.boardHexes, other.uid)
  expect(untouched).toHaveLength(3)
  for (const hex of untouched) expect(after.boardHexes[hex.id]).toBe(hex)
  for (const hex of ownedBy(after.boardHexes, turned.uid)) {
    expect(hex).not.toBe(before.boardHexes[hex.id])
  }
  expect(after.unsupportedPieceUIDs).toBe(before.unsupportedPieceUIDs)
  expect(after.conflictedPieceUIDs).toBe(before.conflictedPieceUIDs)
})

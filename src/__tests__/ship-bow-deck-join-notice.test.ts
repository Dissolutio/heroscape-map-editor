import { describe, expect, it, vi } from 'vitest'
import { piecesSoFar } from '../data/pieces'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { isHexBaseLevelOpen } from '../data/vertical-obstruction-templates'
import { getShipDeckHexes } from '../data/shipDeck'
import {
  SHIP_BOW_DECK_JOIN_MESSAGE,
  subscribeToShipBowDeckJoinNotices,
} from '../hooks/useShipBowDeckJoinNotice'
import type { AppState } from '../store/store'
import useBoundStore from '../store/store'
import type { BoardHexes, BoardPiece, BoardPieces } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { makeTable } from './helpers/board'

const table = makeTable()

function fixtureBoard(join: boolean) {
  const ship: BoardPiece = {
    uid: 'bow',
    inventoryID: Pieces.shipBow,
    altitude: 1,
    rotation: 0,
    pieceCoords: table.center,
  }
  const coords = getPieceTemplateCoords({
    clickedHex: ship.pieceCoords,
    rotation: ship.rotation,
    template: piecesSoFar[Pieces.shipBow].template,
    isVsTile: false,
  })
  const restingHexes = coords.filter(
    (_, index) => !isHexBaseLevelOpen(Pieces.shipBow, index),
  )
  const pieces: BoardPiece[] = [
    ...restingHexes.map(
      (pieceCoords, index): BoardPiece => ({
        uid: `water-${index}`,
        inventoryID: 'w1',
        altitude: 0,
        rotation: 0,
        pieceCoords,
      }),
    ),
    ship,
  ]
  if (join) {
    const deck = getShipDeckHexes(ship).forward
    const shipCoords = new Set(coords.map(({ q, r }) => `${q}~${r}`))
    const outside = Object.values(HEX_DIRECTIONS)
      .map((direction) => hexUtilsAdd(deck, direction))
      .find(({ q, r }) => !shipCoords.has(`${q}~${r}`))
    if (!outside) throw new Error('No outside deck neighbor found')
    pieces.push(
      {
        uid: 'deck-land',
        inventoryID: 'g1',
        altitude: deck.altitude,
        rotation: 0,
        pieceCoords: deck,
      },
      ...Array.from({ length: deck.altitude }, (_, altitude) => ({
        uid: `support-${altitude}`,
        inventoryID: 'g1',
        altitude,
        rotation: 0,
        pieceCoords: outside,
      })),
      {
        uid: 'joined-land',
        inventoryID: 'g1',
        altitude: deck.altitude,
        rotation: 0,
        pieceCoords: outside,
      },
    )
  }
  return rebuildBoardStateFromPieces(pieces, table.boardHexes)
}

type BoardSnapshot = {
  boardPieces: BoardPieces
  boardHexes: BoardHexes
}

function makeStore(initial: BoardSnapshot) {
  let state = { ...initial, mapLoadRevision: 0 }
  const pastStates: BoardSnapshot[] = []
  const futureStates: BoardSnapshot[] = []
  const listeners = new Set<(current: AppState, previous: AppState) => void>()
  const store = {
    getState: () => state,
    subscribe: (listener: (current: AppState, previous: AppState) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    temporal: {
      getState: () => ({ pastStates, futureStates }),
    },
  } as unknown as typeof useBoundStore
  const publish = (next: typeof state) => {
    const previous = state
    state = next
    for (const listener of listeners) {
      listener(state as AppState, previous as AppState)
    }
  }
  return {
    store,
    edit(next: BoardSnapshot) {
      const previous = state
      publish({ ...next, mapLoadRevision: state.mapLoadRevision })
      pastStates.push({
        boardPieces: previous.boardPieces,
        boardHexes: previous.boardHexes,
      })
      futureStates.length = 0
    },
    load(next: BoardSnapshot) {
      publish({
        ...next,
        mapLoadRevision: state.mapLoadRevision + 1,
      })
      pastStates.length = 0
      futureStates.length = 0
    },
    undo() {
      const target = pastStates.pop()
      if (!target) throw new Error('Missing undo state')
      const previous = state
      publish({ ...target, mapLoadRevision: state.mapLoadRevision })
      futureStates.push({
        boardPieces: previous.boardPieces,
        boardHexes: previous.boardHexes,
      })
    },
    redo() {
      const target = futureStates.pop()
      if (!target) throw new Error('Missing redo state')
      const previous = state
      publish({ ...target, mapLoadRevision: state.mapLoadRevision })
      pastStates.push({
        boardPieces: previous.boardPieces,
        boardHexes: previous.boardHexes,
      })
    },
  }
}

describe('Ship Bow deck join notices', () => {
  it('only reports new edit joins, not loads or history replay', async () => {
    const empty = fixtureBoard(false)
    const joined = fixtureBoard(true)
    const mock = makeStore(empty)
    const notify = vi.fn()
    const unsubscribe = subscribeToShipBowDeckJoinNotices(mock.store, notify)

    expect(SHIP_BOW_DECK_JOIN_MESSAGE).toBe(
      'The Ship Bow sits half a level low on water, so land on its deck will be half a level below the land it joins here.',
    )
    mock.load(joined)
    await Promise.resolve()
    expect(notify).not.toHaveBeenCalled()

    mock.edit(empty)
    await Promise.resolve()
    mock.edit({ ...joined, boardPieces: [...joined.boardPieces] })
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(1)

    mock.edit({ ...joined, boardPieces: [...joined.boardPieces] })
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(1)

    mock.undo()
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(1)
    mock.redo()
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(1)

    mock.edit(empty)
    await Promise.resolve()
    mock.edit(joined)
    await Promise.resolve()
    expect(notify).toHaveBeenCalledTimes(2)

    unsubscribe()
  })

  it("follows the app's real store, undo history and map loads", async () => {
    const store = useBoundStore
    const initial = store.getState()
    const joined = fixtureBoard(true)
    const withoutLink = joined.boardPieces.filter(
      ({ uid }) => uid !== 'joined-land',
    )
    const load = (boardPieces: BoardPieces) => {
      const board = rebuildBoardStateFromPieces(boardPieces, table.boardHexes)
      store.getState().loadMap({ ...board, hexMap: initial.hexMap })
      store.temporal.getState().clear()
    }
    const place = () => {
      const link = joined.boardPieces.find(({ uid }) => uid === 'joined-land')
      if (!link) throw new Error('Missing the joining land')
      store.setState(
        rebuildBoardStateFromPieces(
          [...store.getState().boardPieces, link],
          table.boardHexes,
        ),
      )
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
    const notify = vi.fn()
    load(withoutLink)
    const unsubscribe = subscribeToShipBowDeckJoinNotices(store, notify)
    try {
      place()
      await settle()
      expect(notify).toHaveBeenCalledTimes(1)
      store.temporal.getState().undo()
      await settle()
      expect(store.getState().boardPieces).toHaveLength(withoutLink.length)
      store.temporal.getState().redo()
      await settle()
      expect(store.getState().boardPieces).toHaveLength(
        joined.boardPieces.length,
      )
      expect(notify).toHaveBeenCalledTimes(1)
      store.temporal.getState().undo()
      await settle()
      place()
      await settle()
      expect(notify).toHaveBeenCalledTimes(2)
      load(withoutLink)
      await settle()
      load(joined.boardPieces)
      await settle()
      expect(notify).toHaveBeenCalledTimes(2)
    } finally {
      unsubscribe()
      store.setState(initial, true)
      store.temporal.getState().clear()
    }
  })
})

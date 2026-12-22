import { useSnackbar } from 'notistack'
import { useEffect } from 'react'
import { getShipBowDeckJoins } from '../data/shipBowDeckJoin'
import type { AppState } from '../store/store'
import useBoundStore from '../store/store'
import type { BoardPieces } from '../types'

export const SHIP_BOW_DECK_JOIN_MESSAGE =
  'The Ship Bow sits half a level low on water, so land on its deck will be half a level below the land it joins here.'

type StoreSnapshot = Pick<
  AppState,
  'boardPieces' | 'boardHexes' | 'mapLoadRevision'
>
type HistorySnapshot = {
  pastStates: { boardPieces?: BoardPieces }[]
  futureStates: { boardPieces?: BoardPieces }[]
}

export function subscribeToShipBowDeckJoinNotices(
  store: typeof useBoundStore,
  notify: () => void,
): () => void {
  const getActiveJoins = (state: StoreSnapshot) =>
    new Set(getShipBowDeckJoins(state).map(({ uid }) => uid))
  const getHistorySnapshot = (): HistorySnapshot => {
    const { pastStates, futureStates } = store.temporal.getState()
    return {
      pastStates: [...pastStates],
      futureStates: [...futureStates],
    }
  }

  let state = store.getState()
  let activeJoins = getActiveJoins(state)
  let boardPieces = state.boardPieces
  let mapLoadRevision = state.mapLoadRevision
  let history = getHistorySnapshot()
  let scheduled = false

  const unsubscribe = store.subscribe((next, previous) => {
    if (
      next.boardPieces === previous.boardPieces &&
      next.mapLoadRevision === previous.mapLoadRevision
    ) {
      return
    }
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      state = store.getState()
      const currentJoins = getActiveJoins(state)
      const mapLoaded = state.mapLoadRevision !== mapLoadRevision
      const replayedHistory =
        state.boardPieces !== boardPieces &&
        (history.pastStates[history.pastStates.length - 1]?.boardPieces ===
          state.boardPieces ||
          history.futureStates[history.futureStates.length - 1]?.boardPieces ===
            state.boardPieces)

      if (!mapLoaded && !replayedHistory) {
        for (const uid of currentJoins) {
          if (!activeJoins.has(uid)) notify()
        }
      }

      activeJoins = currentJoins
      boardPieces = state.boardPieces
      mapLoadRevision = state.mapLoadRevision
      history = getHistorySnapshot()
    })
  })

  return unsubscribe
}

export default function useShipBowDeckJoinNotice() {
  const { enqueueSnackbar } = useSnackbar()

  useEffect(
    () =>
      subscribeToShipBowDeckJoinNotices(useBoundStore, () => {
        enqueueSnackbar({
          message: SHIP_BOW_DECK_JOIN_MESSAGE,
          variant: 'info',
        })
      }),
    [enqueueSnackbar],
  )
}

import { enqueueSnackbar } from 'notistack'
import type { StoreApi } from 'zustand/vanilla'
import type { AppState } from '../store/store'
import type { BoardPiece, HexMap, MapFileState } from '../types'
import { getMapPortraitStorageFallback } from '../utils/mapPortrait'
import {
  MAP_STORAGE_RISK_TEXT,
  currentMapStorageRisk,
} from '../utils/mapStorageRisk'
import { notifyMustRead } from '../utils/notifyMustRead'
import { readMapFromLocalStorage } from './get-local-item'
import { LS_KEYS } from './keys'
import { addLastMapToMyMaps, saveToMyMaps } from './myMaps'
import {
  type MapStorageResult,
  saveMapPortrait,
  withoutMapPortrait,
} from './mapStorage'
import { safeHasItem, safeSetItem } from './safeStorage'

export type MapSnapshot = Pick<
  MapFileState,
  'hexMap' | 'boardPieces' | 'savedSelections'
>

export interface MapAutosaveStorage {
  load: () => ReturnType<typeof readMapFromLocalStorage>
  save: (map: MapSnapshot) => MapStorageResult
}

export type MapAutosaveFailure = {
  quota: boolean
}

type AutosaveState = Pick<
  AppState,
  | 'hexMap'
  | 'boardPieces'
  | 'savedSelections'
  | 'isAutosaveHeld'
  | 'mapLoadRevision'
>

type MapAutosaveOptions = {
  storage?: MapAutosaveStorage
  /** Also keeps an edited map in My maps. */
  keepMap?: (map: MapSnapshot) => MapStorageResult
  delay?: number
  onError?: (failure: MapAutosaveFailure) => void
}

export function createLocalMapAutosaveStorage(): MapAutosaveStorage {
  let lastSavedMapId: string | undefined
  let lastSavedPortrait: string | undefined
  let hasInlinePortraitToMigrate = false

  return {
    load() {
      const saved = readMapFromLocalStorage(LS_KEYS.lastMap)
      lastSavedMapId = saved?.map.hexMap.id
      lastSavedPortrait = saved?.map.hexMap.mapPortraitBase64
      hasInlinePortraitToMigrate = saved?.hasInlinePortrait ?? false
      return saved
    },
    save(map) {
      const portraitChanged =
        map.hexMap.id !== lastSavedMapId ||
        map.hexMap.mapPortraitBase64 !== lastSavedPortrait
      let portraitResult: MapStorageResult = { ok: true }
      if (portraitChanged || hasInlinePortraitToMigrate) {
        portraitResult = saveMapPortrait(
          map.hexMap,
          getMapPortraitStorageFallback(map.hexMap.mapPortraitBase64 ?? ''),
        )
      }

      const mapResult = safeSetItem(
        LS_KEYS.lastMap,
        JSON.stringify({
          v: 1,
          hexMap: withoutMapPortrait(map.hexMap),
          boardPieces: map.boardPieces,
          savedSelections: map.savedSelections,
        }),
      )
      if (portraitResult.ok) {
        lastSavedMapId = map.hexMap.id
        lastSavedPortrait = map.hexMap.mapPortraitBase64
        hasInlinePortraitToMigrate = false
      }
      if (!portraitResult.ok && !mapResult.ok) {
        return { ok: false, quota: portraitResult.quota || mapResult.quota }
      }
      if (!mapResult.ok) {
        return {
          ok: false,
          quota:
            mapResult.quota ||
            (portraitResult.ok && portraitResult.quotaFallback === true),
        }
      }
      if (!portraitResult.ok) return portraitResult
      return portraitResult.quotaFallback ? portraitResult : mapResult
    },
  }
}

export function createMapAutosaveWriter(
  storage: Pick<MapAutosaveStorage, 'save'>,
  onError: (failure: MapAutosaveFailure) => void,
  delay = 750,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: MapSnapshot | undefined

  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    pending = undefined
  }

  const write = (map: MapSnapshot) => {
    try {
      const result = storage.save(map)
      if (!result.ok) onError({ quota: result.quota })
      else if (result.quotaFallback) onError({ quota: true })
      return result.ok
    } catch (error) {
      const quota =
        typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        (error.name === 'QuotaExceededError' ||
          error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
      onError({ quota })
      return false
    }
  }

  const flush = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (pending === undefined) return false
    const map = pending
    pending = undefined
    return write(map)
  }

  /** The last edits of the map that is being replaced still count. */
  const flushOtherMap = (map: MapSnapshot) => {
    if (pending && pending.hexMap.id !== map.hexMap.id) flush()
  }

  return {
    schedule(map: MapSnapshot) {
      flushOtherMap(map)
      pending = map
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(flush, delay)
    },
    flush,
    cancel,
    writeNow(map: MapSnapshot) {
      flushOtherMap(map)
      cancel()
      return write(map)
    },
  }
}

function notifyMapStorageError({ quota }: MapAutosaveFailure) {
  if (typeof enqueueSnackbar !== 'function') return
  notifyMustRead(
    enqueueSnackbar,
    quota
      ? 'Storage is full. Your map could not be saved locally. Download the map to keep a copy, or delete maps you no longer need in My maps.'
      : 'Your map could not be saved locally. Download the map to keep a copy.',
    'warning',
    'map-save-error',
  )
}

/** Says once that this browser may delete the maps, when it first keeps one. */
function notifyMapStorageRisk() {
  if (typeof enqueueSnackbar !== 'function') return
  const risk = currentMapStorageRisk()
  if (!risk || safeHasItem(LS_KEYS.mapStorageRiskSeen) !== false) return
  safeSetItem(LS_KEYS.mapStorageRiskSeen, '1')
  notifyMustRead(
    enqueueSnackbar,
    `${MAP_STORAGE_RISK_TEXT[risk]} Download the ones you want to keep.`,
    'warning',
    'map-storage-risk',
  )
}

/** Keeps a map without waiting for an edit, e.g. one scanned from a QR code. */
export function keepInMyMaps(map: MapSnapshot): MapStorageResult {
  const result = saveToMyMaps(map)
  if (result.ok && map.boardPieces.length > 0) notifyMapStorageRisk()
  return result
}

function snapshot(
  hexMap: HexMap,
  boardPieces: BoardPiece[],
  savedSelections: MapSnapshot['savedSelections'],
): MapSnapshot {
  return { hexMap, boardPieces, savedSelections }
}

export function createMapAutosave<T extends AutosaveState>(
  store: StoreApi<T>,
  options: MapAutosaveOptions = {},
) {
  const storage = options.storage ?? createLocalMapAutosaveStorage()
  const onError = options.onError ?? notifyMapStorageError
  const keepMap =
    options.keepMap ?? (options.storage ? undefined : keepInMyMaps)
  // Only maps made or changed here are kept, not ones that were just opened.
  const editedMapIDs = new Set<string>()
  const writer = createMapAutosaveWriter(
    {
      save(map) {
        const kept: MapStorageResult =
          keepMap && editedMapIDs.has(map.hexMap.id)
            ? keepMap(map)
            : { ok: true }
        const saved = storage.save(map)
        return kept.ok || !saved.ok ? saved : kept
      },
    },
    onError,
    options.delay ?? 750,
  )
  const lastMap = storage.load()?.map
  if (!options.storage) addLastMapToMyMaps(lastMap)

  store.subscribe((state, previous) => {
    const mapChanged =
      state.hexMap !== previous.hexMap ||
      state.boardPieces !== previous.boardPieces ||
      state.savedSelections !== previous.savedSelections
    const isLoad = state.mapLoadRevision !== previous.mapLoadRevision

    // Resizing or converting a map loads it again under the same ID.
    if (mapChanged && (!isLoad || state.hexMap.id === previous.hexMap.id)) {
      editedMapIDs.add(state.hexMap.id)
    } else if (isLoad) {
      editedMapIDs.delete(state.hexMap.id)
    }

    if (isLoad) {
      if (state.isAutosaveHeld) {
        writer.flush()
      } else if (mapChanged) {
        writer.writeNow(
          snapshot(state.hexMap, state.boardPieces, state.savedSelections),
        )
      }
      return
    }
    if (!mapChanged) return

    writer.schedule(
      snapshot(state.hexMap, state.boardPieces, state.savedSelections),
    )
    if (state.isAutosaveHeld) {
      store.setState((current) => ({ ...current, isAutosaveHeld: false }))
    }
  })

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') writer.flush()
    })
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', writer.flush)
  }

  return writer
}

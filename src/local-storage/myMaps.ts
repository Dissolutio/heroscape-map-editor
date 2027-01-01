import { isEqual } from 'lodash'
import { nanoid } from 'nanoid'
import type { MapFileState } from '../types'
import { encodeBoardPiecesToIds } from '../utils/map-utils'
import { isHexMap } from '../utils/type-checker'
import { type LoadedLocalMap, readMapFromLocalStorage } from './get-local-item'
import { LS_KEYS } from './keys'
import type { MapSnapshot } from './mapAutosave'
import {
  type MapStorageResult,
  mapStorageFailure,
  withoutMapPortrait,
} from './mapStorage'
import { safeGetJSON, safeRemove, safeSetItem } from './safeStorage'

/**
 * "My maps": every map made or edited on this device, one key each, so that
 * two tabs can't overwrite each other's list. Without map pictures, which
 * would fill the storage.
 */
const PREFIX = 'myMap:'
const keyOf = (id: string) => `${PREFIX}${id}`

type StoredMap = MapSnapshot & { v: 1; savedAt: number }

export type MyMapSummary = {
  id: string
  name: string
  savedAt: number
  pieceCount: number
}

function readStored(key: string): StoredMap | null {
  const stored = safeGetJSON<StoredMap>(key)
  return stored && isHexMap(stored.hexMap) && Array.isArray(stored.boardPieces)
    ? stored
    : null
}

function write(map: MapSnapshot, savedAt: number): MapStorageResult {
  const stored: StoredMap = {
    v: 1,
    savedAt,
    hexMap: withoutMapPortrait(map.hexMap),
    boardPieces: map.boardPieces,
    savedSelections: map.savedSelections,
  }
  return safeSetItem(keyOf(map.hexMap.id), JSON.stringify(stored))
}

/** What a map looks like once stored, for comparing it with a stored one. */
const content = ({ hexMap, boardPieces, savedSelections }: MapSnapshot) =>
  JSON.parse(
    JSON.stringify({
      hexMap: withoutMapPortrait(hexMap),
      boardPieces,
      savedSelections: savedSelections ?? [],
    }),
  )

const hasContent = (map: MapSnapshot) =>
  map.boardPieces.length > 0 || (map.hexMap.objectiveMarkers?.length ?? 0) > 0

/** Keeps a map, unless it is an empty new one or nothing changed. */
export function saveToMyMaps(
  map: MapSnapshot,
  now = Date.now(),
): MapStorageResult {
  if (!map.hexMap.id) return { ok: true }
  const stored = readStored(keyOf(map.hexMap.id))
  if (stored ? isEqual(content(stored), content(map)) : !hasContent(map)) {
    return { ok: true }
  }
  return write(map, now)
}

/** Newest first. */
export function listMyMaps(): MyMapSummary[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(PREFIX)) keys.push(key)
    }
  } catch (error) {
    console.warn('Error listing the saved maps:', error)
  }
  return keys
    .flatMap((key) => {
      const stored = readStored(key)
      return stored
        ? {
            id: stored.hexMap.id,
            name: stored.hexMap.name || 'Unnamed map',
            savedAt: stored.savedAt,
            pieceCount: stored.boardPieces.length,
          }
        : []
    })
    .sort((a, b) => b.savedAt - a.savedAt)
}

export const readMyMap = (id: string): LoadedLocalMap | null =>
  readMapFromLocalStorage(keyOf(id))

export function renameMyMap(id: string, name: string): MapStorageResult {
  const stored = readStored(keyOf(id))
  if (!stored) return mapStorageFailure(false)
  return write({ ...stored, hexMap: { ...stored.hexMap, name } }, Date.now())
}

export function copyMyMap(id: string): MapStorageResult {
  const stored = readStored(keyOf(id))
  if (!stored) return mapStorageFailure(false)
  return write(
    {
      ...stored,
      hexMap: {
        ...stored.hexMap,
        id: nanoid(),
        name: `${stored.hexMap.name || 'Unnamed map'} (copy)`,
      },
    },
    Date.now(),
  )
}

export const deleteMyMap = (id: string) => safeRemove(keyOf(id))

/**
 * For a map from a file or a link. Those carry the ID of the map they were made
 * from, so editing an old file would overwrite the newer map in My maps. Such a
 * map gets an ID of its own, and is kept beside the other one.
 *
 * A link leaves things out (marker names), so it never counts as the same map.
 */
export function withOwnMapID<T extends MapFileState>(
  map: T,
  source: 'file' | 'link',
): T {
  const stored = map.hexMap.id ? readStored(keyOf(map.hexMap.id)) : null
  if (map.hexMap.id && !stored) return map
  if (stored && source === 'file' && isEqual(content(stored), content(map))) {
    return map
  }
  return { ...map, hexMap: { ...map.hexMap, id: nanoid() } }
}

/** What a link says about a map. Pieces get new uids each time it is opened. */
const linkContent = ({ hexMap, boardPieces }: MapFileState | MapSnapshot) => {
  const { id, mapNotes, mapPortraitBase64, objectiveMarkers, ...map } = hexMap
  return JSON.parse(
    JSON.stringify({
      map,
      pieces: encodeBoardPiecesToIds(boardPieces).sort(),
      markers: (objectiveMarkers ?? []).map(({ uid, ...marker }) => marker),
    }),
  )
}

/** The map in My maps that a link was made from, or that it was kept as. */
export function findMyMapFromLink(map: MapFileState): LoadedLocalMap | null {
  const wanted = linkContent(map)
  const same = listMyMaps().find(({ id }) => {
    const stored = readStored(keyOf(id))
    return stored && isEqual(linkContent(stored), wanted)
  })
  return same ? readMyMap(same.id) : null
}

/** Once: the map saved before there was a My maps becomes its first entry. */
export function addLastMapToMyMaps(lastMap: MapFileState | undefined) {
  if (safeGetJSON(LS_KEYS.myMapsMigration)) return
  if (lastMap && !saveToMyMaps(lastMap).ok) return
  safeSetItem(LS_KEYS.myMapsMigration, 'true')
}

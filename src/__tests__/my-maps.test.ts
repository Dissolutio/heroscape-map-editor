import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore } from 'zustand/vanilla'

vi.mock('notistack', () => ({
  closeSnackbar: vi.fn(),
  enqueueSnackbar: vi.fn(),
}))

import { buildupJsonFileMap } from '../data/buildupMap'
import { LS_KEYS } from '../local-storage/keys'
import {
  type MapSnapshot,
  createLocalMapAutosaveStorage,
  createMapAutosave,
} from '../local-storage/mapAutosave'
import {
  addLastMapToMyMaps,
  copyMyMap,
  deleteMyMap,
  listMyMaps,
  readMyMap,
  renameMyMap,
  saveToMyMaps,
  withOwnMapID,
} from '../local-storage/myMaps'
import type { AppState } from '../store/store'
import { type BoardPiece, Pieces } from '../types'

class MemoryStorage {
  private values = new Map<string, string>()
  isFull = false
  get length() {
    return this.values.size
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.isFull)
      throw Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    this.values.set(key, value)
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
}

const piece = (q: number): BoardPiece => ({
  uid: `piece-${q}`,
  inventoryID: Pieces.grass1,
  altitude: 0,
  rotation: 0,
  pieceCoords: { q, r: 0, s: 0 - q },
})

const makeMap = (id: string, name: string, pieces = 1): MapSnapshot => ({
  hexMap: { id, name, author: '', shape: 'rectangle', width: 6, length: 3 },
  boardPieces: Array.from({ length: pieces }, (_, q) => piece(q)),
  savedSelections: [],
})

let storage: MemoryStorage
beforeEach(() => {
  storage = new MemoryStorage()
  vi.stubGlobal('localStorage', storage)
  vi.useFakeTimers()
  vi.setSystemTime(1000)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const names = () => listMyMaps().map((map) => map.name)

describe('My maps', () => {
  it('lists maps newest first, and leaves out empty new ones', () => {
    saveToMyMaps(makeMap('a', 'Old', 2), 1)
    saveToMyMaps(makeMap('b', 'New'), 2)
    saveToMyMaps(makeMap('c', 'Empty', 0), 3)
    expect(listMyMaps()).toEqual([
      { id: 'b', name: 'New', savedAt: 2, pieceCount: 1 },
      { id: 'a', name: 'Old', savedAt: 1, pieceCount: 2 },
    ])
  })

  it('keeps the date of a map that did not change', () => {
    saveToMyMaps(makeMap('a', 'A'), 1)
    saveToMyMaps(makeMap('a', 'A'), 5)
    expect(listMyMaps()[0].savedAt).toBe(1)
  })

  it('leaves the picture out', () => {
    const map = makeMap('a', 'A')
    saveToMyMaps({
      ...map,
      hexMap: { ...map.hexMap, mapPortraitBase64: 'data:image/jpeg;base64,x' },
    })
    expect(storage.getItem('myMap:a')).not.toContain('base64')
  })

  it('renames, copies and deletes', () => {
    saveToMyMaps(makeMap('a', 'A'), 1)
    renameMyMap('a', 'Castle')
    copyMyMap('a')
    expect(names().sort()).toEqual(['Castle', 'Castle (copy)'])
    const copy = listMyMaps().find((map) => map.id !== 'a')
    expect(readMyMap(copy?.id ?? '')?.map.boardPieces).toHaveLength(1)
    deleteMyMap('a')
    expect(names()).toEqual(['Castle (copy)'])
  })

  it('reports full storage', () => {
    saveToMyMaps(makeMap('a', 'A'))
    storage.isFull = true
    expect(copyMyMap('a')).toEqual({ ok: false, quota: true })
    expect(names()).toEqual(['A'])
  })

  it('skips an entry it cannot read, without deleting it', () => {
    storage.setItem('myMap:broken', '{oops')
    saveToMyMaps(makeMap('a', 'A'))
    expect(names()).toEqual(['A'])
    expect(storage.getItem('myMap:broken')).toBe('{oops')
  })

  it('takes in the map saved before My maps existed, once', () => {
    const last = makeMap('a', 'Before')
    addLastMapToMyMaps(last)
    expect(names()).toEqual(['Before'])
    deleteMyMap('a')
    addLastMapToMyMaps(last)
    expect(names()).toEqual([])
  })
})

describe('opening a file or link of a map that is already in My maps', () => {
  const load = (map: MapSnapshot) =>
    buildupJsonFileMap(map.boardPieces, map.hexMap, undefined, [])

  it('gives an older file its own ID, so the newer map stays', () => {
    const older = load(makeMap('a', 'A', 1))
    saveToMyMaps(load(makeMap('a', 'A', 3)))
    expect(withOwnMapID(older, 'file').hexMap.id).not.toBe('a')
  })

  it('keeps the ID of the same map, and of one it does not know', () => {
    const map = load(makeMap('a', 'A', 2))
    expect(withOwnMapID(map, 'file').hexMap.id).toBe('a')
    saveToMyMaps(map)
    const again = load(JSON.parse(JSON.stringify(map)))
    expect(withOwnMapID(again, 'file').hexMap.id).toBe('a')
    expect(withOwnMapID(again, 'link').hexMap.id).not.toBe('a')
  })
})

describe('autosave and My maps', () => {
  const setup = () => {
    const store = createStore(() => ({
      ...makeMap('start', 'Start', 0),
      isAutosaveHeld: false,
      mapLoadRevision: 0,
    })) as unknown as Parameters<typeof createMapAutosave<AppState>>[0]
    createMapAutosave(store)
    const load = (map: MapSnapshot, isAutosaveHeld = false) =>
      store.setState((s) => ({
        ...map,
        isAutosaveHeld,
        mapLoadRevision: s.mapLoadRevision + 1,
      }))
    return { store, load }
  }

  it('keeps a map when a new one replaces it, last edit included', () => {
    const { store, load } = setup()
    load(makeMap('a', 'A', 0))
    store.setState({ boardPieces: makeMap('a', 'A', 2).boardPieces })
    // Within the autosave delay
    vi.advanceTimersByTime(100)
    load(makeMap('b', 'B', 0))
    vi.advanceTimersByTime(1000)
    expect(listMyMaps()).toMatchObject([{ id: 'a', pieceCount: 2 }])
    expect(createLocalMapAutosaveStorage().load()?.map.hexMap.id).toBe('b')
  })

  it('does not keep a map that was only opened', () => {
    const { store, load } = setup()
    load(makeMap('a', 'File'))
    load(makeMap('b', 'Link'), true)
    vi.advanceTimersByTime(1000)
    expect(names()).toEqual([])
    store.setState({ boardPieces: makeMap('b', 'Link', 2).boardPieces })
    vi.advanceTimersByTime(1000)
    expect(names()).toEqual(['Link'])
  })

  it('keeps a map that is resized', () => {
    const { load } = setup()
    load(makeMap('a', 'A'))
    const resized = makeMap('a', 'A')
    load({ ...resized, hexMap: { ...resized.hexMap, width: 9 } })
    expect(names()).toEqual(['A'])
  })

  it('takes in the last map on the first start', () => {
    storage.setItem(LS_KEYS.lastMap, JSON.stringify(makeMap('z', 'Last')))
    setup()
    expect(names()).toEqual(['Last'])
  })
})

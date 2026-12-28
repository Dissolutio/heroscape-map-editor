import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasViewingLevel } from '../data/birdsEyeLevelCommands'
import { Pieces } from '../types'
import { makeTable, place } from './helpers/board'

function stubTab(navigationType: string) {
  const items = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  })
  vi.stubGlobal('performance', {
    getEntriesByType: () => [{ type: navigationType }],
  })
}

// A fresh module stands for a fresh page load.
async function loadPage() {
  vi.resetModules()
  return import('../local-storage/tabViewingLevel')
}

afterEach(() => vi.unstubAllGlobals())

describe('viewing level kept for the tab', () => {
  it('gives the level back once, to the same map, after a reload', async () => {
    stubTab('reload')
    ;(await loadPage()).rememberViewingLevel('a', 2)
    const page = await loadPage()

    expect(page.takeReloadViewingLevel('a')).toBe(2)
    expect(page.takeReloadViewingLevel('a')).toBeUndefined()
  })

  it('gives nothing to another map or without a reload', async () => {
    stubTab('reload')
    ;(await loadPage()).rememberViewingLevel('a', 2)
    expect((await loadPage()).takeReloadViewingLevel('b')).toBeUndefined()

    stubTab('navigate')
    ;(await loadPage()).rememberViewingLevel('a', 2)
    expect((await loadPage()).takeReloadViewingLevel('a')).toBeUndefined()
  })

  it('does not throw when storage is blocked', async () => {
    stubTab('reload')
    vi.stubGlobal('sessionStorage', undefined)
    const page = await loadPage()

    expect(() => page.rememberViewingLevel('a', 2)).not.toThrow()
    expect(page.takeReloadViewingLevel('a')).toBeUndefined()
  })

  it('accepts only levels the map has', () => {
    const table = makeTable(5)
    const board = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
    }).board

    expect(hasViewingLevel(board, 1, false)).toBe(true)
    expect(hasViewingLevel(board, 2, false)).toBe(false)
    expect(hasViewingLevel(board, 2, true)).toBe(true)
    expect(hasViewingLevel(board, 7, true)).toBe(false)
  })
})

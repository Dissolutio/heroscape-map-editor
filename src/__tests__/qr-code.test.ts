import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { parseMapDataArrayFromCrushed } from '../data/jsonCrush'
import { QR_QUIET_ZONE, makeQrCode } from '../data/qrCode'
import { buildShareUrlWithFallback } from '../data/shareUrl'
import { MAX_SHARE_URL_LENGTH } from '../data/shareUrlConstants'
import { findMyMapFromLink, saveToMyMaps } from '../local-storage/myMaps'
import { getMapShareUrlParams, isKeepShareUrl } from '../utils/mapShareUrl'
import { normalizeBoardPieces } from '../utils/map-utils'

const sample = JSON.parse(
  readFileSync(
    resolve(process.cwd(), 'public/json-maps/AoA_4_Vile_Cove.json'),
    'utf8',
  ),
)
const map = {
  hexMap: sample.hexMap,
  boardPieces: normalizeBoardPieces(Object.keys(sample.boardPieces)),
}

function scan() {
  const share = buildShareUrlWithFallback({
    ...map,
    baseUrl: 'https://hexoscape.com/hs',
    keep: true,
  })
  if ('error' in share) throw new Error(share.error)
  const { search } = new URL(share.url)
  const { hexMap, boardPiecesEncodedArr } = parseMapDataArrayFromCrushed(
    getMapShareUrlParams(search).m ?? '',
  )
  return {
    url: share.url,
    search,
    map: buildupJsonFileMap(
      normalizeBoardPieces(boardPiecesEncodedArr),
      hexMap,
    ),
  }
}

describe('QR code of a map', () => {
  it('holds the longest share link', () => {
    const { path, size } = makeQrCode('x'.repeat(MAX_SHARE_URL_LENGTH))
    expect(path.startsWith('M')).toBe(true)
    // The biggest QR code there is has 177 squares a side
    expect(size).toBeLessThanOrEqual(177 + 2 * QR_QUIET_ZONE)
  })

  it('carries the map, marked to be kept', () => {
    const scanned = scan()
    expect(isKeepShareUrl(scanned.search)).toBe(true)
    expect(isKeepShareUrl('?m=abc')).toBe(false)
    expect(scanned.map.boardPieces).toHaveLength(map.boardPieces.length)
  })
})

describe('scanning a map into My maps', () => {
  beforeEach(() => {
    const items = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      get length() {
        return items.size
      },
      key: (index: number) => [...items.keys()][index] ?? null,
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('recognizes a map it already has, unless it changed', () => {
    const first = scan().map
    expect(findMyMapFromLink(first)).toBeNull()
    expect(saveToMyMaps(first).ok).toBe(true)

    const again = scan().map
    expect(findMyMapFromLink(again)?.map.hexMap.id).toBe(first.hexMap.id)
    expect(
      findMyMapFromLink({ ...again, boardPieces: again.boardPieces.slice(1) }),
    ).toBeNull()
    expect(
      findMyMapFromLink({
        ...again,
        hexMap: { ...again.hexMap, name: 'Another name' },
      }),
    ).toBeNull()
  })
})

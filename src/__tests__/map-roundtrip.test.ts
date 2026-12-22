import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildupJsonFileMap, type JsonMapLoadResult } from '../data/buildupMap'
import {
  getUrlMapString,
  parseMapDataArrayFromCrushed,
} from '../data/jsonCrush'
import { createLocalMapAutosaveStorage } from '../local-storage/mapAutosave'
import { LS_KEYS } from '../local-storage/keys'
import type { BoardPiece, HexMap, MapFileState } from '../types'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import {
  inflateBoardPiecesFromIds,
  normalizeBoardPiecesWithDropped,
} from '../utils/map-utils'
import { parseMapShareUrlParams } from '../utils/mapShareUrl'
import { loadMapFromLocalStorage } from '../local-storage/get-local-item'

const hexMap: HexMap = {
  id: 'roundtrip-map',
  name: 'Several terrain families',
  author: 'Test Builder',
  version: 1,
  shape: 'rectangle',
  width: 22,
  length: 20,
}

const boardPieces: BoardPiece[] = [
  {
    uid: 'grass-first',
    inventoryID: 'g1',
    altitude: 0,
    rotation: 0,
    pieceCoords: { q: 2, r: 2, s: -4 },
  },
  {
    uid: 'grass-overlap',
    inventoryID: 'r1',
    altitude: 0,
    rotation: 3,
    pieceCoords: { q: 2, r: 2, s: -4 },
  },
  {
    uid: 'multi-land',
    inventoryID: 'g2',
    altitude: 0,
    rotation: 2,
    pieceCoords: { q: 5, r: 4, s: -9 },
  },
  {
    uid: 'tree-obstacle',
    inventoryID: 'tr10',
    altitude: 1,
    rotation: 4,
    pieceCoords: { q: 10, r: 8, s: -18 },
  },
  {
    uid: 'power-glyph',
    inventoryID: 'y0',
    altitude: 1,
    rotation: 0,
    pieceCoords: { q: 15, r: 8, s: -23 },
  },
  {
    uid: 'start-zone',
    inventoryID: 'z1',
    altitude: 1,
    rotation: 0,
    pieceCoords: { q: 15, r: 12, s: -27 },
  },
]

const infiniteHexMap: HexMap = {
  ...hexMap,
  shape: 'infinite',
  width: 7,
  length: 5,
  originQ: 9,
  originR: -4,
}
const infinitePieces: BoardPiece[] = [
  {
    uid: 'near-infinite-piece',
    inventoryID: 'g1',
    altitude: 0,
    rotation: 0,
    pieceCoords: { q: 2, r: 2, s: -4 },
  },
  {
    uid: 'far-infinite-piece',
    inventoryID: 'g1',
    altitude: 0,
    rotation: 0,
    pieceCoords: { q: 20_000, r: -15_000, s: -5_000 },
  },
]

const storageValues = new Map<string, string>()
const localStorageMock = {
  getItem: vi.fn((key: string) => storageValues.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => {
    storageValues.set(key, value)
  }),
  removeItem: vi.fn((key: string) => {
    storageValues.delete(key)
  }),
}

function openJsonMapFile(serialized: string): JsonMapLoadResult {
  const fileData = JSON.parse(serialized) as MapFileState
  const normalized = normalizeBoardPiecesWithDropped(fileData.boardPieces)
  return buildupJsonFileMap(
    normalized.boardPieces,
    fileData.hexMap,
    normalized.droppedPieces,
    fileData.savedSelections,
  )
}

function pieceDetails(pieces: BoardPiece[]) {
  return pieces
    .map(({ uid: _uid, ...piece }) => piece)
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}

function expectMapDetails(loaded: JsonMapLoadResult) {
  const overlappingUIDs = loaded.boardPieces
    .filter((piece) => ['g1', 'r1'].includes(piece.inventoryID))
    .map((piece) => piece.uid)
  expect(loaded.droppedPieces).toEqual([])
  expect(loaded.hexMap).toMatchObject({
    id: hexMap.id,
    name: hexMap.name,
    author: hexMap.author,
    shape: hexMap.shape,
    width: hexMap.width,
    length: hexMap.length,
  })
  expect(pieceDetails(loaded.boardPieces)).toEqual(pieceDetails(boardPieces))
  expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual(
    expect.arrayContaining(overlappingUIDs),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('map persistence round trips', () => {
  it.each(['CC', 'DD', 'EE'])(
    'preserves set %s through JSON, autosave, and share-link round trips',
    (setID) => {
      const mapWithSet = { ...hexMap, setsUsed: [setID] }
      const emptyPieces: BoardPiece[] = []
      const fromFile = openJsonMapFile(
        JSON.stringify({ hexMap: mapWithSet, boardPieces: emptyPieces }),
      )

      expect(fromFile.hexMap.setsUsed).toEqual([setID])

      storageValues.clear()
      vi.clearAllMocks()
      vi.stubGlobal('localStorage', localStorageMock)
      const autosave = createLocalMapAutosaveStorage()
      expect(
        autosave.save({ hexMap: mapWithSet, boardPieces: emptyPieces }),
      ).toEqual({ ok: true })
      expect(loadMapFromLocalStorage(LS_KEYS.lastMap)?.hexMap.setsUsed).toEqual(
        [setID],
      )

      const crushed = getUrlMapString({
        hexMap: mapWithSet,
        boardPieces: emptyPieces,
      })
      const { m } = parseMapShareUrlParams(
        `https://hexoscape.com/?m=${crushed}`,
      )
      if (m === null) throw new Error('Expected a shared map payload')
      const decoded = parseMapDataArrayFromCrushed(m)
      expect(decoded.hexMap.setsUsed).toEqual([setID])
    },
  )

  it('round-trips saved selections in map files, defaults old files to none, and omits them from share URLs', () => {
    const savedSelections = [
      { id: 'named-group', name: 'Bridge crew', pieceUIDs: ['grass-first'] },
    ]
    const savedFile = JSON.stringify({
      hexMap,
      boardPieces,
      savedSelections,
    })
    const loaded = openJsonMapFile(savedFile)
    expect(loaded.savedSelections).toEqual(savedSelections)

    const olderFile = openJsonMapFile(JSON.stringify({ hexMap, boardPieces }))
    expect(olderFile.savedSelections).toEqual([])

    const shareData = parseMapDataArrayFromCrushed(
      getUrlMapString({
        hexMap: loaded.hexMap,
        boardPieces: loaded.boardPieces,
      }),
    )
    expect(JSON.stringify(shareData)).not.toContain('savedSelections')
  })

  it('drops saved-selection references to pieces omitted while loading a map', () => {
    const loaded = buildupJsonFileMap(
      boardPieces.slice(1),
      hexMap,
      [],
      [
        {
          id: 'partial',
          name: 'Partial',
          pieceUIDs: ['grass-first', 'grass-overlap'],
        },
        { id: 'empty', name: 'Empty', pieceUIDs: ['gone'] },
      ],
    )
    expect(loaded.savedSelections).toEqual([
      { id: 'partial', name: 'Partial', pieceUIDs: ['grass-overlap'] },
    ])
  })

  it('rebuilds Laur add-on conflicts after JSON, autosave, and share-link round trips', () => {
    const laurPieces: BoardPiece[] = [
      {
        uid: 'edge-a',
        inventoryID: 'lws2',
        altitude: 0,
        rotation: 0,
        pieceCoords: { q: 3, r: 3, s: -6 },
      },
      {
        uid: 'edge-b',
        inventoryID: 'lws',
        altitude: 0,
        rotation: 3,
        pieceCoords: { q: 4, r: 3, s: -7 },
      },
    ]
    const piecesConflict = (pieces: BoardPiece[]) => {
      const addonUIDs = pieces
        .filter((piece) => ['lws', 'lws2'].includes(piece.inventoryID))
        .map((piece) => piece.uid)
      expect(computeConflictedPieceUIDs(pieces)).toEqual(
        expect.arrayContaining(addonUIDs),
      )
      expect(pieces.every((piece) => !('conflict' in piece))).toBe(true)
      expect(pieces.every((piece) => !('unsupported' in piece))).toBe(true)
    }
    expect(computeConflictedPieceUIDs(laurPieces)).toEqual(
      expect.arrayContaining(['edge-a', 'edge-b']),
    )
    const savedFile = JSON.stringify({ hexMap, boardPieces: laurPieces })
    expect(JSON.parse(savedFile)).not.toHaveProperty('unsupportedPieceUIDs')
    const fromFile = openJsonMapFile(savedFile)
    piecesConflict(fromFile.boardPieces)

    storageValues.clear()
    vi.clearAllMocks()
    vi.stubGlobal('localStorage', localStorageMock)
    const autosave = createLocalMapAutosaveStorage()
    expect(autosave.save({ hexMap, boardPieces: laurPieces })).toEqual({
      ok: true,
    })
    const saved = loadMapFromLocalStorage(LS_KEYS.lastMap)
    if (!saved) throw new Error('Expected the Laur autosave to load')
    expect(saved).not.toHaveProperty('unsupportedPieceUIDs')
    const normalized = normalizeBoardPiecesWithDropped(saved.boardPieces)
    const fromAutosave = buildupJsonFileMap(
      normalized.boardPieces,
      saved.hexMap,
      normalized.droppedPieces,
    )
    piecesConflict(fromAutosave.boardPieces)

    const crushed = getUrlMapString({ hexMap, boardPieces: laurPieces })
    const { m } = parseMapShareUrlParams(`https://hexoscape.com/?m=${crushed}`)
    if (m === null) throw new Error('Expected the Laur share payload')
    const decoded = parseMapDataArrayFromCrushed(m)
    const fromShare = buildupJsonFileMap(
      inflateBoardPiecesFromIds(decoded.boardPiecesEncodedArr),
      decoded.hexMap,
    )
    piecesConflict(fromShare.boardPieces)
  })

  it('drops an identical Laur add-on after JSON, autosave, and share-link loads', () => {
    const laurPieces: BoardPiece[] = [
      {
        uid: 'edge-a',
        inventoryID: 'lws',
        altitude: 0,
        rotation: 0,
        pieceCoords: { q: 3, r: 3, s: -6 },
      },
      {
        uid: 'edge-b',
        inventoryID: 'lws',
        altitude: 0,
        rotation: 3,
        pieceCoords: { q: 4, r: 3, s: -7 },
      },
    ]
    const duplicateDropped = (loaded: JsonMapLoadResult) => {
      expect(loaded.boardPieces).toHaveLength(1)
      expect(loaded.droppedPieces).toMatchObject([
        { inventoryID: 'lws', reason: 'duplicate' },
      ])
      expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual([])
    }

    duplicateDropped(
      openJsonMapFile(JSON.stringify({ hexMap, boardPieces: laurPieces })),
    )

    storageValues.clear()
    vi.clearAllMocks()
    vi.stubGlobal('localStorage', localStorageMock)
    const autosave = createLocalMapAutosaveStorage()
    expect(autosave.save({ hexMap, boardPieces: laurPieces })).toEqual({
      ok: true,
    })
    const saved = loadMapFromLocalStorage(LS_KEYS.lastMap)
    if (!saved) throw new Error('Expected the Laur autosave to load')
    const normalized = normalizeBoardPiecesWithDropped(saved.boardPieces)
    duplicateDropped(
      buildupJsonFileMap(
        normalized.boardPieces,
        saved.hexMap,
        normalized.droppedPieces,
      ),
    )

    const crushed = getUrlMapString({ hexMap, boardPieces: laurPieces })
    const { m } = parseMapShareUrlParams(`https://hexoscape.com/?m=${crushed}`)
    if (m === null) throw new Error('Expected the Laur share payload')
    const decoded = parseMapDataArrayFromCrushed(m)
    duplicateDropped(
      buildupJsonFileMap(
        inflateBoardPiecesFromIds(decoded.boardPiecesEncodedArr),
        decoded.hexMap,
      ),
    )
  })

  it('grows a map for an overhanging piece and preserves the fit on reload', () => {
    const smallMap = { ...hexMap, width: 6, length: 6 }
    const edgePiece: BoardPiece = {
      uid: 'edge-land',
      inventoryID: 'g2',
      altitude: 0,
      rotation: 0,
      pieceCoords: { q: 4, r: 2, s: -6 },
    }
    const firstLoad = buildupJsonFileMap([edgePiece], smallMap)

    expect(firstLoad.dimensionsAdjusted).toBe(true)
    expect(firstLoad.hexMap.width).toBe(7)
    expect(firstLoad.boardPieces).toHaveLength(1)
    expect(firstLoad.boardPieces[0]?.pieceCoords).toEqual(edgePiece.pieceCoords)

    const savedMap = JSON.stringify({
      hexMap: firstLoad.hexMap,
      boardPieces: firstLoad.boardPieces,
    })
    const secondLoad = openJsonMapFile(savedMap)

    expect(secondLoad.dimensionsAdjusted).toBe(false)
    expect(secondLoad.hexMap).toEqual(firstLoad.hexMap)
    expect(pieceDetails(secondLoad.boardPieces)).toEqual(
      pieceDetails(firstLoad.boardPieces),
    )
  })

  it('saves and reopens the JSON file format with rebuilt conflicts', () => {
    const savedFile = JSON.stringify({ hexMap, boardPieces })
    const loaded = openJsonMapFile(savedFile)

    expectMapDetails(loaded)
    expect(loaded.boardPieces.map((piece) => piece.uid)).toEqual(
      boardPieces.map((piece) => piece.uid),
    )
  })

  it('saves and reloads the local autosave format with rebuilt occupancy', () => {
    storageValues.clear()
    vi.clearAllMocks()
    vi.stubGlobal('localStorage', localStorageMock)

    const autosave = createLocalMapAutosaveStorage()
    expect(autosave.load()).toBeNull()
    const savedSelections = [
      { id: 'named', name: 'Saved terrain', pieceUIDs: ['grass-first'] },
    ]
    expect(autosave.save({ hexMap, boardPieces, savedSelections })).toEqual({
      ok: true,
    })
    expect(localStorageMock.setItem).toHaveBeenCalledWith(
      LS_KEYS.lastMap,
      expect.any(String),
    )

    const saved = loadMapFromLocalStorage(LS_KEYS.lastMap)
    if (!saved) throw new Error('Expected the autosaved map to load')
    const normalized = normalizeBoardPiecesWithDropped(saved.boardPieces)
    const loaded = buildupJsonFileMap(
      normalized.boardPieces,
      saved.hexMap,
      normalized.droppedPieces,
      saved.savedSelections,
    )

    expectMapDetails(loaded)
    expect(loaded.savedSelections).toEqual(savedSelections)
    expect(loaded.boardPieces.map((piece) => piece.uid)).toEqual(
      boardPieces.map((piece) => piece.uid),
    )
  })

  it('crushes and reopens a share URL with multiple piece families', () => {
    const crushed = getUrlMapString({ hexMap, boardPieces })
    const { m } = parseMapShareUrlParams(`https://hexoscape.com/?m=${crushed}`)
    if (m === null) throw new Error('Expected a shared map payload')

    const decoded = parseMapDataArrayFromCrushed(m)
    const loaded = buildupJsonFileMap(
      inflateBoardPiecesFromIds(decoded.boardPiecesEncodedArr),
      decoded.hexMap,
    )

    expectMapDetails(loaded)
    expect(loaded.boardPieces.map((piece) => piece.uid)).not.toEqual(
      boardPieces.map((piece) => piece.uid),
    )
  })

  it('loads infinite maps from gzip without changing dimensions or dropping far pieces', async () => {
    const compressed = new Blob([
      JSON.stringify({ hexMap: infiniteHexMap, boardPieces: infinitePieces }),
    ])
      .stream()
      .pipeThrough(new CompressionStream('gzip'))
    const decompressed = await new Response(
      compressed.pipeThrough(new DecompressionStream('gzip')),
    ).json()
    const loaded = openJsonMapFile(JSON.stringify(decompressed))

    expect(loaded.hexMap).toEqual(infiniteHexMap)
    expect(pieceDetails(loaded.boardPieces)).toEqual(
      pieceDetails(infinitePieces),
    )
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.dimensionsAdjusted).toBe(false)
    expect(Object.keys(loaded.boardHexes).length).toBeLessThan(20)
  })

  it('loads infinite maps from share links without changing dimensions or dropping far pieces', () => {
    const crushed = getUrlMapString({
      hexMap: infiniteHexMap,
      boardPieces: infinitePieces,
    })
    const { m } = parseMapShareUrlParams(`https://hexoscape.com/?m=${crushed}`)
    if (m === null) throw new Error('Expected the infinite share payload')
    const decoded = parseMapDataArrayFromCrushed(m)
    const loaded = buildupJsonFileMap(
      inflateBoardPiecesFromIds(decoded.boardPiecesEncodedArr),
      decoded.hexMap,
    )

    expect(loaded.hexMap).toEqual({
      ...infiniteHexMap,
      mapNotes: '',
      mapPortraitBase64: '',
    })
    expect(pieceDetails(loaded.boardPieces)).toEqual(
      pieceDetails(infinitePieces),
    )
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.dimensionsAdjusted).toBe(false)
    expect(Object.keys(loaded.boardHexes).length).toBeLessThan(20)
  })
})

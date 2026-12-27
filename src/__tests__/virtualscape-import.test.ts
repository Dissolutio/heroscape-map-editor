import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import buildupVSFileMap, {
  loadVirtualscapeFile,
  trimVirtualscapeMap,
} from '../data/buildupMap'
import {
  pieceCodes,
  virtualscapeLaurPillarBaseName,
  virtualscapeNamedPieceCodes,
  virtualscapeNamedPieceNames,
  virtualscapePieceCodesByID,
} from '../data/pieceCodes'
import {
  getCodeForVSPersonalTile,
  getHexoscapeLaurRotation,
  processVirtualScapeArrayBuffer,
  readVirtualscapeMapFile,
} from '../data/readVirtualscapeMapFile'
import { mapTableHexes } from '../data/fitMapToPieces'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { writeVirtualscapeMap } from '../data/writeVirtualscapeMapFile'
import { getVoidMatHexes } from '../data/voidMat'
import { isLaurAddonSupported } from '../data/laurAddonSupport'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { Pieces } from '../types'
import { hexUtilsOddRToCube } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'
import { warnAboutLoadedMap } from '../utils/warnAboutLoadedMap'

type VirtualscapeTileInput = {
  type: number
  rotation: number
  posX: number
  posY: number
  posZ: number
  glyphLetter?: number
  virtualscapeName?: string
}

function makeVirtualscapeFile(
  tiles: VirtualscapeTileInput[],
  name = 'Virtualscape import',
) {
  const tileLength = 4 + 8 + 16 + 1 + 4 + 4 + 4
  const buffer = new ArrayBuffer(
    48 +
      name.length * 2 +
      tiles.reduce(
        (length, tile) =>
          length +
          tileLength +
          (tile.virtualscapeName ? 4 + tile.virtualscapeName.length * 2 : 0),
        0,
      ),
  )
  const view = new DataView(buffer)
  let offset = 0
  const setInt32 = (value: number) => {
    view.setInt32(offset, value, true)
    offset += 4
  }
  const setFloat64 = (value: number) => {
    view.setFloat64(offset, value, true)
    offset += 8
  }
  const setEmptyCString = () => {
    view.setUint8(offset, 0xff)
    view.setUint16(offset + 1, 0xfffe, true)
    view.setUint8(offset + 3, 0)
    offset += 4
  }
  // Virtualscape marks every CString as UTF-16 with FF FE FF
  const setCString = (value: string) => {
    view.setUint8(offset++, 0xff)
    view.setUint16(offset, 0xfffe, true)
    offset += 2
    view.setUint8(offset++, value.length)
    for (const character of value) {
      view.setInt16(offset, character.charCodeAt(0), true)
      offset += 2
    }
  }

  setFloat64(0.0007)
  setCString(name)
  setEmptyCString()
  setEmptyCString()
  setInt32(0)
  setInt32(6)
  setInt32(80)
  setInt32(1)
  setInt32(0)
  setInt32(1)
  setInt32(tiles.length)

  for (const tile of tiles) {
    setInt32(tile.type)
    setFloat64(0.0003)
    setInt32(tile.rotation)
    setInt32(tile.posX)
    setInt32(tile.posY)
    setInt32(tile.posZ)
    view.setUint8(offset++, tile.glyphLetter ?? 84)
    setEmptyCString()
    setEmptyCString()
    view.setUint8(offset++, 0)
    view.setUint8(offset++, 0)
    view.setUint8(offset++, 0)
    view.setUint8(offset++, 0)
    if (tile.virtualscapeName) setCString(tile.virtualscapeName)
  }
  return new File([buffer], 'sample.hsc')
}

class MemoryFileReader {
  result: ArrayBuffer | null = null
  error: DOMException | null = null
  onloadend: (() => void) | null = null
  onerror: (() => void) | null = null

  readAsArrayBuffer(file: File) {
    void file.arrayBuffer().then((buffer) => {
      this.result = buffer
      this.onloadend?.()
    })
  }
}

async function importVirtualscapeTiles(tiles: VirtualscapeTileInput[]) {
  vi.stubGlobal('FileReader', MemoryFileReader)
  const map = await readVirtualscapeMapFile(makeVirtualscapeFile(tiles))
  return buildupVSFileMap(map.tiles, map.name)
}

async function importVirtualscapeFixture(name: string) {
  vi.stubGlobal('FileReader', MemoryFileReader)
  const file = new File(
    [readFileSync(new URL(`./fixtures/${name}`, import.meta.url))],
    name,
  )
  const map = await readVirtualscapeMapFile(file)
  return buildupVSFileMap(map.tiles, map.name)
}

async function loadVirtualscapeFixture(name: string) {
  vi.stubGlobal('FileReader', MemoryFileReader)
  const file = new File(
    [readFileSync(new URL(`./fixtures/${name}`, import.meta.url))],
    name,
  )
  return loadVirtualscapeFile(file)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Virtualscape binary import', () => {
  it('imports named glyphs from the Virtualscape tile fixture', () => {
    const fixture = processVirtualScapeArrayBuffer(
      Uint8Array.from(
        readFileSync(new URL('./fixtures/vs-all-tiles.hsc', import.meta.url)),
      ).buffer,
    )
    const glyphTiles = fixture.tiles.filter(
      ({ type }) => Math.floor(type / 1000) === 14,
    )
    const loaded = buildupVSFileMap(glyphTiles, fixture.name)

    expect(
      loaded.boardPieces.map(({ inventoryID }) => inventoryID).sort(),
    ).toEqual(
      [
        Pieces.glyphPower,
        'y10',
        'y12',
        'y13',
        'y14',
        'y15',
        'y16',
        'y17',
        'y18',
        'y19',
        'y20',
        'y21',
        'y23',
        'y24',
        'y25',
        'y5',
        'y6',
        'y7',
        'y8',
        'y9',
      ].sort(),
    )
  })

  it('distinguishes Swamp Underbrush from the Ticalla brush by glyph byte', async () => {
    const loaded = await importVirtualscapeTiles([
      {
        type: 24002,
        rotation: 2,
        posX: 2,
        posY: 2,
        posZ: 3,
        glyphLetter: 0,
      },
      {
        type: 24002,
        rotation: 4,
        posX: 8,
        posY: 2,
        posZ: 1,
        glyphLetter: 65,
      },
    ])

    expect(
      loaded.boardPieces
        .map(({ inventoryID, altitude, rotation }) => ({
          inventoryID,
          altitude,
          rotation,
        }))
        .sort((a, b) => a.inventoryID.localeCompare(b.inventoryID)),
    ).toEqual([
      { inventoryID: Pieces.swampBrush10, altitude: 3, rotation: 2 },
      { inventoryID: Pieces.brush9, altitude: 1, rotation: 4 },
    ])
  })

  it('falls back to the unknown power glyph for an unrecognized glyph byte', async () => {
    const loaded = await importVirtualscapeTiles([
      {
        type: 14065,
        rotation: 0,
        posX: 2,
        posY: 2,
        posZ: 0,
        glyphLetter: 66,
      },
    ])

    expect(loaded.boardPieces.map(({ inventoryID }) => inventoryID)).toEqual([
      Pieces.glyphPower,
    ])
  })

  it('retains short walls at distinct VirtualScape corner poses', async () => {
    const corners = [1, 3, 5, 7, 9, 11].map((rotation, index) => ({
      type: 28013,
      virtualscapeName: 'custom.aoa_short_wall',
      rotation,
      posX: 2 + index * 3,
      posY: 2,
      posZ: 1,
    }))
    const otherCornerAtSameOrigin = { ...corners[0], rotation: 3 }
    const distinct = [...corners, otherCornerAtSameOrigin]
    const loaded = await importVirtualscapeTiles([...distinct, corners[0]])

    expect(loaded.droppedPieces).toEqual([
      { inventoryID: Pieces.laurWallShort, reason: 'duplicate' },
    ])
    expect(
      loaded.boardPieces.map(({ pieceCoords, rotation }) => ({
        pieceCoords,
        rotation,
      })),
    ).toEqual(
      distinct.map(({ posX, posY, rotation }) => ({
        pieceCoords: hexUtilsOddRToCube(posX, posY),
        rotation: (4 + rotation / 2) % 6,
      })),
    )
  })

  it('drops duplicate tiles and reports one counted warning', async () => {
    const loaded = await importVirtualscapeTiles([
      { type: 1001, rotation: 0, posX: 2, posY: 2, posZ: 0 },
      { type: 1001, rotation: 0, posX: 2, posY: 2, posZ: 0 },
    ])
    const enqueueSnackbar = vi.fn()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    expect(loaded.boardPieces).toHaveLength(1)
    expect(loaded.droppedPieces).toEqual([
      { inventoryID: Pieces.grass1, reason: 'duplicate' },
    ])
    warnAboutLoadedMap(enqueueSnackbar, loaded)
    expect(enqueueSnackbar).toHaveBeenCalledTimes(1)
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Removed 1 duplicate piece stacked on top of others.',
      }),
    )
  })

  it('imports the named custom Void Marker', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const virtualscapeMap = await readVirtualscapeMapFile(
      makeVirtualscapeFile([
        {
          type: 28001,
          rotation: 4,
          posX: 2,
          posY: 2,
          posZ: 0,
          virtualscapeName: 'custom.void_1',
        },
      ]),
    )
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)

    expect(getCodeForVSPersonalTile(virtualscapeMap.tiles[0])).toBe(
      Pieces.voidMarker,
    )
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toMatchObject([
      { inventoryID: Pieces.voidMarker, altitude: 0, rotation: 4 },
    ])
    expect(
      Object.values(loaded.boardHexes).some(
        (hex) => hex.inventoryID === Pieces.voidMarker,
      ),
    ).toBe(false)
  })

  it('reads supported codes, preserving positions and rotations with no drops', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = makeVirtualscapeFile([
      { type: 1001, rotation: 2, posX: 1, posY: 3, posZ: 0 },
      { type: 2001, rotation: 5, posX: 4, posY: 2, posZ: 0 },
      { type: 3001, rotation: 3, posX: 6, posY: 4, posZ: 0 },
    ])

    const virtualscapeMap = await readVirtualscapeMapFile(file)
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)

    expect(virtualscapeMap).toMatchObject({
      version: 0.0007,
      name: 'Virtualscape import',
      tileCount: 3,
    })
    expect(virtualscapeMap.tiles.map((tile) => tile.type)).toEqual([
      1001, 2001, 3001,
    ])
    expect(pieceCodes['1001']).toBe(Pieces.grass1)
    expect(pieceCodes['2001']).toBe(Pieces.rock1)
    expect(pieceCodes['3001']).toBe(Pieces.sand1)
    expect(loaded.hexMap.name).toBe('Virtualscape import')
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toHaveLength(3)
    expect(
      loaded.boardPieces.map(
        ({ inventoryID, altitude, rotation, pieceCoords }) => ({
          inventoryID,
          altitude,
          rotation,
          pieceCoords,
        }),
      ),
    ).toEqual([
      {
        inventoryID: Pieces.grass1,
        altitude: 0,
        rotation: 2,
        pieceCoords: hexUtilsOddRToCube(1, 3),
      },
      {
        inventoryID: Pieces.rock1,
        altitude: 0,
        rotation: 5,
        pieceCoords: hexUtilsOddRToCube(4, 2),
      },
      {
        inventoryID: Pieces.sand1,
        altitude: 0,
        rotation: 3,
        pieceCoords: hexUtilsOddRToCube(6, 4),
      },
    ])
  })

  it('imports the additional Marvel ruins and concrete base codes', async () => {
    const variants = [
      [11008, Pieces.marvelNoUpper],
      [11009, Pieces.marvelNoUpperBroken],
      [11010, Pieces.concrete6],
    ] as const

    for (const [code, inventoryID] of variants) {
      expect(pieceCodes[String(code)]).toBe(inventoryID)
      const loaded = await importVirtualscapeTiles([
        {
          type: code,
          rotation: 0,
          posX: 2,
          posY: 2,
          posZ: 0,
        },
      ])
      expect(
        loaded.boardPieces.map(({ inventoryID }) => inventoryID),
      ).toContain(inventoryID)
      expect(loaded.droppedPieces).toEqual([])

      if (inventoryID !== Pieces.concrete6) {
        expect(
          loaded.boardPieces.some(
            (piece) =>
              piece.inventoryID === Pieces.concrete6 && piece.altitude === 0,
          ),
        ).toBe(true)
      }
    }
  })

  describe('Marvel Ruin levels', () => {
    // Virtualscape draws a Marvel Ruin's base itself and records the ruin at
    // its base's level. Hexoscape adds a Concrete-6 there, ruin one level up.
    const marvelCodes = [11006, 11007, 11008, 11009] as const
    const grassCode = Number(virtualscapePieceCodesByID[Pieces.grass1])
    const levels = (
      loaded: Awaited<ReturnType<typeof importVirtualscapeTiles>>,
    ) =>
      loaded.boardPieces
        .filter(({ inventoryID }) => inventoryID !== Pieces.grass1)
        .map(({ inventoryID, altitude }) => ({ inventoryID, altitude }))
        .sort((a, b) => a.altitude - b.altitude)

    it.each(marvelCodes)(
      'a %i on the table (posZ 0) imports as Concrete-6 at 0 and the ruin at 1, all supported',
      async (code) => {
        const loaded = await importVirtualscapeTiles([
          { type: code, rotation: 0, posX: 4, posY: 4, posZ: 0 },
        ])
        expect(loaded.droppedPieces).toEqual([])
        expect(levels(loaded)).toEqual([
          { inventoryID: Pieces.concrete6, altitude: 0 },
          { inventoryID: pieceCodes[String(code)], altitude: 1 },
        ])
        expect(getUnsupportedPieceUIDs(loaded)).toEqual([])
        expect(
          rebuildBoardStateFromPieces(loaded.boardPieces).conflictedPieceUIDs,
        ).toEqual([])
      },
    )

    it.each(marvelCodes)(
      'a %i on level-2 land (posZ 2) sits on the land, all supported',
      async (code) => {
        // Two layers of grass under the whole area: surfaces at level 2.
        const land = Array.from({ length: 10 }, (_, x) =>
          Array.from({ length: 10 }, (_, y) =>
            [0, 1].map((posZ) => ({
              type: grassCode,
              rotation: 0,
              posX: x,
              posY: y,
              posZ,
            })),
          ),
        ).flat(2)
        const loaded = await importVirtualscapeTiles([
          ...land,
          { type: code, rotation: 0, posX: 4, posY: 4, posZ: 2 },
        ])
        expect(loaded.droppedPieces).toEqual([])
        expect(levels(loaded)).toEqual([
          { inventoryID: Pieces.concrete6, altitude: 2 },
          { inventoryID: pieceCodes[String(code)], altitude: 3 },
        ])
        expect(getUnsupportedPieceUIDs(loaded)).toEqual([])
        expect(
          rebuildBoardStateFromPieces(loaded.boardPieces).conflictedPieceUIDs,
        ).toEqual([])
      },
    )
  })

  it('imports the complete Virtualscape tile catalogue with an exact drop list', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = new File(
      [readFileSync(new URL('./fixtures/vs-all-tiles.hsc', import.meta.url))],
      'vs-all-tiles.hsc',
    )
    const map = await readVirtualscapeMapFile(file)
    const loaded = buildupVSFileMap(map.tiles, map.name)

    expect(map.tileCount).toBe(211)
    expect(map.tiles.filter((tile) => tile.virtualscapeName)).toHaveLength(75)
    expect(
      new Set(
        map.tiles
          .filter((tile) => tile.virtualscapeName)
          .map((tile) => tile.virtualscapeName),
      ).size,
    ).toBe(61)
    expect(
      loaded.droppedPieces.map(({ inventoryID }) => inventoryID).sort(),
    ).toEqual(['16403'])
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const enqueueSnackbar = vi.fn()
    warnAboutLoadedMap(enqueueSnackbar, loaded)
    expect(enqueueSnackbar).toHaveBeenCalledTimes(1)
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          "Skipped 1 unknown piece (16403). Updating the app may let you load unknown pieces. 1 piece isn't held up. It's marked in amber.",
        variant: 'warning',
        persist: true,
      }),
    )
    for (const name of new Set(
      map.tiles
        .filter((tile) => tile.virtualscapeName)
        .map((tile) => tile.virtualscapeName),
    )) {
      expect(
        virtualscapeNamedPieceCodes[name] ||
          name === virtualscapeLaurPillarBaseName ||
          loaded.droppedPieces.some((piece) => piece.inventoryID === name),
      ).toBeTruthy()
    }

    const markers = loaded.hexMap.objectiveMarkers ?? []
    expect(
      markers.map((marker) => ({
        number: marker.content.kind === 'number' ? marker.content.value : null,
        name: marker.name,
      })),
    ).toEqual(
      Array.from({ length: 6 }, (_, index) => ({
        number: index + 1,
        name: `Objective ${index + 1}`,
      })),
    )

    const conflicts = rebuildBoardStateFromPieces(loaded.boardPieces)
      .conflictedPieceUIDs.map(
        (uid) =>
          loaded.boardPieces.find((piece) => piece.uid === uid)?.inventoryID,
      )
      .sort()
    const unsupported = getUnsupportedPieceUIDs({
      boardPieces: loaded.boardPieces,
      boardHexes: loaded.boardHexes,
    })
      .map(
        (uid) =>
          loaded.boardPieces.find((piece) => piece.uid === uid)?.inventoryID,
      )
      .sort()
    // The Laur ruin and glyph are clear because the ruin occupies blocked
    // hexes, not the glyph's center cell; the y0 glyph only shares land
    // support. Ship and obstacle center-cell conflicts remain. With the ship
    // and wall anchors from #446, the
    // Concrete-6, outcrop, road and Ship Bow no longer collide. Another
    // Concrete-6 fits in the free hex past a road wall's end. The rope ladder
    // clears the table
    // and the Wood-2 when mounted from the intended side of the edge.
    // The long wall and corner-angle short wall project into the same hex.
    // Three castle walls stand directly on their bases: no conflict.
    const castlePairs = loaded.boardPieces
      .filter(({ inventoryID }) => /^cw[ecs]$/.test(inventoryID))
      .map((wall) => [
        wall.inventoryID,
        loaded.boardPieces.find(
          (base) =>
            /^cb[ecs]$/.test(base.inventoryID) &&
            base.altitude === wall.altitude - 1 &&
            base.pieceCoords.q === wall.pieceCoords.q &&
            base.pieceCoords.r === wall.pieceCoords.r,
        )?.inventoryID,
      ])
      .filter(([, base]) => base)
      .sort()
    expect(castlePairs).toEqual([
      ['cwc', 'cbc'],
      ['cwe', 'cbe'],
      ['cws', 'cbs'],
    ])
    expect(conflicts).toEqual(['fw', 'fw', 'lwl', 'lws'])
    // The short wall lacks its required support features.
    expect(unsupported).toEqual(['lws'])
  })

  it('keeps forward and reverse Virtualscape piece mappings together', () => {
    expect(virtualscapeNamedPieceCodes['core.sand_24']).toBe(Pieces.sand24)
    expect(virtualscapeNamedPieceNames[Pieces.sand24]).toBe('core.sand_24')
    expect(virtualscapePieceCodesByID[Pieces.water1]).toBe('4001')
  })

  it('keeps Laur walls mounted on both fitted pillar variants from VirtualScape', async () => {
    const loaded = await importVirtualscapeFixture(
      'virtualscape-fitted-laur-pillars.hsc',
    )
    expect(loaded.droppedPieces).toEqual([])
    for (const [inventoryID, x, rotation] of [
      [Pieces.laurWallSquarePillar, 8, 4],
      [Pieces.laurWallTrianglePillar, 16, 1.5],
    ] as const) {
      const attachment = {
        pieceCoords: hexUtilsOddRToCube(x, 6),
        altitude: 1,
        rotation,
      }
      expect(loaded.boardPieces).toContainEqual(
        expect.objectContaining({
          ...attachment,
          inventoryID,
        }),
      )
      expect(loaded.boardPieces).toContainEqual(
        expect.objectContaining({
          ...attachment,
          inventoryID: Pieces.laurWallRuin1,
        }),
      )
    }
    expect(getUnsupportedPieceUIDs(loaded)).toEqual([])

    // Hexoscape already writes the equivalent separate pillar and base records.
    const { buffer, skipped } = writeVirtualscapeMap(
      loaded.hexMap,
      loaded.boardPieces,
    )
    expect(skipped).toEqual([])
    const map = processVirtualScapeArrayBuffer(buffer)
    const reloaded = buildupVSFileMap(map.tiles, map.name)
    expect(reloaded.droppedPieces).toEqual([])
    expect(getUnsupportedPieceUIDs(reloaded)).toEqual([])
    const poses = (pieces: typeof loaded.boardPieces) =>
      pieces
        .map(({ inventoryID, pieceCoords, altitude, rotation }) =>
          JSON.stringify([inventoryID, pieceCoords, altitude, rotation]),
        )
        .sort()
    expect(poses(reloaded.boardPieces)).toEqual(poses(loaded.boardPieces))
  })

  it('detects rock intersecting a VirtualScape short wall aimed at a corner', async () => {
    const loaded = await importVirtualscapeFixture(
      'virtualscape-short-wall-corner-clearance.hsc',
    )
    expect(loaded.droppedPieces).toEqual([])
    const wall = loaded.boardPieces.find(
      ({ inventoryID }) => inventoryID === Pieces.laurWallShort,
    )
    expect(wall?.rotation).toBe(4.5)
    const conflicted = rebuildBoardStateFromPieces(
      loaded.boardPieces,
    ).conflictedPieceUIDs
    expect(conflicted).toContain(wall?.uid)
    const terrainAtTheCorner = loaded.boardPieces.filter(
      ({ inventoryID, altitude }) =>
        inventoryID === Pieces.rock1 && altitude > 0,
    )
    expect(terrainAtTheCorner.some(({ uid }) => conflicted.includes(uid))).toBe(
      true,
    )
  })

  it('converts Laur tile rotations to Hexoscape port orientations', () => {
    expect(getHexoscapeLaurRotation(Pieces.laurWallSquarePillar, 1)).toBe(5)
    expect(getHexoscapeLaurRotation(Pieces.laurWallTrianglePillar, 10)).toBe(
      0.5,
    )
    expect(getHexoscapeLaurRotation(Pieces.laurWallRuin3, 0)).toBe(4)
    expect(getHexoscapeLaurRotation(Pieces.laurWallShort, 11)).toBe(3.5)
    expect(getHexoscapeLaurRotation(Pieces.laurWallLong, 1)).toBe(0.5)
    expect(getHexoscapeLaurRotation(Pieces.laurWallArch, 2)).toBe(1.5)
  })

  it('imports Laur and Ticalla jungle to their distinct pieces', async () => {
    const laur = await importVirtualscapeFixture('vs-laur-jungle.hsc')
    const ticalla = await importVirtualscapeFixture('vs-ticalla-jungle.hsc')

    expect(laur.boardPieces.map(({ inventoryID }) => inventoryID)).toEqual([
      Pieces.laurPalm13,
      Pieces.laurPalm14,
      Pieces.laurPalm15,
      Pieces.laurBrush10,
    ])
    expect(ticalla.boardPieces.map(({ inventoryID }) => inventoryID)).toEqual([
      Pieces.palm14,
      Pieces.palm15,
      Pieces.palm16,
      Pieces.brush9,
    ])
    expect(laur.droppedPieces).toEqual([])
    expect(ticalla.droppedPieces).toEqual([])
  })

  it('imports every Laur add-on at its Virtualscape default orientation', async () => {
    const loaded = await importVirtualscapeFixture('vs-laur-addons-default.hsc')

    expect(
      loaded.boardPieces
        .map(({ inventoryID, rotation }) => [inventoryID, rotation])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
    ).toEqual([
      [Pieces.laurWallArch, 5.5],
      [Pieces.laurWallLong, 5.5],
      [Pieces.laurWallRuin1, 4],
      [Pieces.laurWallRuin2, 4],
      [Pieces.laurWallRuin3, 4],
      [Pieces.laurWallShort, 4],
    ])
    expect(loaded.droppedPieces).toEqual([])
  })

  it('trims the Virtualscape import cushion without an extra map load', async () => {
    const imported = await importVirtualscapeFixture('vs-ticalla-jungle.hsc')
    const trimmed = trimVirtualscapeMap(imported)
    const rows = trimmed.boardPieces.map(({ pieceCoords }) => pieceCoords.r)
    const columns = trimmed.boardPieces.map(
      ({ pieceCoords }) => pieceCoords.q + Math.floor(pieceCoords.r / 2),
    )

    expect(trimmed.hexMap.length).toBe(1)
    expect(trimmed.hexMap.width).toBe(4)
    expect(Math.min(...rows)).toBe(0)
    expect(Math.min(...columns)).toBe(0)
    expect(trimmed.droppedPieces).toEqual([])
    expect(trimmed.boardPieces.map(({ pieceCoords }) => pieceCoords.r)).toEqual(
      [0, 0, 0, 0],
    )
  })

  it('loads the single Void Mat fixture with its full footprint', async () => {
    const result = await loadVirtualscapeFixture('vs-void-mat-single.hsc')
    if (!result.ok) throw new Error('Expected a supported Virtualscape file')

    const { loadedMap, virtualscapeMap } = result
    const mat = loadedMap.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.voidMat,
    )
    const initial = buildupVSFileMap(
      virtualscapeMap.tiles,
      virtualscapeMap.name,
    )
    const initialMat = initial.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.voidMat,
    )
    const grass = loadedMap.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.grass1,
    )
    const initialGrass = initial.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.grass1,
    )

    expect(virtualscapeMap.tileCount).toBe(2)
    expect(
      loadedMap.boardPieces.map(({ inventoryID }) => inventoryID).sort(),
    ).toEqual([Pieces.grass1, Pieces.voidMat].sort())
    expect(loadedMap.droppedPieces).toEqual([])
    expect(mat).toBeDefined()
    expect(grass).toBeDefined()
    expect(initialMat).toBeDefined()
    expect(initialGrass).toBeDefined()

    if (!mat || !grass || !initialMat || !initialGrass) return

    const shift = {
      q: mat.pieceCoords.q - initialMat.pieceCoords.q,
      r: mat.pieceCoords.r - initialMat.pieceCoords.r,
      s: mat.pieceCoords.s - initialMat.pieceCoords.s,
    }
    expect({
      q: grass.pieceCoords.q - initialGrass.pieceCoords.q,
      r: grass.pieceCoords.r - initialGrass.pieceCoords.r,
      s: grass.pieceCoords.s - initialGrass.pieceCoords.s,
    }).toEqual(shift)
    expect(
      getVoidMatHexes(mat).every((hex) =>
        mapTableHexes(loadedMap.hexMap).has(
          genBoardHexID({ ...hex, altitude: 0 }),
        ),
      ),
    ).toBe(true)
  })

  it('keeps Void Markers through the UI loader', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = makeVirtualscapeFile([
      {
        type: 28001,
        rotation: 0,
        posX: 1,
        posY: 1,
        posZ: 0,
        virtualscapeName: 'custom.void_1',
      },
      { type: 1001, rotation: 0, posX: 0, posY: 0, posZ: 0 },
    ])
    const result = await loadVirtualscapeFile(file)
    if (!result.ok) throw new Error('Expected a supported Virtualscape file')

    const marker = result.loadedMap.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.voidMarker,
    )
    expect(marker).toBeDefined()
    expect(
      result.loadedMap.boardPieces.filter(
        (piece) => piece.inventoryID === Pieces.grass1,
      ),
    ).toHaveLength(1)
    expect(result.loadedMap.droppedPieces).toEqual([])
    if (!marker) return
    expect(
      mapTableHexes(result.loadedMap.hexMap).has(
        genBoardHexID({ ...marker.pieceCoords, altitude: 0 }),
      ),
    ).toBe(true)
  })

  it.each(['void-mat-templates.hsc', 'void-and-pylons-example.hsc'])(
    'keeps every Void Mat from %s through the UI loader',
    async (name) => {
      const result = await loadVirtualscapeFixture(name)
      if (!result.ok) throw new Error('Expected a supported Virtualscape file')

      const expectedCount = result.virtualscapeMap.tiles.filter(
        (tile) => tile.virtualscapeName === 'core.void_mat',
      ).length
      const mats = result.loadedMap.boardPieces.filter(
        (piece) => piece.inventoryID === Pieces.voidMat,
      )
      const droppedMats = result.loadedMap.droppedPieces.filter(
        (piece) =>
          piece.reason === 'duplicate' && piece.inventoryID === Pieces.voidMat,
      )

      expect(expectedCount).toBeGreaterThan(0)
      expect(mats.length + droppedMats.length).toBe(expectedCount)
      const tableHexes = mapTableHexes(result.loadedMap.hexMap)
      for (const mat of mats) {
        expect(
          getVoidMatHexes(mat).every((hex) =>
            tableHexes.has(genBoardHexID({ ...hex, altitude: 0 })),
          ),
        ).toBe(true)
      }
    },
  )

  it('imports Water 2 as two Water 1 pieces', async () => {
    const loaded = await importVirtualscapeTiles([
      { type: 1001, rotation: 0, posX: 2, posY: 2, posZ: 0 },
      { type: 4002, rotation: 0, posX: 2, posY: 2, posZ: 1 },
    ])

    const waterPieces = loaded.boardPieces.filter(
      (piece) => piece.inventoryID === Pieces.water1,
    )
    expect(waterPieces).toHaveLength(2)
    expect(waterPieces[0].pieceCoords).toEqual(waterPieces[1].pieceCoords)
  })

  it('normalizes Laur pillar bases and keeps supported add-ons at pillar level', async () => {
    const shared = { rotation: 0, posX: 2, posY: 2 }
    const grass = { type: 1001, ...shared, posZ: 0 }
    const addon = {
      type: 28010,
      ...shared,
      rotation: 0,
      posZ: 2,
      virtualscapeName: 'custom.aoa_ruined_wall',
    }
    const withBase = await importVirtualscapeTiles([
      grass,
      {
        type: 28009,
        ...shared,
        posZ: 1,
        virtualscapeName: virtualscapeLaurPillarBaseName,
      },
      {
        type: 28008,
        ...shared,
        posZ: 2,
        virtualscapeName: 'custom.aoa_pillar',
      },
      addon,
    ])
    const pairedPillar = withBase.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.laurWallSquarePillar,
    )
    const pairedAddon = withBase.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.laurWallRuin1,
    )
    expect(pairedPillar?.altitude).toBe(1)
    expect(pairedAddon?.altitude).toBe(1)
    expect(withBase.droppedPieces).toEqual([])
    expect(
      pairedAddon &&
        isLaurAddonSupported(
          { boardPieces: withBase.boardPieces },
          pairedAddon,
        ),
    ).toBe('supported')

    const withoutBase = await importVirtualscapeTiles([
      grass,
      {
        type: 28008,
        ...shared,
        posZ: 1,
        virtualscapeName: 'custom.aoa_pillar',
      },
      {
        ...addon,
        posZ: 1,
      },
    ])
    const standalonePillar = withoutBase.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.laurWallSquarePillar,
    )
    const standaloneAddon = withoutBase.boardPieces.find(
      (piece) => piece.inventoryID === Pieces.laurWallRuin1,
    )
    expect(standalonePillar?.altitude).toBe(1)
    expect(standaloneAddon?.altitude).toBe(1)
    expect(
      standaloneAddon &&
        isLaurAddonSupported(
          { boardPieces: withoutBase.boardPieces },
          standaloneAddon,
        ),
    ).toBe('supported')

    const baseAlone = await importVirtualscapeTiles([
      grass,
      {
        type: 28009,
        ...shared,
        posZ: 1,
        virtualscapeName: virtualscapeLaurPillarBaseName,
      },
    ])
    expect(baseAlone.boardPieces).toHaveLength(1)
    expect(baseAlone.droppedPieces).toEqual([
      { inventoryID: virtualscapeLaurPillarBaseName, reason: 'unknown' },
    ])
  })

  it.each([
    [0, 9, 8],
    [1, 8, 9],
    [2, 7, 9],
    [3, 7, 8],
    [4, 7, 7],
    [5, 8, 7],
  ])(
    'mounts native rope ladder rotation %i on top of its cliff and exports the hanging-side anchor',
    async (rotation, cliffX, cliffY) => {
      const tile = {
        type: 28063,
        virtualscapeName: 'core.shov_rope_ladder',
        posX: 8,
        posY: 8,
        posZ: 2,
        rotation,
      }
      const cliff = Array.from({ length: 8 }, (_, posZ) => ({
        type: 2001,
        posX: cliffX,
        posY: cliffY,
        posZ,
        rotation: 0,
      }))
      const loaded = await importVirtualscapeTiles([...cliff, tile])

      expect(
        loaded.boardPieces.find(
          (piece) => piece.inventoryID === Pieces.ropeLadder,
        ),
      ).toMatchObject({
        pieceCoords: hexUtilsOddRToCube(cliffX, cliffY),
        altitude: 7,
        rotation: (rotation + 3) % 6,
      })
      expect(getUnsupportedPieceUIDs(loaded)).toEqual([])
      expect(
        rebuildBoardStateFromPieces(loaded.boardPieces).conflictedPieceUIDs,
      ).toEqual([])

      const { buffer, skipped } = writeVirtualscapeMap(
        loaded.hexMap,
        loaded.boardPieces,
      )
      expect(skipped).toEqual([])
      const exported = processVirtualScapeArrayBuffer(buffer)
      expect(
        exported.tiles.find(
          (piece) => piece.virtualscapeName === tile.virtualscapeName,
        ),
      ).toMatchObject(tile)
    },
  )

  it('imports castle walls at the same height with or without a base', async () => {
    const shared = { rotation: 0, posX: 2, posY: 2 }
    const grass = { type: 1001, ...shared, posZ: 0 }
    const withBase = await importVirtualscapeTiles([
      grass,
      { type: 16101, ...shared, posZ: 1 },
      { type: 16202, ...shared, posZ: 2 },
    ])
    const withoutBase = await importVirtualscapeTiles([
      grass,
      { type: 16202, ...shared, posZ: 1 },
    ])
    const wallOrigin = (loaded: typeof withBase) => {
      const wall = loaded.boardPieces.find(
        (piece) => piece.inventoryID === Pieces.castleWallStraight,
      )
      return Object.values(loaded.boardHexes).find(
        (hex) => hex.boardPieceUID === wall?.uid && hex.isObstacleOrigin,
      )
    }

    expect(wallOrigin(withBase)?.altitude).toBe(
      wallOrigin(withoutBase)?.altitude,
    )
    expect(wallOrigin(withBase)?.obstacleHeight).toBe(
      wallOrigin(withoutBase)?.obstacleHeight,
    )
  })

  it('imports the named Void and Pylons fixture with supported shields', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = new File(
      [
        readFileSync(
          new URL('./fixtures/void-and-pylons-example.hsc', import.meta.url),
        ),
      ],
      'void-and-pylons-example.hsc',
    )
    const virtualscapeMap = await readVirtualscapeMapFile(file)
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)
    const count = (inventoryID: string) =>
      loaded.boardPieces.filter((piece) => piece.inventoryID === inventoryID)
        .length

    expect(virtualscapeMap).toMatchObject({
      version: 0.0007,
      tileCount: 33,
    })
    expect(
      virtualscapeMap.tiles.slice(0, 10).map((tile) => tile.virtualscapeName),
    ).toEqual(Array(10).fill('core.void_mat'))
    expect(virtualscapeMap.tiles[12].virtualscapeName).toBe('custom.pylon_2way')
    expect(getCodeForVSPersonalTile(virtualscapeMap.tiles[12])).toBe(
      Pieces.twoWayPylon,
    )
    expect({
      grass24: count(Pieces.grass24),
      voidMats: count(Pieces.voidMat),
      twoWayPylons: count(Pieces.twoWayPylon),
      threeWayPylons: count(Pieces.threeWayPylon),
      shields: count(Pieces.deflectorShield),
    }).toEqual({
      grass24: 2,
      voidMats: 10,
      twoWayPylons: 5,
      threeWayPylons: 7,
      shields: 9,
    })
    expect(loaded.droppedPieces).toEqual([])

    for (const [name, inventoryID] of [
      ['custom.pylon_2way', Pieces.twoWayPylon],
      ['custom.pylon_3way', Pieces.threeWayPylon],
    ] as const) {
      expect(
        loaded.boardPieces
          .filter((piece) => piece.inventoryID === inventoryID)
          .map((piece) => piece.rotation)
          .sort((a, b) => a - b),
      ).toEqual(
        virtualscapeMap.tiles
          .filter((tile) => tile.virtualscapeName === name)
          .map((tile) => tile.rotation)
          .sort((a, b) => a - b),
      )
    }

    const shields = loaded.boardPieces.filter(
      (piece) => piece.inventoryID === Pieces.deflectorShield,
    )
    expect(shields.map((piece) => piece.rotation)).toEqual([
      5.5, 5.5, 4.5, 0.5, 1.5, 4.5, 0.5, 2.5, 4.5,
    ])
    for (const shield of shields) {
      expect(
        isLaurAddonSupported({ boardPieces: loaded.boardPieces }, shield),
      ).toBe('supported')
    }
    expect(
      getUnsupportedPieceUIDs({
        boardPieces: loaded.boardPieces,
        boardHexes: loaded.boardHexes,
      }),
    ).toEqual([])
    expect(
      rebuildBoardStateFromPieces(loaded.boardPieces).conflictedPieceUIDs,
    ).toEqual([])
  })

  it('anchors Void Mats at the top-left hex of their ring', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = new File(
      [
        readFileSync(
          new URL('./fixtures/void-and-pylons-example.hsc', import.meta.url),
        ),
      ],
      'void-and-pylons-example.hsc',
    )
    const virtualscapeMap = await readVirtualscapeMapFile(file)
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)
    const mats = loaded.boardPieces.filter(
      (piece) => piece.inventoryID === Pieces.voidMat,
    )

    expect(
      mats.slice(0, 6).map(({ pieceCoords, rotation }) => ({
        pieceCoords,
        rotation,
      })),
    ).toEqual([
      { pieceCoords: { q: 8, r: 5, s: -13 }, rotation: 0 },
      { pieceCoords: { q: 15, r: 5, s: -20 }, rotation: 1 },
      { pieceCoords: { q: 22, r: 7, s: -29 }, rotation: 2 },
      { pieceCoords: { q: 27, r: 9, s: -36 }, rotation: 3 },
      { pieceCoords: { q: 32, r: 8, s: -40 }, rotation: 4 },
      { pieceCoords: { q: 39, r: 6, s: -45 }, rotation: 5 },
    ])
  })

  it('puts each Void Mat on the hexes marked', async () => {
    // VoidMatTemplates.hsc: one mat at each Virtualscape rotation
    // (0, 1, 2), lava on the hex he clicked, water on the 14 full hexes and
    // Wellspring Water on the ring of half hexes.
    vi.stubGlobal('FileReader', MemoryFileReader)
    const file = new File(
      [
        readFileSync(
          new URL('./fixtures/void-mat-templates.hsc', import.meta.url),
        ),
      ],
      'void-mat-templates.hsc',
    )
    const virtualscapeMap = await readVirtualscapeMapFile(file)
    const key = ({ q, r }: { q: number; r: number }) => `${q},${r}`
    const waterHexes = new Set(
      virtualscapeMap.tiles
        .filter((tile) => tile.type === 4001)
        .map((tile) => key(hexUtilsOddRToCube(tile.posX, tile.posY))),
    )
    expect(waterHexes.size).toBe(42)

    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)
    const mats = loaded.boardPieces.filter(
      (piece) => piece.inventoryID === Pieces.voidMat,
    )
    const rotations = [...new Set(mats.map((mat) => mat.rotation))].sort()
    expect(rotations).toEqual([0, 1, 2])
    const footprint = new Set(mats.flatMap((mat) => getVoidMatHexes(mat)))
    expect(new Set([...footprint].map(key))).toEqual(waterHexes)
  })

  it('drops and warns with the name for an unknown named tile', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const virtualscapeMap = await readVirtualscapeMapFile(
      makeVirtualscapeFile([
        {
          type: 28091,
          rotation: 0,
          posX: 2,
          posY: 2,
          posZ: 0,
          virtualscapeName: 'custom.unknown_tile',
        },
      ]),
    )
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)

    expect(loaded.boardPieces).toEqual([])
    expect(loaded.droppedPieces).toEqual([
      { inventoryID: 'custom.unknown_tile', reason: 'unknown' },
    ])

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const enqueueSnackbar = vi.fn()
    warnAboutLoadedMap(enqueueSnackbar, loaded)
    expect(enqueueSnackbar).toHaveBeenCalledOnce()
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          'Skipped 1 unknown piece (custom.unknown_tile). Updating the app may let you load unknown pieces.',
        variant: 'warning',
      }),
    )
  })

  it('merges a hand-placed base beneath a built-in outcrop on import', async () => {
    const loaded = await importVirtualscapeTiles([
      { type: 25001, rotation: 0, posX: 2, posY: 2, posZ: 0 },
      { type: 27001, rotation: 0, posX: 2, posY: 2, posZ: 1 },
    ])
    expect(loaded.boardPieces).toHaveLength(1)
    expect(loaded.boardPieces[0]).toMatchObject({
      inventoryID: Pieces.outcrop1,
      altitude: 0,
    })
    expect(loaded.mergedSeatedBaseCount).toBe(1)
  })

  it('drops and warns for unknown Virtualscape codes without crashing', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const virtualscapeMap = await readVirtualscapeMapFile(
      makeVirtualscapeFile([
        { type: 987654, rotation: 0, posX: 2, posY: 2, posZ: 0 },
      ]),
    )
    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)

    expect(loaded.boardPieces).toEqual([])
    expect(loaded).toHaveProperty('droppedPieces', [
      { inventoryID: '987654', reason: 'unknown' },
    ])

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const enqueueSnackbar = vi.fn()
    warnAboutLoadedMap(enqueueSnackbar, loaded)
    expect(enqueueSnackbar).toHaveBeenCalledOnce()
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          'Skipped 1 unknown piece (987654). Updating the app may let you load unknown pieces.',
        variant: 'warning',
      }),
    )
  })

  it('loads known pieces and reports unknown codes from a mixed file', async () => {
    vi.stubGlobal('FileReader', MemoryFileReader)
    const virtualscapeMap = await readVirtualscapeMapFile(
      makeVirtualscapeFile([
        { type: 1001, rotation: 2, posX: 1, posY: 3, posZ: 0 },
        { type: 987654, rotation: 0, posX: 4, posY: 2, posZ: 0 },
      ]),
    )

    const loaded = buildupVSFileMap(virtualscapeMap.tiles, virtualscapeMap.name)

    expect(loaded.boardPieces).toHaveLength(1)
    expect(loaded.boardPieces[0]).toMatchObject({
      inventoryID: Pieces.grass1,
      rotation: 2,
      pieceCoords: hexUtilsOddRToCube(1, 3),
    })
    expect(loaded.droppedPieces).toEqual([
      { inventoryID: '987654', reason: 'unknown' },
    ])

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const enqueueSnackbar = vi.fn()
    warnAboutLoadedMap(enqueueSnackbar, loaded)
    expect(enqueueSnackbar).toHaveBeenCalledOnce()
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({
        message:
          'Skipped 1 unknown piece (987654). Updating the app may let you load unknown pieces.',
        variant: 'warning',
      }),
    )
  })
})

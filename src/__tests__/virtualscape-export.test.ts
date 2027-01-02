import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import buildupVSFileMap, { buildupJsonFileMap } from '../data/buildupMap'
import {
  pieceCodes,
  virtualscapeLaurPillarBaseName,
  virtualscapeNamedPieceCodes,
  virtualscapePieceCodesByID,
} from '../data/pieceCodes'
import {
  getHexoscapeLaurRotation,
  getHexoscapeRopeLadderAltitude,
  processVirtualScapeArrayBuffer,
  getVirtualscapeLaurRotation,
  getVirtualscapeLadderBattlementRotation,
  getVirtualscapeRopeLadderAltitude,
  getVirtualscapeShieldRotation,
} from '../data/readVirtualscapeMapFile'
import { getVirtualscapeAnchorOffset } from '../data/rotationTransforms'
import { piecesSoFar } from '../data/pieces'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { getPortAddonEnds } from '../data/portPieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { virtualscapeTileMetadata } from '../data/virtualscapeTileMetadata'
import { writeVirtualscapeMap } from '../data/writeVirtualscapeMapFile'
import type { BoardPiece, HexMap, MapFileState } from '../types'
import { Pieces } from '../types'
import { hexUtilsCubeToOddR, hexUtilsOddRToCube } from '../utils/hex-utils'

const map: HexMap = {
  id: 'vs-export-test',
  name: 'Café 日本語 Map',
  author: 'Zoë Müller',
  shape: 'rectangle',
  length: 20,
  width: 20,
  mapNotes: 'Scenario — preserve the notes exactly.',
}

function makePiece(
  inventoryID: string,
  pieceCoords = { q: 2, r: 4, s: -6 },
  altitude = 0,
  rotation = 0,
  uid = `${inventoryID}-${rotation}`,
): BoardPiece {
  return { uid, inventoryID, pieceCoords, altitude, rotation }
}

function importWrittenMap(sourceMap: HexMap, boardPieces: BoardPiece[]) {
  const { buffer, skipped } = writeVirtualscapeMap(sourceMap, boardPieces)
  const parsed = processVirtualScapeArrayBuffer(buffer)
  const loaded = buildupVSFileMap(
    parsed.tiles,
    parsed.name,
    parsed.author,
    parsed.scenario,
  )
  return { parsed, loaded, skipped }
}

function pieceValues(boardPieces: BoardPiece[]) {
  return boardPieces
    .map(({ inventoryID, altitude, rotation, pieceCoords }) => ({
      inventoryID,
      altitude,
      rotation,
      pieceCoords,
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}

function expectSameLayoutWithTranslation(
  actual: BoardPiece[],
  expected: BoardPiece[],
) {
  const key = ({ inventoryID, altitude, rotation }: BoardPiece) =>
    `${inventoryID}:${altitude}:${rotation}`
  const actualByKey = new Map(actual.map((piece) => [key(piece), piece]))
  const firstExpected = expected[0]
  const firstActual = firstExpected
    ? actualByKey.get(key(firstExpected))
    : undefined

  expect([...actualByKey.keys()].sort()).toEqual(expected.map(key).sort())
  expect(firstActual).toBeDefined()
  if (!firstExpected || !firstActual) return

  const offset = {
    q: firstActual.pieceCoords.q - firstExpected.pieceCoords.q,
    r: firstActual.pieceCoords.r - firstExpected.pieceCoords.r,
    s: firstActual.pieceCoords.s - firstExpected.pieceCoords.s,
  }
  for (const piece of expected) {
    const translated = actualByKey.get(key(piece))
    expect(translated).toBeDefined()
    if (!translated) continue
    expect(translated.pieceCoords).toEqual({
      q: piece.pieceCoords.q + offset.q,
      r: piece.pieceCoords.r + offset.r,
      s: piece.pieceCoords.s + offset.s,
    })
  }
}

const fixtureBytes = (name: string) =>
  Uint8Array.from(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)))
    .buffer

describe('Virtualscape binary export', () => {
  it('round-trips map metadata, Unicode text, and ordinary coordinates', () => {
    const piece = makePiece(Pieces.grass1)
    const { parsed, loaded, skipped } = importWrittenMap(map, [piece])

    expect(skipped).toEqual([])
    expect(parsed).toMatchObject({
      version: 0.0007,
      name: map.name,
      author: map.author,
      scenario: map.mapNotes,
      tileCount: 1,
    })
    expect(loaded.hexMap).toMatchObject({
      name: map.name,
      author: map.author,
      mapNotes: map.mapNotes,
    })
    expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues([piece]))
  })

  it('round-trips missing map name and author as empty strings', () => {
    const mapWithoutMetadata = {
      ...map,
      name: undefined,
      author: undefined,
    } as unknown as HexMap
    const { parsed, loaded, skipped } = importWrittenMap(mapWithoutMetadata, [])

    expect(skipped).toEqual([])
    expect(parsed).toMatchObject({
      name: '',
      author: '',
      tileCount: 0,
    })
    expect(loaded.boardPieces).toEqual([])
  })

  it('shifts negative rows and columns while preserving the four-hex layout', () => {
    const positions = [
      { inventoryID: Pieces.grass1, x: 2, y: 2 },
      { inventoryID: Pieces.rock1, x: -2, y: 2 },
      { inventoryID: Pieces.sand1, x: 2, y: -2 },
      { inventoryID: Pieces.water1, x: -2, y: -2 },
    ]
    const pieces = positions.map(({ inventoryID, x, y }) =>
      makePiece(
        inventoryID,
        hexUtilsOddRToCube(x, y),
        0,
        0,
        `${inventoryID}-${x}-${y}`,
      ),
    )
    const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

    expect(skipped).toEqual([])
    expect(parsed.tiles.map(({ posX, posY }) => [posX, posY])).toEqual([
      [4, 4],
      [0, 4],
      [4, 0],
      [0, 0],
    ])
    expect(parsed.tiles.every(({ posX, posY }) => posX >= 0 && posY >= 0)).toBe(
      true,
    )
    expect(
      loaded.boardPieces.map(({ inventoryID }) => inventoryID).sort(),
    ).toEqual(positions.map(({ inventoryID }) => inventoryID).sort())

    const importedByID = new Map(
      loaded.boardPieces.map((piece) => [piece.inventoryID, piece]),
    )
    const offsetPiece = importedByID.get(positions[0].inventoryID)
    if (!offsetPiece) throw new Error('Grass piece missing after import')
    const offset = {
      q: offsetPiece.pieceCoords.q - pieces[0].pieceCoords.q,
      r: offsetPiece.pieceCoords.r - pieces[0].pieceCoords.r,
      s: offsetPiece.pieceCoords.s - pieces[0].pieceCoords.s,
    }

    for (const piece of pieces) {
      const importedPiece = importedByID.get(piece.inventoryID)
      expect(importedPiece).toBeDefined()
      if (!importedPiece) continue
      expect(importedPiece.pieceCoords).toEqual({
        q: piece.pieceCoords.q + offset.q,
        r: piece.pieceCoords.r + offset.r,
        s: piece.pieceCoords.s + offset.s,
      })
    }
  })

  it('leaves nonnegative coordinates unchanged', () => {
    const pieces = [
      makePiece(Pieces.grass1, hexUtilsOddRToCube(0, 0)),
      makePiece(Pieces.rock1, hexUtilsOddRToCube(4, 2), 0, 0, 'rock'),
    ]
    const { buffer } = writeVirtualscapeMap(map, pieces)
    const { tiles } = processVirtualScapeArrayBuffer(buffer)

    expect(tiles.map(({ posX, posY }) => [posX, posY])).toEqual([
      [0, 0],
      [4, 2],
    ])
  })

  it('uses an even row shift for odd negative rows', () => {
    const pieces = [
      makePiece(Pieces.grass1, hexUtilsOddRToCube(4, -1)),
      makePiece(Pieces.rock1, hexUtilsOddRToCube(-2, -3), 0, 0, 'rock'),
    ]
    const { buffer } = writeVirtualscapeMap(map, pieces)
    const { tiles } = processVirtualScapeArrayBuffer(buffer)

    expect(tiles.map(({ posX, posY }) => [posX, posY])).toEqual([
      [6, 3],
      [0, 1],
    ])
  })

  it('preserves multi-hex footprints and rotations after shifting rows', () => {
    const pieces = [
      makePiece(
        Pieces.grass3,
        hexUtilsOddRToCube(-2, -3),
        0,
        1,
        'negative-grass3',
      ),
      makePiece(
        Pieces.rock3,
        hexUtilsOddRToCube(4, -1),
        0,
        4,
        'negative-rock3',
      ),
    ]
    const sourceHexes = Object.values(
      rebuildBoardStateFromPieces(pieces).boardHexes,
    ).filter(({ boardPieceUID }) => boardPieceUID)
    const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

    expect(skipped).toEqual([])
    expect(parsed.tiles.every(({ posX, posY }) => posX >= 0 && posY >= 0)).toBe(
      true,
    )
    expect(loaded.boardPieces).toHaveLength(pieces.length)
    for (const piece of pieces) {
      const importedPiece = loaded.boardPieces.find(
        ({ inventoryID }) => inventoryID === piece.inventoryID,
      )
      expect(importedPiece).toMatchObject({
        inventoryID: piece.inventoryID,
        rotation: piece.rotation,
      })
    }

    const firstLoadedPiece = loaded.boardPieces.find(
      ({ inventoryID }) => inventoryID === pieces[0].inventoryID,
    )
    if (!firstLoadedPiece) throw new Error('Grass piece missing after import')
    const offset = {
      q: firstLoadedPiece.pieceCoords.q - pieces[0].pieceCoords.q,
      r: firstLoadedPiece.pieceCoords.r - pieces[0].pieceCoords.r,
      s: firstLoadedPiece.pieceCoords.s - pieces[0].pieceCoords.s,
    }
    const translatedSourceHexes = sourceHexes
      .map(({ q, r, s }) => `${q + offset.q},${r + offset.r},${s + offset.s}`)
      .sort()
    const importedHexes = Object.values(loaded.boardHexes)
      .filter(({ boardPieceUID }) => boardPieceUID)
      .map(({ q, r, s }) => `${q},${r},${s}`)
      .sort()

    expect(importedHexes).toEqual(translatedSourceHexes)
  })

  it('rejects coordinates outside the signed 32-bit range', () => {
    expect(() =>
      writeVirtualscapeMap(map, [
        makePiece(Pieces.grass1, {
          q: 2147483648,
          r: 0,
          s: -2147483648,
        }),
      ]),
    ).toThrow(/VirtualScape tile X coordinate.*signed 32-bit integer range/)
    expect(() =>
      writeVirtualscapeMap(map, [
        makePiece(Pieces.grass1, {
          q: 0,
          r: 2147483648,
          s: -2147483648,
        }),
      ]),
    ).toThrow(/VirtualScape tile Y coordinate.*signed 32-bit integer range/)
  })

  it('writes CStrings with the FF FE FF marker, like Virtualscape', () => {
    // Virtualscape refused files whose CStrings lacked FF FE FF: MFC read
    // the length as single-byte characters and the file misaligned.
    const { buffer } = writeVirtualscapeMap(
      { ...map, name: 'Ab', author: '' },
      [makePiece(Pieces.grass1, { q: 0, r: 0, s: 0 })],
    )
    const bytes = Array.from(new Uint8Array(buffer))
    // version (8 bytes), then name, author and player number
    expect(bytes.slice(8, 24)).toEqual([
      0xff, 0xfe, 0xff, 2, 0x41, 0, 0x62, 0, 0xff, 0xfe, 0xff, 0, 0xff, 0xfe,
      0xff, 0,
    ])
    // A Grass 1 at 0,0,0 exactly as Virtualscape wrote it in vs-all-tiles.hsc
    const hex = (text: string) =>
      text.split(' ').map((byte) => Number.parseInt(byte, 16))
    const grass1Record = [
      // type 1001, version 0.0003
      ...hex('e9 03 00 00 61 32 55 30 2a a9 33 3f'),
      // rotation, x, y, z, glyph letter
      ...Array(17).fill(0),
      // glyph name, start name, RGBA
      ...hex('ff fe ff 00 ff fe ff 00 00 a0 00 00'),
    ]
    expect(bytes.slice(-grass1Record.length)).toEqual(grass1Record)
  })

  const laurSpans = [
    {
      inventoryID: Pieces.laurWallLong,
      name: 'custom.aoa_long_wall',
      alias: 'core.aoa_long_wall',
      code: 28007,
    },
    {
      inventoryID: Pieces.laurWallArch,
      name: 'custom.aoa_wall_arch',
      code: 28016,
    },
  ]

  it.each(laurSpans)('matches $name at all six rotations', (span) => {
    const { inventoryID, name, alias, code } = span
    const fixture = processVirtualScapeArrayBuffer(
      fixtureBytes('vs-laur-addons-default.hsc'),
    )
    const wall = fixture.tiles.find(
      ({ virtualscapeName }) => virtualscapeName === name,
    )
    if (!wall) throw new Error(`${name} missing from the VirtualScape fixture`)
    // VirtualScape 1.2.1 draws these six directions from the marked origin.
    // The far endpoints are the corresponding SpanTo offsets on an odd row.
    const ends = [
      { x: 14, y: 2 },
      { x: 14, y: 4 },
      { x: 12, y: 5 },
      { x: 11, y: 4 },
      { x: 11, y: 2 },
      { x: 12, y: 1 },
    ]

    for (const [rotation, end] of ends.entries()) {
      const tile = {
        ...wall,
        rotation,
        posX: 12,
        posY: 3,
        posZ: 2,
        // Import identifies the piece by string even if its numeric slot changes.
        type: 28099,
        virtualscapeName: rotation % 2 === 0 ? name : (alias ?? name),
      }
      const loaded = buildupVSFileMap([tile], map.name, map.author, '')
      expect(loaded.droppedPieces).toEqual([])
      expect(loaded.boardPieces).toHaveLength(1)
      const [piece] = loaded.boardPieces
      expect(piece.inventoryID).toBe(inventoryID)
      expect(piece.altitude).toBe(tile.posZ)
      expect(
        getPortAddonEnds(piece)?.map(({ coords }) =>
          hexUtilsCubeToOddR(coords),
        ),
      ).toEqual([{ x: tile.posX, y: tile.posY }, end])

      const { buffer, skipped } = writeVirtualscapeMap(map, [piece])
      expect(skipped).toEqual([])
      expect(processVirtualScapeArrayBuffer(buffer).tiles).toMatchObject([
        {
          type: code,
          virtualscapeName: name,
          rotation,
          posX: tile.posX,
          posY: tile.posY,
          posZ: tile.posZ,
        },
      ])
    }
  })

  it.each(laurSpans)('exports legacy $name imports', ({ inventoryID }) => {
    for (const rotation of [0, 1, 2]) {
      const piece = makePiece(inventoryID, undefined, 0, rotation)
      const { buffer } = writeVirtualscapeMap(map, [piece])
      expect(processVirtualScapeArrayBuffer(buffer).tiles[0].rotation).toBe(
        rotation * 2 + 1,
      )
    }
  })

  it('inverts all import rotations and ladder altitude conversion', () => {
    const mappedRotations = [
      [Pieces.fortifiedWall, (rotation: number) => rotation],
      [Pieces.shipBow, (rotation: number) => (rotation + 2) % 6],
      [Pieces.shipWall, (rotation: number) => (rotation + 3) % 6],
    ] as const

    for (const [inventoryID, toHexoscapeRotation] of mappedRotations) {
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const hexoscapeRotation = toHexoscapeRotation(rotation)
        expect(
          getHexoscapeLaurRotation(inventoryID, rotation),
          `${inventoryID} VS rotation ${rotation}`,
        ).toBe(hexoscapeRotation)
        expect(
          getVirtualscapeLaurRotation(inventoryID, hexoscapeRotation),
          `${inventoryID} Hexoscape rotation ${hexoscapeRotation}`,
        ).toBe(rotation)
      }
    }

    for (let rotation = 0; rotation < 6; rotation += 1) {
      expect(
        getHexoscapeLaurRotation(
          Pieces.laurWallSquarePillar,
          getVirtualscapeLaurRotation(Pieces.laurWallSquarePillar, rotation),
        ),
      ).toBe(rotation)
    }

    for (let index = 0; index < 12; index += 1) {
      const rotation = index / 2
      for (const inventoryID of [
        Pieces.laurWallTrianglePillar,
        Pieces.laurWallRuin1,
        Pieces.laurWallRuin2,
        Pieces.laurWallRuin3,
        Pieces.laurWallShort,
      ]) {
        expect(
          getHexoscapeLaurRotation(
            inventoryID,
            getVirtualscapeLaurRotation(inventoryID, rotation),
          ),
        ).toBeCloseTo(rotation)
      }
      expect((getVirtualscapeShieldRotation(rotation) + 4.5) % 6).toBeCloseTo(
        rotation,
      )
    }

    for (let altitude = -2; altitude <= 8; altitude += 1) {
      expect(
        getHexoscapeRopeLadderAltitude(
          getVirtualscapeRopeLadderAltitude(altitude),
        ),
      ).toBe(altitude)
    }
    for (let rotation = 0; rotation < 6; rotation += 1) {
      expect((getVirtualscapeLadderBattlementRotation(rotation) + 5) % 6).toBe(
        rotation,
      )
    }
    expect(getHexoscapeLaurRotation(Pieces.laurWallRuin2, 8)).toBe(2)
  })

  it('exports anchored wall and ship records using their Hexoscape rotations', () => {
    const expectedOrigins = [
      {
        inventoryID: Pieces.fortifiedWall,
        rotations: [0, 1, 2, 3, 4, 5],
        offsets: [
          [-1, 1, 0],
          [1, 0, -1],
          [0, 1, -1],
          [-1, 1, 0],
          [0, 1, -1],
          [0, 1, -1],
        ],
      },
      {
        inventoryID: Pieces.shipBow,
        rotations: [2, 3, 4, 5, 0, 1],
        offsets: [
          [-1, 2, -1],
          [-1, 1, 0],
          [0, 0, 0],
          [2, 0, -2],
          [0, 2, -2],
          [-2, 2, 0],
        ],
      },
      {
        inventoryID: Pieces.shipWall,
        rotations: [3, 4, 5, 0, 1, 2],
        offsets: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
          [2, 0, -2],
          [0, 2, -2],
          [-2, 2, 0],
        ],
      },
    ] as const

    for (const { inventoryID, rotations, offsets } of expectedOrigins) {
      for (
        let virtualscapeRotation = 0;
        virtualscapeRotation < 6;
        virtualscapeRotation += 1
      ) {
        const rotation = rotations[virtualscapeRotation]
        const [q, r, s] = offsets[rotation]
        const origin = {
          q: 20 + virtualscapeRotation * 10,
          r: 12,
          s: -32 - virtualscapeRotation * 10,
        }
        const recordedHex = {
          q: origin.q - q,
          r: origin.r - r,
          s: origin.s - s,
        }
        const piece = makePiece(
          inventoryID,
          origin,
          1,
          rotation,
          `${inventoryID}-${virtualscapeRotation}`,
        )
        const { parsed, loaded, skipped } = importWrittenMap(map, [piece])
        const tile = parsed.tiles[0]
        const expectedPosition = hexUtilsCubeToOddR(recordedHex)

        expect(skipped, inventoryID).toEqual([])
        expect(tile).toMatchObject({
          rotation: virtualscapeRotation,
          posX: expectedPosition.x,
          posY: expectedPosition.y,
        })
        expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues([piece]))
      }
    }
  })

  it('imports all rotation-template footprints on their marked hexes', () => {
    const source = processVirtualScapeArrayBuffer(
      fixtureBytes('vs-rotation-templates.hsc'),
    )
    const loaded = buildupVSFileMap(
      source.tiles,
      source.name,
      source.author,
      source.scenario,
    )
    const namesByID = {
      [Pieces.fortifiedWall]: 'custom.gi_joe_wall',
      [Pieces.shipBow]: 'core.shov_ship_bow',
      [Pieces.shipWall]: 'core.shov_ship_wall',
      [Pieces.voidMat]: 'core.void_mat',
    }
    const targetIDs = Object.keys(namesByID)
    const targetTiles = source.tiles.filter((tile) =>
      Object.values(namesByID).includes(tile.virtualscapeName),
    )
    const targetPieces = loaded.boardPieces.filter((piece) =>
      targetIDs.includes(piece.inventoryID),
    )
    const markedNonMatHexes: string[] = []
    const fullMatHexes: string[] = []

    expect(targetTiles).toHaveLength(24)
    expect(targetPieces).toHaveLength(24)
    expect(loaded.droppedPieces).toEqual([])

    for (const tile of targetTiles) {
      const inventoryID = targetIDs.find(
        (id) =>
          namesByID[id as keyof typeof namesByID] === tile.virtualscapeName,
      )
      expect(inventoryID).toBeDefined()
      if (!inventoryID) continue

      const rotation = getHexoscapeLaurRotation(inventoryID, tile.rotation)
      const clickedHex = hexUtilsOddRToCube(tile.posX, tile.posY)
      const footprint = getPieceTemplateCoords({
        clickedHex,
        rotation,
        template: inventoryID,
        isVsTile: true,
      })
      const piece = targetPieces.find(
        (candidate) =>
          candidate.inventoryID === inventoryID &&
          candidate.rotation === rotation &&
          candidate.pieceCoords.q === footprint[0].q &&
          candidate.pieceCoords.r === footprint[0].r &&
          candidate.pieceCoords.s === footprint[0].s,
      )

      expect(piece, `${inventoryID} VS rotation ${tile.rotation}`).toBeDefined()

      const markedFootprint =
        inventoryID === Pieces.fortifiedWall
          ? footprint
          : inventoryID === Pieces.shipBow
            ? footprint.slice(0, 5)
            : inventoryID === Pieces.shipWall
              ? footprint.slice(0, 3)
              : footprint
      const destination =
        inventoryID === Pieces.voidMat ? fullMatHexes : markedNonMatHexes
      destination.push(
        ...markedFootprint.map(({ q, r }) => {
          const { x, y } = hexUtilsCubeToOddR({ q, r, s: -q - r })
          return `${x},${y}`
        }),
      )
    }

    const markerHexes = (posZ: number) =>
      source.tiles
        .filter(
          (tile) => tile.posZ === posZ && [4001, 6001].includes(tile.type),
        )
        .map(({ posX, posY }) => `${posX},${posY}`)
        .sort()
    const expectedNonMatHexes = markedNonMatHexes.sort()
    const expectedFullMatHexes = fullMatHexes.sort()
    const nonMatMarkers = markerHexes(1)
    const matMarkers = new Set(markerHexes(0))

    expect(expectedNonMatHexes).toHaveLength(96)
    expect(nonMatMarkers).toEqual(expectedNonMatHexes)
    expect(expectedFullMatHexes).toHaveLength(84)
    for (const hex of expectedFullMatHexes) {
      expect(matMarkers, `Void Mat full hex ${hex}`).toContain(hex)
    }
  })

  it('exports fixture target and marker records at their original coordinates', () => {
    const source = processVirtualScapeArrayBuffer(
      fixtureBytes('vs-rotation-templates.hsc'),
    )
    const loaded = buildupVSFileMap(
      source.tiles,
      source.name,
      source.author,
      source.scenario,
    )
    const { buffer, skipped } = writeVirtualscapeMap(
      loaded.hexMap,
      loaded.boardPieces,
    )
    const output = processVirtualScapeArrayBuffer(buffer)
    const targetNames = new Set([
      'custom.gi_joe_wall',
      'core.shov_ship_bow',
      'core.shov_ship_wall',
      'core.void_mat',
    ])
    const records = (tiles: typeof source.tiles) =>
      tiles
        .filter(
          (tile) =>
            targetNames.has(tile.virtualscapeName) ||
            tile.type === 4001 ||
            tile.type === 6001,
        )
        .map((tile) => ({
          type: tile.type,
          name: tile.virtualscapeName,
          posX: tile.posX,
          posY: tile.posY,
          posZ: tile.posZ,
          rotation:
            tile.virtualscapeName === 'core.void_mat'
              ? tile.rotation % 3
              : tile.rotation,
        }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))

    expect(skipped).toEqual([])
    expect(records(source.tiles)).toHaveLength(300)
    expect(records(output.tiles)).toEqual(records(source.tiles))
  })

  it('round-trips each new Virtualscape piece at every rotation', () => {
    for (const inventoryID of [
      Pieces.fortifiedWall,
      Pieces.shipBow,
      Pieces.shipWall,
      Pieces.voidMat,
    ]) {
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const piece = makePiece(
          inventoryID,
          { q: 20 + rotation * 4, r: 12, s: -32 - rotation * 4 },
          0,
          rotation,
          `${inventoryID}-${rotation}`,
        )
        const { loaded, skipped } = importWrittenMap(map, [piece])

        expect(skipped, `${inventoryID} rotation ${rotation}`).toEqual([])
        expect(
          pieceValues(loaded.boardPieces),
          `${inventoryID} rotation ${rotation}`,
        ).toEqual(pieceValues([piece]))
      }
    }
  })

  it('uses the exact tile metadata from the fixture', () => {
    const fixtures = [
      processVirtualScapeArrayBuffer(fixtureBytes('vs-all-tiles.hsc')),
      processVirtualScapeArrayBuffer(
        fixtureBytes('vs-laur-addons-default.hsc'),
      ),
      processVirtualScapeArrayBuffer(fixtureBytes('vs-ticalla-jungle.hsc')),
    ]

    for (const metadata of virtualscapeTileMetadata) {
      expect(
        fixtures.some((fixture) =>
          fixture.tiles.some((tile) => {
            const color = tile.colorf.match(/\d+/g)?.map(Number)
            return (
              tile.type === metadata.type &&
              tile.virtualscapeName === metadata.name &&
              tile.glyphLetter.charCodeAt(0) === metadata.glyph &&
              color?.every((value, index) => value === metadata.color[index])
            )
          }),
        ),
        `${metadata.type} ${metadata.name}`,
      ).toBe(true)
    }
  })

  it('round-trips every code-table piece type', () => {
    const inventoryIDs = new Set<string>()
    for (const metadata of virtualscapeTileMetadata) {
      if (metadata.name === virtualscapeLaurPillarBaseName) continue
      const inventoryID = metadata.name
        ? virtualscapeNamedPieceCodes[metadata.name]
        : pieceCodes[String(metadata.type)]
      if (inventoryID && piecesSoFar[inventoryID]) {
        inventoryIDs.add(inventoryID)
      }
    }

    for (const inventoryID of inventoryIDs) {
      const isMarvelRuin =
        inventoryID === Pieces.marvel ||
        inventoryID === Pieces.marvelBroken ||
        inventoryID === Pieces.marvelNoUpper ||
        inventoryID === Pieces.marvelNoUpperBroken
      const altitude = isMarvelRuin ? 1 : 0
      const rotation =
        inventoryID === Pieces.deflectorShield ||
        inventoryID === Pieces.laurWallLong ||
        inventoryID === Pieces.laurWallArch
          ? 0.5
          : 0
      const piece = makePiece(
        inventoryID,
        { q: 2, r: 4, s: -6 },
        altitude,
        rotation,
      )
      const pieces = [piece]
      if (isMarvelRuin) {
        pieces.push(
          makePiece(
            Pieces.concrete6,
            piece.pieceCoords,
            altitude - 1,
            rotation,
            `${inventoryID}-base`,
          ),
        )
      }
      const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

      expect(skipped, inventoryID).toEqual([])
      expect(loaded.droppedPieces, inventoryID).toEqual([])
      expect(pieceValues(loaded.boardPieces), inventoryID).toEqual(
        pieceValues(pieces),
      )
      if (isMarvelRuin) {
        // Virtualscape records the ruin at its base's level, the table, and
        // draws the base itself: no Concrete-6 tile is written.
        expect(
          parsed.tiles.map(({ type, posZ }) => ({ type, posZ })),
          inventoryID,
        ).toEqual([
          { type: Number(virtualscapePieceCodesByID[inventoryID]), posZ: 0 },
        ])
      }
    }
  })

  it('round-trips Void Mats at every rotation and linked Laur add-ons', () => {
    const pieces = Array.from({ length: 6 }, (_, rotation) =>
      makePiece(
        Pieces.voidMat,
        { q: rotation * 3, r: 4, s: -rotation * 3 - 4 },
        0,
        rotation,
        `mat-${rotation}`,
      ),
    )
    const pillar = makePiece(Pieces.laurWallSquarePillar, {
      q: 30,
      r: 4,
      s: -34,
    })
    const addon = makePiece(
      Pieces.laurWallRuin1,
      pillar.pieceCoords,
      0,
      3,
      'pillar-addon',
    )
    const { loaded, skipped } = importWrittenMap(map, [
      ...pieces,
      pillar,
      addon,
    ])

    expect(skipped).toEqual([])
    expectSameLayoutWithTranslation(loaded.boardPieces, [
      ...pieces,
      pillar,
      addon,
    ])
    for (let rotation = 0; rotation < 6; rotation += 1) {
      expect(getVirtualscapeAnchorOffset(Pieces.voidMat, rotation)).toEqual(
        expect.objectContaining({
          q: expect.any(Number),
          r: expect.any(Number),
        }),
      )
    }
  })

  it('only offsets Laur add-ons at the same altitude as their pillar', () => {
    const pillar = makePiece(Pieces.laurWallSquarePillar, undefined, 3)
    const addons = [1, 3, 5].map((altitude) =>
      makePiece(
        Pieces.laurWallRuin1,
        pillar.pieceCoords,
        altitude,
        3,
        `addon-${altitude}`,
      ),
    )
    const pieces = [pillar, ...addons]
    const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

    expect(skipped).toEqual([])
    expect(
      parsed.tiles
        .filter(
          ({ virtualscapeName }) =>
            virtualscapeName === 'custom.aoa_ruined_wall',
        )
        .map(({ posZ }) => posZ),
    ).toEqual([1, 4, 5])
    expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues(pieces))
  })

  it('round-trips edge coordinates and all land rotations', () => {
    for (const [x, y] of [
      [-20, -20],
      [-20, 20],
      [20, -20],
      [20, 20],
      [-1, 0],
      [0, -1],
    ]) {
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const coords = hexUtilsOddRToCube(x, y)
        const piece = makePiece(Pieces.grass24, coords, 0, rotation)
        const { parsed, loaded, skipped } = importWrittenMap(map, [piece])

        expect(skipped).toEqual([])
        expect(
          parsed.tiles.every(({ posX, posY }) => posX >= 0 && posY >= 0),
        ).toBe(true)
        expectSameLayoutWithTranslation(loaded.boardPieces, [piece])
      }
    }
  })

  it('writes and restores objective markers, glyphs, and start zones', () => {
    const markerMap = {
      ...map,
      objectiveMarkers: [
        {
          uid: 'objective-one',
          anchor: { q: 2, r: 4, s: -6, altitude: 0 },
          size: 1 as const,
          rotation: 2 as const,
          style: 'black' as const,
          content: { kind: 'number' as const, value: 1 },
          name: 'Objective One',
        },
      ],
    }
    const pieces = [
      makePiece(Pieces.glyphPower, { q: 4, r: 4, s: -8 }),
      makePiece(Pieces.glyphTreasure, { q: 6, r: 4, s: -10 }),
      makePiece(Pieces.startZone3, { q: 8, r: 4, s: -12 }),
    ]
    const { parsed, loaded, skipped } = importWrittenMap(markerMap, pieces)

    expect(skipped).toEqual([])
    expect(parsed.tiles.map(({ type }) => type)).toEqual(
      expect.arrayContaining([14063, 28014, 15001, 15101]),
    )
    expect(parsed.tiles.find(({ type }) => type === 15001)?.colorf).toBe(
      'rgba(0,0,255,0)',
    )
    expect(loaded.hexMap.objectiveMarkers?.[0]).toMatchObject({
      name: 'Objective One',
      content: { kind: 'number', value: 1 },
      rotation: 2,
    })
    expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues(pieces))
  })

  it('round-trips every Virtualscape glyph and Swamp Underbrush', () => {
    const glyphs = [
      { inventoryID: Pieces.glyphPower, type: 14063, letter: '?' },
      { inventoryID: Pieces.glyphTreasure, type: 28014, letter: '\0' },
      { inventoryID: 'y5', type: 14066, letter: 'B' },
      { inventoryID: 'y6', type: 14069, letter: 'E' },
      { inventoryID: 'y7', type: 14075, letter: 'K' },
      { inventoryID: 'y8', type: 14077, letter: 'M' },
      { inventoryID: 'y9', type: 14083, letter: 'S' },
      { inventoryID: 'y10', type: 14078, letter: 'N' },
      { inventoryID: 'y12', type: 14079, letter: 'O' },
      { inventoryID: 'y13', type: 14065, letter: 'A' },
      { inventoryID: 'y14', type: 14071, letter: 'G' },
      { inventoryID: 'y15', type: 14086, letter: 'V' },
      { inventoryID: 'y16', type: 14073, letter: 'I' },
      { inventoryID: 'y17', type: 14068, letter: 'D' },
      { inventoryID: 'y18', type: 14074, letter: 'J' },
      { inventoryID: 'y19', type: 14076, letter: 'L' },
      { inventoryID: 'y20', type: 14082, letter: 'R' },
      { inventoryID: 'y21', type: 14067, letter: 'C' },
      { inventoryID: 'y22', type: 14084, letter: 'T' },
      { inventoryID: 'y23', type: 14080, letter: 'P' },
      { inventoryID: 'y24', type: 14085, letter: 'U' },
      { inventoryID: 'y25', type: 14087, letter: 'W' },
    ]
    const pieces = [
      ...glyphs.map(({ inventoryID }, index) =>
        makePiece(
          inventoryID,
          {
            q: (index % 6) * 2 + 1,
            r: Math.floor(index / 6) * 2 + 1,
            s: -((index % 6) * 2 + 1) - Math.floor(index / 6) * 2 - 1,
          },
          index % 3,
          index % 6,
        ),
      ),
      makePiece(Pieces.swampBrush10, { q: 13, r: 9, s: -22 }, 2, 5),
    ]
    const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

    expect(skipped).toEqual([])
    expect(
      parsed.tiles
        .map(({ type, glyphLetter }) => [type, glyphLetter.charCodeAt(0)])
        .sort(([typeA], [typeB]) => typeA - typeB),
    ).toEqual(
      [
        ...glyphs.map(({ type, letter }) => [type, letter.charCodeAt(0)]),
        [24002, 0],
      ].sort(([typeA], [typeB]) => typeA - typeB),
    )
    expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues(pieces))
  })

  it('skips glyphs without a Virtualscape equivalent', () => {
    const unsupportedGlyphs = ['y2', 'y3', 'y4', 'y11', 'y26', 'y50']
    const { buffer, skipped } = writeVirtualscapeMap(
      map,
      unsupportedGlyphs.map((inventoryID, index) =>
        makePiece(inventoryID, { q: index * 3, r: 0, s: -index * 3 }),
      ),
    )
    const parsed = processVirtualScapeArrayBuffer(buffer)

    expect(parsed.tileCount).toBe(0)
    expect(skipped.map(({ inventoryID }) => inventoryID)).toEqual(
      unsupportedGlyphs,
    )
  })

  it('skips unsupported types once and writes valid remaining tiles', () => {
    const { parsed, loaded, skipped } = importWrittenMap(map, [
      makePiece(Pieces.grass1),
      makePiece('hexoscape-only-piece', { q: 8, r: 4, s: -12 }),
      makePiece('hexoscape-only-piece', { q: 10, r: 4, s: -14 }, 0, 0, 'other'),
    ])

    expect(skipped).toEqual([
      { inventoryID: 'hexoscape-only-piece', title: 'hexoscape-only-piece' },
    ])
    expect(parsed.tileCount).toBe(1)
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces.map(({ inventoryID }) => inventoryID)).toEqual([
      Pieces.grass1,
    ])
  })

  it('skips the Concrete-6 seated beneath a Marvel Ruin', () => {
    const ruin = makePiece(Pieces.marvel, { q: 2, r: 4, s: -6 }, 1)
    const base = makePiece(Pieces.concrete6, ruin.pieceCoords, 0, 0, 'base')
    const { parsed, loaded, skipped } = importWrittenMap(map, [base, ruin])

    expect(skipped).toEqual([])
    expect(parsed.tiles.map(({ type, posZ }) => ({ type, posZ }))).toEqual([
      { type: 11006, posZ: 0 },
    ])
    expect(parsed.tiles.map(({ type }) => type)).not.toContain(21006)
    expect(
      loaded.boardPieces.filter(
        ({ inventoryID }) => inventoryID === Pieces.concrete6,
      ),
    ).toHaveLength(1)
    expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues([base, ruin]))
  })

  it('restores a Marvel base when absent and does not add a duplicate', () => {
    const source = processVirtualScapeArrayBuffer(
      writeVirtualscapeMap(map, [
        makePiece(Pieces.marvel, { q: 2, r: 4, s: -6 }, 1),
      ]).buffer,
    )
    const marvel = source.tiles.find(({ type }) => type === 11006)
    expect(marvel).toBeDefined()
    if (!marvel) return
    // The ruin is written at its base's level, the table.
    expect(marvel.posZ).toBe(0)
    const levels = (tiles: typeof source.tiles) => {
      const loaded = buildupVSFileMap(tiles, source.name)
      expect(loaded.droppedPieces).toEqual([])
      return loaded.boardPieces
        .map(({ inventoryID, altitude }) => ({ inventoryID, altitude }))
        .sort((a, b) => a.altitude - b.altitude)
    }

    // Absent: a Concrete-6 at the ruin's level, the ruin on top.
    expect(levels(source.tiles)).toEqual([
      { inventoryID: Pieces.concrete6, altitude: 0 },
      { inventoryID: Pieces.marvel, altitude: 1 },
    ])
    // A hand-placed Concrete-6 at the ruin's level (21006 or 11010) is kept,
    // not duplicated, and the ruin goes on top of it.
    for (const type of [21006, 11010]) {
      expect(
        levels([...source.tiles, { ...marvel, type, posZ: marvel.posZ }]),
      ).toEqual([
        { inventoryID: Pieces.concrete6, altitude: 0 },
        { inventoryID: Pieces.marvel, altitude: 1 },
      ])
    }
    // One a level below the ruin is kept too; the ruin stays directly on it.
    expect(
      levels([
        ...source.tiles,
        { ...marvel, type: 21006, posZ: marvel.posZ - 1 },
      ]),
    ).toEqual([
      { inventoryID: Pieces.concrete6, altitude: -1 },
      { inventoryID: Pieces.marvel, altitude: 0 },
    ])
  })

  it.each([
    ['on the table', 0],
    ['on level-2 land', 2],
  ] as const)(
    'round-trips a Marvel Ruin and its Concrete-6 %s, writing the ruin at the base level',
    (_, baseAltitude) => {
      const coords = { q: 6, r: 6, s: -12 }
      const base = makePiece(Pieces.concrete6, coords, baseAltitude, 0, 'base')
      const ruin = makePiece(Pieces.marvel, coords, baseAltitude + 1, 0, 'ruin')
      // Grass under every hex of the base, up to its level.
      const land = getPieceTemplateCoords({
        clickedHex: coords,
        rotation: 0,
        template: piecesSoFar[Pieces.concrete6].template,
        isVsTile: false,
      }).flatMap((hex, index) =>
        Array.from({ length: baseAltitude }, (_, altitude) =>
          makePiece(
            Pieces.grass1,
            hex,
            altitude,
            0,
            `grass-${index}-${altitude}`,
          ),
        ),
      )
      const pieces = [...land, base, ruin]
      const { parsed, loaded, skipped } = importWrittenMap(map, pieces)

      expect(skipped).toEqual([])
      expect(loaded.droppedPieces).toEqual([])
      const ruinTile = parsed.tiles.find(({ type }) => type === 11006)
      expect(ruinTile?.posZ).toBe(base.altitude)
      expect(parsed.tiles.map(({ type }) => type)).not.toContain(11010)
      expect(parsed.tiles.map(({ type }) => type)).not.toContain(21006)
      expect(pieceValues(loaded.boardPieces)).toEqual(pieceValues(pieces))
    },
  )

  it('round-trips Virtualscape fixtures', () => {
    for (const fixture of [
      'vs-all-tiles.hsc',
      'vs-laur-jungle.hsc',
      'vs-ticalla-jungle.hsc',
      'vs-laur-addons-default.hsc',
      'void-and-pylons-example.hsc',
      'void-mat-templates.hsc',
    ]) {
      const firstImport = processVirtualScapeArrayBuffer(fixtureBytes(fixture))
      const firstMap = buildupVSFileMap(
        firstImport.tiles,
        firstImport.name,
        firstImport.author,
        firstImport.scenario,
      )
      const { buffer, skipped } = writeVirtualscapeMap(
        firstMap.hexMap,
        firstMap.boardPieces,
      )
      const secondImport = processVirtualScapeArrayBuffer(buffer)
      const secondMap = buildupVSFileMap(
        secondImport.tiles,
        secondImport.name,
        secondImport.author,
        secondImport.scenario,
      )

      expect(skipped, fixture).toEqual([])
      expect(pieceValues(secondMap.boardPieces), fixture).toEqual(
        pieceValues(firstMap.boardPieces),
      )
      expect(secondMap.hexMap).toMatchObject({
        name: firstMap.hexMap.name,
        author: firstMap.hexMap.author,
        mapNotes: firstMap.hexMap.mapNotes,
      })
    }
  }, 20_000) // ~2.4 s alone; slower under the full parallel run

  it('round-trips the JSON map fixtures through Virtualscape', () => {
    for (const fixture of [
      'twin-irons-dockyard.json',
      'fortified-walls-and-ruins.json',
      'mountains-of-modi.json',
    ]) {
      const json = JSON.parse(
        readFileSync(new URL(`./fixtures/${fixture}`, import.meta.url), 'utf8'),
      ) as MapFileState
      const firstMap = buildupJsonFileMap(
        json.boardPieces,
        json.hexMap,
        [],
        json.savedSelections,
      )
      const { buffer, skipped } = writeVirtualscapeMap(
        firstMap.hexMap,
        firstMap.boardPieces,
      )
      const imported = processVirtualScapeArrayBuffer(buffer)
      const secondMap = buildupVSFileMap(
        imported.tiles,
        imported.name,
        imported.author,
        imported.scenario,
      )

      expect(skipped, fixture).toEqual([])
      expect(secondMap.droppedPieces, fixture).toEqual([])
      expect(pieceValues(secondMap.boardPieces), fixture).toEqual(
        pieceValues(firstMap.boardPieces),
      )
    }
  })
})

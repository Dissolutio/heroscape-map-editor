import { describe, expect, it } from 'vitest'
import { addPiece } from '../data/addPiece'
import { getPortAddonEnds, getPillarPorts } from '../data/portPieces'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import {
  getPieceSupport,
  type PieceSupportCandidate,
} from '../data/pieceSupport'
import { piecesSoFar } from '../data/pieces'
import { SHIP_WALL_INTERFACE_OFFSETS } from '../data/shipWallSupport'
import { verticalSupportTemplates } from '../data/vertical-obstruction-templates'
import type { BoardPiece, CubeCoordinate } from '../types'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { Board, Table } from './helpers/board'
import { makeTable, place } from './helpers/board'
import { Pieces } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { hexUtilsAdd, hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'

const rotations = [0, 1, 2, 3, 4, 5]
const halfRotations = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]
const anchorPiece = (
  inventoryID: string,
  board: Table | Board,
): PieceSupportCandidate => ({
  inventoryID,
  pieceCoords: 'center' in board ? board.center : makeTable().center,
  rotation: 0,
  altitude: 0,
})

const query = (board: Board, candidate: PieceSupportCandidate) =>
  getPieceSupport(board, candidate)

function placeOrThrow(
  board: Board,
  pieceID: string,
  at: CubeCoordinate,
  altitude: number,
  rotation = 0,
): Board {
  const result = place({ board, pieceID, at, altitude, rotation })
  if (result.error) {
    throw new Error(`Could not set up ${pieceID}: ${result.error.message}`)
  }
  return result.board
}

function footprint(candidate: PieceSupportCandidate) {
  const piece = piecesSoFar[candidate.inventoryID]
  if (!piece) throw new Error(`Missing piece fixture ${candidate.inventoryID}`)
  return importTemplateCoords(candidate, piece.template)
}

function importTemplateCoords(
  candidate: PieceSupportCandidate,
  template: string,
) {
  return getPieceTemplateCoords({
    clickedHex: candidate.pieceCoords,
    rotation: candidate.rotation,
    template,
    isVsTile: false,
  })
}

function supportedPortBoard(
  table: Table,
  candidate: PieceSupportCandidate,
  pillarIDs: string[],
  pillarRotations: number[],
): Board {
  const addon: BoardPiece = {
    uid: 'candidate',
    inventoryID: candidate.inventoryID,
    pieceCoords: candidate.pieceCoords,
    rotation: candidate.rotation,
    altitude: candidate.altitude,
  }
  const ends = getPortAddonEnds(addon)
  if (!ends) throw new Error(`Invalid add-on rotation: ${candidate.rotation}`)
  const boardPieces = ends.map((end, index) => {
    const pillarID = pillarIDs.find((id) =>
      pillarRotations.some((rotation) =>
        getPillarPorts(id, rotation).includes(end.rotation),
      ),
    )
    if (!pillarID) throw new Error('No matching pillar port in test setup')
    const rotation = pillarRotations.find((value) =>
      getPillarPorts(pillarID, value).includes(end.rotation),
    )
    if (rotation === undefined) {
      throw new Error('No matching pillar rotation in test setup')
    }
    return {
      uid: `support-${index}`,
      inventoryID: pillarID,
      pieceCoords: end.coords,
      rotation,
      altitude: candidate.altitude,
    }
  })
  return { ...table, boardPieces }
}

function grassUnder(board: Board, coords: CubeCoordinate[]): Board {
  const unique = new Map(
    coords.map((coord) => [genBoardHexID({ ...coord, altitude: 0 }), coord]),
  )
  let next = board
  for (const coord of unique.values()) {
    next = placeOrThrow(next, Pieces.grass1, coord, 0)
  }
  return next
}

function candidatePiece(
  board: Board,
  inventoryID: string,
  altitude = 0,
  rotation = 0,
): PieceSupportCandidate {
  return {
    ...anchorPiece(inventoryID, board),
    altitude,
    rotation,
  }
}

function withoutTableHex(board: Board, coords: CubeCoordinate[]): Board {
  const boardHexes = { ...board.boardHexes }
  for (const coord of coords) {
    delete boardHexes[genBoardHexID({ ...coord, altitude: 0 })]
  }
  return { ...board, boardHexes }
}

describe('getPieceSupport', () => {
  it('distinguishes the table from missing board hexes', () => {
    const table = makeTable()
    const candidate = candidatePiece(table, Pieces.grass1)
    expect(query(table, candidate)).toEqual({ supported: true })

    const missing = withoutTableHex(table, [candidate.pieceCoords])
    expect(query(missing, candidate)).toMatchObject({
      supported: false,
      reason: {
        code: 'noSupportUnderFootprint',
        requirement: 'tableOrOneSolidOrDeckOrValidFluidContact',
      },
    })
  })

  it('matches solid and fluid contact, including whole and half-level fluid', () => {
    const table = makeTable()
    const center = table.center
    const solidOnTable = candidatePiece(table, Pieces.grass1)
    expect(query(table, solidOnTable)).toEqual({ supported: true })
    expect(
      query(
        withoutTableHex(table, [center]),
        candidatePiece(table, Pieces.water1),
      ),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })

    const waterCap = placeOrThrow(table, Pieces.water1, center, 0)
    expect(query(waterCap, candidatePiece(waterCap, Pieces.water1, 1))).toEqual(
      { supported: true },
    )
    expect(
      query(waterCap, candidatePiece(waterCap, Pieces.grass1, 1)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })

    const halfLevelWater = placeOrThrow(waterCap, Pieces.water1, center, 1)
    expect(
      query(halfLevelWater, candidatePiece(halfLevelWater, Pieces.grass1, 1.5)),
    ).toEqual({ supported: true })
    expect(
      query(halfLevelWater, candidatePiece(halfLevelWater, Pieces.grass1, 2)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
  })

  it('allows one supporting contact for multi-hex land at every rotation', () => {
    const table = makeTable()
    for (const rotation of rotations) {
      const candidate = candidatePiece(table, Pieces.grass7, 1, rotation)
      const [contact] = footprint(candidate)
      const oneContactBoard = grassUnder(table, [contact])
      expect(query(oneContactBoard, candidate), `rotation ${rotation}`).toEqual(
        {
          supported: true,
        },
      )
      expect(
        query(withoutTableHex(table, footprint(candidate)), candidate),
        `rotation ${rotation} without support`,
      ).toMatchObject({
        supported: false,
        reason: { code: 'noSupportUnderFootprint' },
      })
    }
  })

  it('supports Laur pillars on land and at the matching +8 stack level', () => {
    const table = makeTable()
    const center = table.center
    const fluid = placeOrThrow(table, Pieces.water1, center, 0)
    expect(
      query(fluid, candidatePiece(fluid, Pieces.laurWallSquarePillar, 1)),
    ).toEqual({ supported: true })

    const lowerPillar = placeOrThrow(
      table,
      Pieces.laurWallSquarePillar,
      center,
      0,
    )
    expect(
      query(
        lowerPillar,
        candidatePiece(lowerPillar, Pieces.laurWallSquarePillar, 8),
      ),
    ).toEqual({ supported: true })
    expect(
      query(table, candidatePiece(table, Pieces.laurWallSquarePillar, 8)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
  })

  it('checks ordinary obstacles, cannons, port pillars, and pylons', () => {
    const table = makeTable()
    const center = table.center
    expect(query(table, candidatePiece(table, Pieces.tree10))).toEqual({
      supported: true,
    })
    expect(
      query(
        withoutTableHex(table, [center]),
        candidatePiece(table, Pieces.tree10),
      ),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })

    const fluid = placeOrThrow(table, Pieces.water1, center, 0)
    for (const id of [
      Pieces.cannon,
      Pieces.laurWallSquarePillar,
      Pieces.twoWayPylon,
    ]) {
      expect(query(fluid, candidatePiece(fluid, id, 1)), id).toEqual({
        supported: true,
      })
      expect(query(table, candidatePiece(table, id, 1)), id).toMatchObject({
        supported: false,
        reason: { code: 'noSupportUnderFootprint' },
      })
    }
    expect(query(fluid, candidatePiece(fluid, Pieces.tree10, 1))).toMatchObject(
      {
        supported: false,
        reason: { code: 'noSupportUnderFootprint' },
      },
    )
    expect(query(table, candidatePiece(table, Pieces.glacier1))).toEqual({
      supported: true,
    })
    expect(
      query(
        withoutTableHex(table, [center]),
        candidatePiece(table, Pieces.glacier1),
      ),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
  })

  it('uses only critical solid hexes for ruins', () => {
    const table = makeTable()
    for (const inventoryID of [Pieces.ruins2, Pieces.ruins3]) {
      for (const rotation of rotations) {
        const candidate = candidatePiece(table, inventoryID, 1, rotation)
        const required = verticalSupportTemplates[inventoryID] ?? []
        const coords = footprint(candidate)
        const critical = coords.filter((_, index) => required[index])
        const supported = grassUnder(table, critical)
        expect(
          query(supported, candidate),
          `${inventoryID} rotation ${rotation}`,
        ).toEqual({ supported: true })

        const unsupported = grassUnder(table, critical.slice(1))
        expect(
          query(unsupported, candidate),
          `${inventoryID} rotation ${rotation} without a critical hex`,
        ).toMatchObject({
          supported: false,
          reason: {
            code: 'noSupportUnderFootprint',
            requirement: 'criticalSolidHexes',
          },
        })
      }
    }
  })

  it('supports Fortified Walls on table, voids, and solid origin hexes', () => {
    const table = makeTable()
    for (const rotation of rotations) {
      const onTable = candidatePiece(table, Pieces.fortifiedWall, 0, rotation)
      expect(query(table, onTable), `table, rotation ${rotation}`).toEqual({
        supported: true,
      })
      expect(
        placeOrThrow(table, Pieces.fortifiedWall, table.center, 0, rotation)
          .boardPieces,
      ).toHaveLength(1)

      for (const voidID of [Pieces.voidMarker, Pieces.voidMat]) {
        const voidBoard = placeOrThrow(table, voidID, table.center, 0)
        const onVoid = candidatePiece(
          voidBoard,
          Pieces.fortifiedWall,
          0,
          rotation,
        )
        expect(
          query(voidBoard, onVoid),
          `${voidID}, rotation ${rotation}`,
        ).toEqual({
          supported: true,
        })
        expect(
          placeOrThrow(
            voidBoard,
            Pieces.fortifiedWall,
            table.center,
            0,
            rotation,
          ).boardPieces,
        ).toHaveLength(2)
      }

      const candidate = candidatePiece(table, Pieces.fortifiedWall, 1, rotation)
      const origin = footprint(candidate)[0]
      const supported = grassUnder(table, [origin])
      expect(
        query(supported, candidate),
        `solid origin, rotation ${rotation}`,
      ).toEqual({ supported: true })
      expect(
        query(table, candidate),
        `no origin support, rotation ${rotation}`,
      ).toMatchObject({
        supported: false,
        reason: { code: 'noSupportUnderFootprint' },
      })
      const fluidUnder = placeOrThrow(table, Pieces.water1, table.center, 0)
      expect(
        query(fluidUnder, candidate),
        `fluid origin only, rotation ${rotation}`,
      ).toMatchObject({
        supported: false,
        reason: { code: 'noSupportUnderFootprint' },
      })
    }
  })

  it('supports solid and fluid land touching a Fortified Wall edge at its top', () => {
    const table = makeTable()
    const wallBase = grassUnder(table, [table.center])
    for (const rotation of rotations) {
      const wall = placeOrThrow(
        wallBase,
        Pieces.fortifiedWall,
        table.center,
        1,
        rotation,
      )
      const wallPiece = wall.boardPieces.find(
        ({ inventoryID }) => inventoryID === Pieces.fortifiedWall,
      )
      if (!wallPiece) throw new Error('test setup: missing Fortified Wall')
      const edge = getPieceFootprintCells(wallPiece).find(({ cell }) =>
        cell.startsWith('edge:'),
      )
      if (!edge) throw new Error('test setup: Fortified Wall has no edge cells')
      const touchingHex = edge.hexes.find(
        ({ q, r, s }) =>
          q !== table.center.q || r !== table.center.r || s !== table.center.s,
      )
      if (!touchingHex) throw new Error('test setup: edge has no adjacent hex')

      for (const inventoryID of [Pieces.grass1, Pieces.water1]) {
        expect(
          query(wall, {
            inventoryID,
            pieceCoords: touchingHex,
            rotation: 0,
            altitude: 8,
          }),
          `${inventoryID}, rotation ${rotation}`,
        ).toEqual({ supported: true })
      }

      for (const altitude of [7, 9]) {
        expect(
          query(wall, {
            inventoryID: Pieces.grass1,
            pieceCoords: touchingHex,
            rotation: 0,
            altitude,
          }).supported,
          `rotation ${rotation}, placement altitude ${altitude}`,
        ).toBe(false)
      }
    }
  })

  it('supports Castle bases, walls over bases, arches, and wall walks on walls', () => {
    const table = makeTable()
    const center = table.center
    expect(query(table, candidatePiece(table, Pieces.castleBaseEnd))).toEqual({
      supported: true,
    })
    expect(
      query(table, candidatePiece(table, Pieces.castleBaseEnd, 1)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })

    const base = placeOrThrow(table, Pieces.castleBaseEnd, center, 0)
    const wallCandidate = candidatePiece(base, Pieces.castleWallEnd, 1)
    expect(query(base, wallCandidate)).toEqual({ supported: true })
    expect(
      query(table, candidatePiece(table, Pieces.castleWallEnd, 1)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
    const wall = placeOrThrow(base, Pieces.castleWallEnd, center, 1)
    expect(query(wall, candidatePiece(wall, Pieces.wallWalk1, 1))).toEqual({
      supported: true,
    })
    expect(query(table, candidatePiece(table, Pieces.wallWalk1))).toEqual({
      supported: true,
    })
    expect(
      query(table, candidatePiece(table, Pieces.wallWalk1, 1)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })

    const archCandidate = candidatePiece(table, Pieces.castleArch)
    expect(query(table, archCandidate)).toEqual({ supported: true })
    expect(
      query(
        withoutTableHex(table, [footprint(archCandidate)[0]]),
        archCandidate,
      ),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
  })

  it('lets bridging obstacles use one solid contact and checks ladders separately', () => {
    const table = makeTable()
    const glacier = candidatePiece(table, Pieces.glacier4, 1)
    expect(query(table, glacier)).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
    const oneContact = grassUnder(table, [footprint(glacier)[0]])
    expect(query(oneContact, glacier)).toEqual({ supported: true })

    expect(query(table, candidatePiece(table, Pieces.ladder))).toEqual({
      supported: true,
    })
    expect(
      query(
        withoutTableHex(table, [table.center]),
        candidatePiece(table, Pieces.ladder),
      ),
    ).toMatchObject({
      supported: false,
      reason: { code: 'noSupportUnderFootprint' },
    })
    const lowerLadder = placeOrThrow(table, Pieces.ladder, table.center, 0)
    expect(
      query(lowerLadder, candidatePiece(lowerLadder, Pieces.ladder, 2)),
    ).toEqual({ supported: true })
  })

  it('returns unsupported port add-ons with the missing pillar ports', () => {
    const table = makeTable()
    for (const rotation of [...rotations, ...halfRotations]) {
      const addon: PieceSupportCandidate = {
        ...candidatePiece(table, Pieces.laurWallRuin1),
        rotation,
      }
      const result = query(table, addon)
      expect(result).toMatchObject({
        supported: false,
        reason: {
          code: 'missingPortPillar',
          missingPorts: [{ coords: addon.pieceCoords }],
        },
      })
      const supported = supportedPortBoard(
        table,
        addon,
        [Pieces.laurWallTrianglePillar],
        [...rotations, ...halfRotations],
      )
      expect(query(supported, addon), `Laur ruin rotation ${rotation}`).toEqual(
        { supported: true },
      )
    }

    for (const rotation of halfRotations) {
      const shield = candidatePiece(table, Pieces.deflectorShield, 0, rotation)
      const missingShieldPorts = query(table, shield)
      expect(missingShieldPorts).toMatchObject({
        supported: false,
        reason: {
          code: 'missingPortPillar',
          missingPorts: [
            { coords: shield.pieceCoords },
            { coords: expect.any(Object) },
          ],
        },
      })
      expect(
        query(
          supportedPortBoard(
            table,
            shield,
            [Pieces.twoWayPylon, Pieces.threeWayPylon],
            rotations,
          ),
          shield,
        ),
        `Deflector Shield rotation ${rotation}`,
      ).toEqual({ supported: true })
    }
  })

  it('does not mark glyphs or start zones unsupported', () => {
    const table = makeTable()
    const waterCap = placeOrThrow(table, Pieces.water1, table.center, 0)
    expect(
      query(waterCap, candidatePiece(waterCap, Pieces.glyphPower, 1)),
    ).toEqual({ supported: true })
    expect(query(table, candidatePiece(table, Pieces.glyphPower))).toEqual({
      supported: true,
    })
    expect(
      query(
        withoutTableHex(table, [table.center]),
        candidatePiece(table, Pieces.startZone1, 99),
      ),
    ).toEqual({ supported: true })
  })

  it('keeps ship bows self-supporting and reports missing Ship Wall interfaces', () => {
    const table = makeTable()
    for (const rotation of rotations) {
      expect(
        query(table, candidatePiece(table, Pieces.shipBow, 99, rotation)),
      ).toEqual({ supported: true })

      const wall = candidatePiece(table, Pieces.shipWall, 0, rotation)
      const missing = SHIP_WALL_INTERFACE_OFFSETS.map((offset) =>
        hexUtilsAdd(
          wall.pieceCoords,
          hexUtilsRotateAroundOrigin_000(offset, rotation),
        ),
      )
      expect(query(table, wall)).toEqual({
        supported: false,
        reason: {
          code: 'missingShipWallInterface',
          inventoryID: Pieces.shipWall,
          connectedAtBottom: 0,
          connectedAtDeck: 0,
          missingInterfaceHexes: missing,
        },
      })
      expect(query(grassUnder(table, missing), wall)).toEqual({
        supported: true,
      })
    }
  })

  it('accepts battlements, road walls, rope ladders, and the Void Mat without support', () => {
    const table = makeTable()
    const missing = withoutTableHex(table, [table.center])
    for (const inventoryID of [
      Pieces.battlement,
      Pieces.roadWall,
      Pieces.ropeLadder,
      Pieces.voidMat,
      Pieces.voidMarker,
    ]) {
      expect(
        query(missing, candidatePiece(missing, inventoryID)),
        inventoryID,
      ).toEqual({ supported: true })
    }
  })

  it('returns explicit errors for unknown IDs and invalid rotations', () => {
    const table = makeTable()
    expect(query(table, candidatePiece(table, 'future-piece'))).toEqual({
      supported: false,
      reason: { code: 'unknownPiece', inventoryID: 'future-piece' },
    })
    expect(
      query(table, candidatePiece(table, Pieces.grass1, 0, 0.25)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'invalidRotation', rotation: 0.25 },
    })
    expect(
      query(table, candidatePiece(table, Pieces.laurWallLong, 0, 1)),
    ).toMatchObject({
      supported: false,
      reason: { code: 'invalidRotation', rotation: 1 },
    })
  })

  it('does not mutate the board or candidate', () => {
    const table = makeTable()
    const board = placeOrThrow(table, Pieces.water1, table.center, 0)
    const candidate = candidatePiece(board, Pieces.grass1, 1)
    const beforeBoard = structuredClone(board)
    const beforeCandidate = structuredClone(candidate)

    query(board, candidate)

    expect(board).toEqual(beforeBoard)
    expect(candidate).toEqual(beforeCandidate)
  })

  it('matches strict addPiece support outcomes, preserving the legacy exceptions', () => {
    const table = makeTable()
    const center = table.center
    const waterCap = placeOrThrow(table, Pieces.water1, center, 0)
    const grass7Candidate = candidatePiece(table, Pieces.grass7, 1)
    const grass7Board = grassUnder(table, [footprint(grass7Candidate)[0]])
    const cases: {
      board: Board
      candidate: PieceSupportCandidate
      legacyException?: boolean
    }[] = [
      {
        board: table,
        candidate: candidatePiece(table, Pieces.grass1),
      },
      {
        board: withoutTableHex(table, [center]),
        candidate: candidatePiece(table, Pieces.grass1),
      },
      { board: grass7Board, candidate: grass7Candidate },
      {
        board: waterCap,
        candidate: candidatePiece(waterCap, Pieces.tree10, 1),
      },
      {
        board: waterCap,
        candidate: candidatePiece(waterCap, Pieces.glyphPower, 1),
      },
      {
        board: table,
        candidate: candidatePiece(table, Pieces.shipWall),
        legacyException: true,
      },
      {
        board: table,
        candidate: candidatePiece(table, Pieces.laurWallRuin1),
        legacyException: true,
      },
      {
        board: table,
        candidate: candidatePiece(table, Pieces.shipBow),
      },
    ]

    for (const { board, candidate, legacyException } of cases) {
      const result = addPiece({
        boardHexes: board.boardHexes,
        boardPieces: board.boardPieces,
        piece: piecesSoFar[candidate.inventoryID],
        pieceCoords: candidate.pieceCoords,
        placementAltitude: candidate.altitude,
        rotation: candidate.rotation,
        isVsTile: false,
      })
      const acceptedBySupport = Boolean(
        query(board, candidate).supported || legacyException,
      )
      expect(!result.error, candidate.inventoryID).toBe(acceptedBySupport)
    }
  })
})

import { describe, expect, it } from 'vitest'
import {
  doPenModeCounterRotation,
  doPenModeRotation,
  getPossibleRotationsForPenMode,
} from '../controls/getPossibleRotationsForPenMode'
import {
  getLaurAddonAllowedRotations,
  getLaurAddonAim,
  getLaurAddonFeatureId,
  getLaurAddonFeaturePoint,
  getLaurAddonOpenRotations,
  getLaurAddonPortRotations,
  getLaurAddonRotationChoices,
  resolveLaurAddonEdge,
  turnLaurAddonAim,
} from '../data/laurAddonPlacement'
import { getDragTargetKey } from '../data/dragMove'
import { getPortAddonEnds } from '../data/portPieces'
import { piecesSoFar } from '../data/pieces'
import { resolvePlacement } from '../data/placement'
import { getPlacementPreviewState } from '../data/placementPreview'
import type { BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, cubeToPixel, hexUtilsAdd } from '../utils/hex-utils'
import { hexAt, makeTable } from './helpers/board'

const anchor = { q: 5, r: 5, s: -10 }
const integerRotations = [0, 1, 2, 3, 4, 5]
const halfStepRotations = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]
const allRotations = integerRotations.flatMap((rotation) => [
  rotation,
  rotation + 0.5,
])
const addonIDs = [
  Pieces.laurWallLong,
  Pieces.laurWallArch,
  Pieces.laurWallLongStackable,
  Pieces.laurWallShort,
  Pieces.laurWallShortStackable,
  Pieces.laurWallRuin1,
  Pieces.laurWallRuin2,
  Pieces.laurWallRuin3,
]
const squarePillarIDs = [
  Pieces.laurWallSquarePillar,
  Pieces.laurWallPillarStackable,
]
const triangleRotations = allRotations
const makePiece = (
  uid: string,
  inventoryID: string,
  pieceCoords: CubeCoordinate,
  rotation: number,
  altitude = 0,
): BoardPiece => ({ uid, inventoryID, pieceCoords, rotation, altitude })

function pillarHit(pillar: BoardPiece) {
  const hex = hexAt(makeTable(9), pillar.pieceCoords, pillar.altitude)
  if (!hex) throw new Error('missing test pillar hex')
  return {
    ...hex,
    inventoryID: pillar.inventoryID,
    pieceRotation: pillar.rotation,
    boardPieceUID: pillar.uid,
  }
}

function featurePoint(at: CubeCoordinate, rotation: number) {
  const center = cubeToPixel(at)
  if (Number.isInteger(rotation)) {
    const direction = cubeToPixel(HEX_DIRECTIONS[rotation])
    return { x: center.x + direction.x / 2, z: center.y + direction.y / 2 }
  }
  const direction = Math.floor(rotation)
  const first = cubeToPixel(HEX_DIRECTIONS[direction])
  const second = cubeToPixel(HEX_DIRECTIONS[(direction + 1) % 6])
  return {
    x: center.x + (first.x + second.x) / 3,
    z: center.y + (first.y + second.y) / 3,
  }
}

describe('resolveLaurAddonEdge', () => {
  it.each(allRotations)(
    'resolves the nearest side or vertex at rotation %s',
    (rotation) => {
      expect(
        resolveLaurAddonEdge(
          anchor,
          featurePoint(anchor, rotation),
          0,
          allRotations,
        ),
      ).toMatchObject({ rotation })
    },
  )

  it.each(integerRotations)(
    'uses one typed edge identity from either adjacent hex (%s)',
    (rotation) => {
      const neighbor = hexUtilsAdd(anchor, HEX_DIRECTIONS[rotation])
      expect(getLaurAddonFeatureId(anchor, rotation)).toBe(
        getLaurAddonFeatureId(neighbor, (rotation + 3) % 6),
      )
    },
  )

  it.each(halfStepRotations)(
    'uses one typed node identity from all three adjacent hexes (%s)',
    (rotation) => {
      const direction = Math.floor(rotation)
      const firstNeighbor = hexUtilsAdd(anchor, HEX_DIRECTIONS[direction])
      const secondNeighbor = hexUtilsAdd(
        anchor,
        HEX_DIRECTIONS[(direction + 1) % 6],
      )
      const featureId = getLaurAddonFeatureId(anchor, rotation)
      const adjacentRotation = (at: CubeCoordinate) =>
        halfStepRotations.find(
          (candidate) => getLaurAddonFeatureId(at, candidate) === featureId,
        )
      expect(adjacentRotation(firstNeighbor)).toBeDefined()
      expect(adjacentRotation(secondNeighbor)).toBeDefined()
    },
  )

  it('keeps the pen rotation when the hit is exactly at the hex center', () => {
    const center = cubeToPixel(anchor)
    expect(
      resolveLaurAddonEdge(
        anchor,
        { x: center.x, z: center.y },
        2.5,
        allRotations,
      )?.rotation,
    ).toBe(2.5)
  })

  it.each([
    [Pieces.laurWallLong, halfStepRotations],
    [Pieces.laurWallArch, halfStepRotations],
    [Pieces.laurWallLongStackable, halfStepRotations],
    [Pieces.laurWallShort, integerRotations],
    [Pieces.laurWallShortStackable, integerRotations],
    [Pieces.laurWallRuin1, allRotations],
    [Pieces.laurWallRuin2, allRotations],
    [Pieces.laurWallRuin3, allRotations],
  ])('honors allowed rotations for %s', (pieceID, rotations) => {
    expect(getPossibleRotationsForPenMode(pieceID)).toEqual(rotations)
  })

  it.each(
    squarePillarIDs.flatMap((pillarID) =>
      integerRotations.flatMap((pillarRotation) =>
        addonIDs.map((pieceID) => [pillarID, pillarRotation, pieceID] as const),
      ),
    ),
  )(
    'snaps %s at square pillar rotation %s to %s port options',
    (pillarID, pillarRotation, pieceID) => {
      const expectedCount =
        pieceID === Pieces.laurWallRuin1 ||
        pieceID === Pieces.laurWallRuin2 ||
        pieceID === Pieces.laurWallRuin3
          ? 4
          : 2
      expect(
        getLaurAddonPortRotations(pieceID, pillarID, pillarRotation),
      ).toHaveLength(expectedCount)
    },
  )

  it.each(
    triangleRotations.flatMap((pillarRotation) =>
      addonIDs.map((pieceID) => [pillarRotation, pieceID] as const),
    ),
  )(
    'snaps %s at triangle pillar rotation %s to the matching ports',
    (pillarRotation, pieceID) => {
      const isHalfStep = !Number.isInteger(pillarRotation)
      const isRuin =
        pieceID === Pieces.laurWallRuin1 ||
        pieceID === Pieces.laurWallRuin2 ||
        pieceID === Pieces.laurWallRuin3
      const isLong =
        pieceID === Pieces.laurWallLong ||
        pieceID === Pieces.laurWallArch ||
        pieceID === Pieces.laurWallLongStackable
      const expectedCount = isRuin ? 3 : isLong === isHalfStep ? 3 : 0
      expect(
        getLaurAddonPortRotations(
          pieceID,
          Pieces.laurWallTrianglePillar,
          pillarRotation,
        ),
      ).toHaveLength(expectedCount)
    },
  )

  it.each([
    ...squarePillarIDs.flatMap((pillarID) =>
      integerRotations.flatMap((pillarRotation) =>
        addonIDs.map((pieceID) => [pillarID, pillarRotation, pieceID] as const),
      ),
    ),
    ...triangleRotations.flatMap((pillarRotation) =>
      addonIDs.map(
        (pieceID) =>
          [Pieces.laurWallTrianglePillar, pillarRotation, pieceID] as const,
      ),
    ),
  ])(
    'offers only open ports for %s at rotation %s and %s',
    (pillarID, pillarRotation, pieceID) => {
      const pillar = makePiece('pillar', pillarID, anchor, pillarRotation)
      expect(
        getLaurAddonOpenRotations(pieceID, pillarHit(pillar), 0, [pillar]),
      ).toEqual(getLaurAddonPortRotations(pieceID, pillarID, pillarRotation))
    },
  )

  it('returns no port rotations when none match and free rotations away from pillars', () => {
    const longRotations = getPossibleRotationsForPenMode(Pieces.laurWallLong)
    expect(
      getLaurAddonAllowedRotations(Pieces.laurWallLong, {
        inventoryID: Pieces.laurWallTrianglePillar,
        pieceRotation: 0,
      }),
    ).toEqual([])
    expect(getLaurAddonAllowedRotations(Pieces.laurWallLong)).toEqual(
      longRotations,
    )
  })

  it('uses free rotations away from pillars and open candidates on them', () => {
    const pillar = makePiece('pillar', Pieces.laurWallSquarePillar, anchor, 0)
    const hit = pillarHit(pillar)
    expect(
      getLaurAddonRotationChoices(Pieces.laurWallLong, undefined, [], 2.5),
    ).toEqual(getPossibleRotationsForPenMode(Pieces.laurWallLong))
    expect(
      getLaurAddonRotationChoices(Pieces.laurWallLong, hit, [pillar], 2.5),
    ).toEqual([1.5, 4.5])
    const noPortHit = {
      ...hit,
      inventoryID: Pieces.laurWallTrianglePillar,
      pieceRotation: 0,
    }
    expect(
      getLaurAddonRotationChoices(
        Pieces.laurWallLong,
        noPortHit,
        [makePiece('triangle', Pieces.laurWallTrianglePillar, anchor, 0)],
        2.5,
      ),
    ).toEqual([2.5])
  })

  it('only offers open ports and ignores the add-on being dragged', () => {
    const pillar = makePiece('pillar', Pieces.laurWallSquarePillar, anchor, 0)
    const occupying = makePiece('ruin', Pieces.laurWallRuin1, anchor, 0)
    const otherPort = makePiece('other-port', Pieces.laurWallRuin1, anchor, 3)
    const hit = pillarHit(pillar)
    expect(
      getLaurAddonOpenRotations(Pieces.laurWallShort, hit, 0, [
        pillar,
        occupying,
      ]),
    ).toEqual([3])
    expect(
      getLaurAddonOpenRotations(
        Pieces.laurWallShort,
        hit,
        0,
        [pillar, occupying],
        'ruin',
      ),
    ).toEqual([0, 3])
    expect(
      getLaurAddonOpenRotations(Pieces.laurWallShort, hit, 0, [
        pillar,
        occupying,
        otherPort,
      ]),
    ).toEqual([])
    expect(
      getLaurAddonOpenRotations(Pieces.laurWallShort, hit, 0, [
        pillar,
        makePiece('upper-ruin', Pieces.laurWallRuin1, anchor, 0, 12),
      ]),
    ).toEqual([0, 3])
  })

  it('prefers open ports that reach a matching second pillar', () => {
    const pillar = makePiece('pillar', Pieces.laurWallSquarePillar, anchor, 0)
    const rotation = 1.5
    const farEnd = getPortAddonEnds({
      inventoryID: Pieces.laurWallLong,
      pieceCoords: anchor,
      rotation,
    })?.[1]
    if (!farEnd) throw new Error('missing bridge endpoint')
    const secondPillarRotation = [0, 1, 2, 3, 4, 5].find((candidate) =>
      getLaurAddonPortRotations(
        Pieces.laurWallLong,
        Pieces.laurWallSquarePillar,
        candidate,
      ).includes(farEnd.rotation),
    )
    if (secondPillarRotation === undefined) {
      throw new Error('missing matching pillar rotation')
    }
    const secondPillar = makePiece(
      'second-pillar',
      Pieces.laurWallSquarePillar,
      farEnd.coords,
      secondPillarRotation,
    )
    expect(
      getLaurAddonOpenRotations(Pieces.laurWallLong, pillarHit(pillar), 0, [
        pillar,
        secondPillar,
      ]),
    ).toEqual([rotation])
    // The pillar's cell on the board is one level above its saved altitude.
    expect(
      getLaurAddonOpenRotations(
        Pieces.laurWallLong,
        { ...pillarHit(pillar), boardPieceUID: pillar.uid },
        1,
        [pillar, secondPillar],
      ),
    ).toEqual([rotation])
  })

  it('holds a chosen port near a boundary, keeps hand turns, then changes clearly', () => {
    const hex = pillarHit(
      makePiece('pillar', Pieces.laurWallSquarePillar, anchor, 0),
    )
    const first = getLaurAddonAim(
      null,
      Pieces.laurWallRuin1,
      hex,
      featurePoint(anchor, 0),
      [0, 3],
      0,
    )
    if (!first) throw new Error('missing first port aim')
    const firstPoint = getLaurAddonFeaturePoint(anchor, 0)
    const oppositePoint = getLaurAddonFeaturePoint(anchor, 3)
    if (!firstPoint || !oppositePoint) {
      throw new Error('missing test port points')
    }
    const nearBoundary = {
      x:
        (firstPoint.x + oppositePoint.x) / 2 +
        (firstPoint.x - oppositePoint.x) * 0.01,
      z:
        (firstPoint.z + oppositePoint.z) / 2 +
        (firstPoint.z - oppositePoint.z) * 0.01,
    }
    expect(
      getLaurAddonAim(first, Pieces.laurWallRuin1, hex, nearBoundary, [0, 3], 0)
        ?.rotation,
    ).toBe(0)
    const turned = turnLaurAddonAim(first, 1)
    expect(
      getLaurAddonAim(
        turned,
        Pieces.laurWallRuin1,
        hex,
        featurePoint(anchor, 0),
        [0, 3],
        0,
      )?.rotation,
    ).toBe(3)
    expect(
      getLaurAddonAim(
        turned,
        Pieces.laurWallRuin1,
        hex,
        featurePoint(anchor, 3),
        [0, 3],
        0,
      )?.rotation,
    ).toBe(3)
    expect(
      getLaurAddonAim(
        turned,
        Pieces.laurWallRuin1,
        hex,
        featurePoint(anchor, 3),
        [],
        0,
      ),
    ).toBeNull()
  })

  it('cycles hotkeys only through the constrained port rotations', () => {
    const allowed = getLaurAddonAllowedRotations(Pieces.laurWallLong, {
      inventoryID: Pieces.laurWallSquarePillar,
      pieceRotation: 0,
    })
    expect(allowed).toEqual([1.5, 4.5])
    let rotation = allowed[0]
    const setRotation = (next: number) => {
      rotation = next
    }
    doPenModeRotation(Pieces.laurWallLong, rotation, setRotation, allowed)
    expect(rotation).toBe(4.5)
    doPenModeRotation(Pieces.laurWallLong, rotation, setRotation, allowed)
    expect(rotation).toBe(1.5)
    doPenModeCounterRotation(
      Pieces.laurWallLong,
      rotation,
      setRotation,
      allowed,
    )
    expect(rotation).toBe(4.5)
  })

  it('uses the same port-snapped resolution for click and hover preview', () => {
    const board = makeTable(9)
    const tableHex = hexAt(board, anchor, 0)
    if (!tableHex) throw new Error('missing test table hex')
    const pointerHex = {
      ...tableHex,
      inventoryID: Pieces.laurWallSquarePillar,
      pieceRotation: 0,
      boardPieceUID: 'pillar',
    }
    const longWall = piecesSoFar[Pieces.laurWallLong]
    const hitPoint = featurePoint(anchor, 4.5)
    const clickResolution = resolvePlacement(longWall, pointerHex, 0.5, board, {
      worldPoint: hitPoint,
    })
    const hoverResolution = getPlacementPreviewState(
      longWall,
      pointerHex,
      0.5,
      board,
      hitPoint,
    ).resolution
    expect(hoverResolution).toEqual(clickResolution)
  })

  it('keeps the requested rotation away from a matching pillar', () => {
    const board = makeTable(9)
    const pointerHex = hexAt(board, anchor, 0)
    if (!pointerHex) throw new Error('missing test table hex')
    const piece = piecesSoFar[Pieces.laurWallLong]
    const first = resolvePlacement(piece, pointerHex, 2.5, board, {
      worldPoint: featurePoint(anchor, 0),
    })
    const second = resolvePlacement(piece, pointerHex, 2.5, board, {
      worldPoint: featurePoint(anchor, 3),
    })
    expect(first).toMatchObject({ rotation: 2.5 })
    expect(second).toMatchObject({ rotation: 2.5 })
  })

  it('holds a requested rotation on a matching pillar with no open port', () => {
    const board = makeTable(9)
    const tableHex = hexAt(board, anchor, 0)
    if (!tableHex) throw new Error('missing test table hex')
    const pointerHex = {
      ...tableHex,
      inventoryID: Pieces.laurWallTrianglePillar,
      pieceRotation: 0,
      boardPieceUID: 'pillar',
    }
    expect(
      resolvePlacement(
        piecesSoFar[Pieces.laurWallLong],
        pointerHex,
        2.5,
        board,
        { worldPoint: featurePoint(anchor, 4.5) },
      ),
    ).toMatchObject({ rotation: 2.5 })
  })

  it('keeps a hand-turned port through placement resolution', () => {
    const board = makeTable(9)
    const pillar = makePiece('pillar', Pieces.laurWallSquarePillar, anchor, 0)
    const hit = pillarHit(pillar)
    const point = featurePoint(anchor, 1.5)
    const candidates = getLaurAddonOpenRotations(Pieces.laurWallLong, hit, 0, [
      pillar,
    ])
    const aimed = getLaurAddonAim(
      null,
      Pieces.laurWallLong,
      hit,
      point,
      candidates,
      0,
    )
    if (!aimed) throw new Error('missing test port aim')
    const turned = turnLaurAddonAim(aimed, 1)
    expect(
      resolvePlacement(
        piecesSoFar[Pieces.laurWallLong],
        hit,
        turned.rotation,
        board,
        { worldPoint: point, laurAddonAim: turned },
      ),
    ).toMatchObject({ rotation: turned.rotation })
  })

  it('does not key add-on drag reevaluation to exact pointer coordinates', () => {
    const board = makeTable(9)
    const hex = hexAt(board, anchor, 0)
    if (!hex) throw new Error('missing test table hex')
    const piece = piecesSoFar[Pieces.laurWallLong]
    const bp = makePiece('addon', piece.id, anchor, 1.5)
    expect(getDragTargetKey(piece, bp, hex, { x: 1, z: 2 })).toBe(
      getDragTargetKey(piece, bp, hex, { x: 3, z: 4 }),
    )
  })

  it('does not mutate the anchor or world hit point', () => {
    const frozenAnchor = Object.freeze({ ...anchor })
    const center = cubeToPixel(anchor)
    const hitPoint = Object.freeze({
      x: center.x + 0.4,
      z: center.y + 0.2,
    })
    const before = { anchor: { ...anchor }, hitPoint: { ...hitPoint } }
    resolveLaurAddonEdge(frozenAnchor, hitPoint, 0, allRotations)
    expect({ anchor: frozenAnchor, hitPoint }).toEqual(before)
  })
})

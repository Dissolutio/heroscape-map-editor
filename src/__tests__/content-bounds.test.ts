import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { getContentBounds, getContentWorldBounds } from '../data/contentBounds'
import { getInfiniteMapContentBounds } from '../data/infiniteMap'
import {
  getPieceFootprintCells,
  hexesTouchingCell,
} from '../data/hexGrid/pieceCells'
import { getPieceFeatureIds } from '../data/hexGrid/pieceFeatures'
import { getLaurAddonFootprint } from '../data/laurAddonFootprints'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getVoidMatHexes } from '../data/voidMat'
import { type BoardPiece, type CubeCoordinate, Pieces } from '../types'
import { getContentBoundsBox } from '../utils/camera-utils'
import { HEXGRID_HEX_HEIGHT } from '../utils/constants'
import { cubeToPixel, hexUtilsCubeToOddR } from '../utils/hex-utils'
import { getBoardHex3DCoords } from '../utils/map-utils'

const piece = (
  inventoryID: string,
  q = 0,
  r = 0,
  rotation = 0,
  altitude = 0,
): BoardPiece => ({
  uid: 'piece',
  inventoryID,
  pieceCoords: { q, r, s: -q - r },
  rotation,
  altitude,
})

const marker: ObjectiveMarker = {
  uid: 'marker',
  anchor: { q: 0, r: -1, s: 1, altitude: 3 },
  size: 2,
  rotation: 1,
  style: 'black',
  content: { kind: 'number', value: 1 },
}

function expectContains(
  bounds: ReturnType<typeof getContentBounds>,
  coords: CubeCoordinate,
) {
  if (bounds.empty) throw new Error('Expected non-empty bounds')
  const { x, y } = hexUtilsCubeToOddR(coords)
  expect(x).toBeGreaterThanOrEqual(bounds.rectangle.originQ)
  expect(x).toBeLessThan(bounds.rectangle.originQ + bounds.rectangle.width)
  expect(y).toBeGreaterThanOrEqual(bounds.rectangle.originR)
  expect(y).toBeLessThan(bounds.rectangle.originR + bounds.rectangle.length)
}

describe('content bounds', () => {
  it('distinguishes an empty board from a marker-only board', () => {
    expect(getContentBounds([])).toEqual({ empty: true })
    const emptyWorldBounds = getContentWorldBounds(getContentBounds([]))
    expect(emptyWorldBounds.min.x).toBeLessThan(0)
    expect(emptyWorldBounds.max.x).toBeGreaterThan(0)
    expect(emptyWorldBounds.min.y).toBeLessThan(0)
    expect(emptyWorldBounds.max.y).toBeGreaterThan(0)
    expect(getContentBoundsBox(getContentBounds([])).isEmpty()).toBe(false)
    const bounds = getContentBounds([], [marker])
    if (bounds.empty) throw new Error('Expected marker bounds')
    expect(bounds.rectangle).toEqual({
      originQ: -1,
      originR: -1,
      width: 2,
      length: 2,
    })
    expect(bounds.world.center.y).toBeCloseTo(3 * HEXGRID_HEX_HEIGHT)
  })

  it('returns exact single-hex bounds and includes registered height', () => {
    const bounds = getContentBounds([piece(Pieces.tree10, -2, -3, 0, 4)])
    if (bounds.empty) throw new Error('Expected piece bounds')
    const center = cubeToPixel({ q: -2, r: -3, s: 5 })
    expect(bounds.rectangle).toEqual({
      originQ: -4,
      originR: -3,
      width: 1,
      length: 1,
    })
    expect(bounds.world.center.x).toBeCloseTo(center.x)
    expect(bounds.world.center.z).toBeCloseTo(center.y)
    expect(bounds.world.min.y).toBeCloseTo(4 * HEXGRID_HEX_HEIGHT)
    expect(bounds.world.max.y).toBeCloseTo(
      (4 + piecesSoFar[Pieces.tree10].height) * HEXGRID_HEX_HEIGHT,
    )
  })

  it('includes rotated multi-hex footprints across negative odd rows', () => {
    const bounds = getContentBounds([piece('g2', 0, -1, 1)])
    if (bounds.empty) throw new Error('Expected piece bounds')
    expect(bounds.rectangle).toEqual({
      originQ: -1,
      originR: -1,
      width: 2,
      length: 2,
    })
    expect(bounds.world.center.x).toBeCloseTo(-Math.sqrt(3) / 4)
    expect(bounds.world.center.z).toBeCloseTo(-0.75)
  })

  it('translates world bounds without changing size, even across row parity', () => {
    const first = getContentBounds([piece('g2', -3, -2, 1, 2)])
    const second = getContentBounds([piece('g2', 2, 1, 1, 2)])
    if (first.empty || second.empty) throw new Error('Expected piece bounds')
    const delta = cubeToPixel({ q: 5, r: 3, s: -8 })
    expect(second.world.center.x - first.world.center.x).toBeCloseTo(delta.x)
    expect(second.world.center.z - first.world.center.z).toBeCloseTo(delta.y)
    expect(second.world.size.x).toBeCloseTo(first.world.size.x)
    expect(second.world.size.z).toBeCloseTo(first.world.size.z)
    expect(second.rectangle.originR - first.rectangle.originR).toBe(3)
  })

  it('covers rotated templates and declared cells for every registered piece', () => {
    for (const definition of Object.values(piecesSoFar)) {
      for (let step = 0; step < 6; step++) {
        const rotation =
          definition.id === Pieces.deflectorShield ||
          definition.id === Pieces.laurWallLong ||
          definition.id === Pieces.laurWallLongStackable ||
          definition.id === Pieces.laurWallArch
            ? step + 0.5
            : step
        const placed = piece(definition.id, -4, -3, rotation, 2)
        const bounds = getContentBounds([placed])
        for (const hex of getPieceTemplateCoords({
          clickedHex: placed.pieceCoords,
          rotation,
          template: definition.template,
          isVsTile: false,
        })) {
          expectContains(bounds, hex)
        }
        for (const cell of getPieceFootprintCells(placed)) {
          for (const hex of cell.hexes) expectContains(bounds, hex)
          if (bounds.empty) throw new Error('Expected piece bounds')
          expect(bounds.world.min.y).toBeLessThanOrEqual(
            cell.bottom * HEXGRID_HEX_HEIGHT,
          )
          expect(bounds.world.max.y).toBeGreaterThanOrEqual(
            cell.top * HEXGRID_HEX_HEIGHT,
          )
        }
        for (const feature of getPieceFeatureIds(placed)?.featureIds ?? []) {
          for (const hex of hexesTouchingCell(feature)) {
            expectContains(bounds, hex)
          }
        }
        const addon = getLaurAddonFootprint({
          inventoryID: placed.inventoryID,
          anchor: placed.pieceCoords,
          rotation,
          altitude: placed.altitude,
        })
        for (const hex of [
          ...(addon?.endHexes ?? []),
          ...(addon?.blockedHexes ?? []),
        ]) {
          expectContains(bounds, hex)
        }
      }
    }
  })

  it('covers Laur ruin side and vertex rotations', () => {
    for (const id of [
      Pieces.laurWallRuin1,
      Pieces.laurWallRuin2,
      Pieces.laurWallRuin3,
    ]) {
      for (let halfStep = 0; halfStep < 12; halfStep++) {
        const placed = piece(id, -3, 2, halfStep / 2)
        const addon = getLaurAddonFootprint({
          inventoryID: id,
          anchor: placed.pieceCoords,
          altitude: placed.altitude,
          rotation: placed.rotation,
        })
        if (!addon) throw new Error('Expected Laur ruin footprint')
        const bounds = getContentBounds([placed])
        for (const hex of [
          ...addon.endHexes,
          ...addon.blockedHexes,
          ...hexesTouchingCell(addon.featureId),
        ]) {
          expectContains(bounds, hex)
        }
      }
    }
  })

  it.each([
    [
      'start-zone fixture',
      [
        piece(Pieces.startZone1, 1, 2),
        piece(Pieces.startZone2, 3, 2),
        piece(Pieces.grass1, 5, 4),
        piece(Pieces.grass1, 6, 5),
      ],
    ],
    [
      'Void Mat fixture',
      (() => {
        const mat = piece(Pieces.voidMat, 4, 0)
        return [
          mat,
          ...getVoidMatHexes(mat).map((hex) =>
            piece(Pieces.grass1, hex.q, hex.r),
          ),
        ]
      })(),
    ],
    [
      'normal fixture map',
      [
        piece(Pieces.grass1, 0, 2),
        piece(Pieces.grass1, 1, 2),
        piece(Pieces.grass1, 2, 2),
        piece(Pieces.sand1, 1, 3),
        piece(Pieces.rock1, 1, 2, 0, 1),
      ],
    ],
  ])('matches rendered piece coordinates for the %s', (_, boardPieces) => {
    const box = getContentBoundsBox(getContentBounds(boardPieces))

    for (const boardPiece of boardPieces) {
      const definition = piecesSoFar[boardPiece.inventoryID]
      for (const hex of getPieceTemplateCoords({
        clickedHex: boardPiece.pieceCoords,
        rotation: boardPiece.rotation,
        template: definition.template,
        isVsTile: false,
      })) {
        const { x, y, z } = getBoardHex3DCoords({
          ...hex,
          altitude: boardPiece.altitude,
        })
        expect(box.containsPoint(new Vector3(x, y, z))).toBe(true)
      }
    }
  })

  it('frames by content only on infinite maps; fixed sizes keep their own', () => {
    const pieces = [piece(Pieces.grass1, 20, 0)]
    for (const shape of ['rectangle', 'hexagon']) {
      expect(getInfiniteMapContentBounds({ shape }, pieces)).toBeUndefined()
    }
    expect(getInfiniteMapContentBounds({ shape: 'infinite' }, pieces)).toEqual(
      getContentBounds(pieces),
    )
    expect(getInfiniteMapContentBounds({ shape: 'infinite' }, [])).toEqual({
      empty: true,
    })
  })

  it('includes rim edges and distant Laur ends, not only their anchors', () => {
    const battlement = piece(Pieces.battlement)
    const longWall = piece(Pieces.laurWallLong, 100000, -100000, 0.5)
    const bounds = getContentBounds([battlement, longWall])
    const feature = getPieceFeatureIds(battlement)
    expect(feature?.featureIds).toHaveLength(1)
    const addon = getLaurAddonFootprint({
      inventoryID: longWall.inventoryID,
      anchor: longWall.pieceCoords,
      altitude: 0,
      rotation: longWall.rotation,
    })
    if (!addon || bounds.empty) throw new Error('Expected bounds and footprint')
    for (const hex of [...addon.endHexes, ...addon.blockedHexes]) {
      expectContains(bounds, hex)
    }
    expect(bounds.rectangle.width).toBeGreaterThan(40000)
  })

  it('does not mutate inputs and rejects unknown pieces', () => {
    const pieces = [piece(Pieces.voidMat, -1, -1, 2), piece('g1')]
    const markers = [marker]
    const before = structuredClone({ pieces, markers })
    Object.freeze(pieces[0].pieceCoords)
    Object.freeze(pieces[0])
    Object.freeze(pieces)
    Object.freeze(marker.anchor)
    Object.freeze(marker)
    Object.freeze(markers)
    getContentBounds(pieces, markers)
    expect({ pieces, markers }).toEqual(before)
    expect(() => getContentBounds([piece('unknown')])).toThrow('Unknown piece')
  })
})

import { describe, expect, it } from 'vitest'
import { ShapePath } from 'three'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { Pieces } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import {
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
  HEXGRID_SPACING,
  SVG_HEX_RADIUS,
} from '../utils/constants'
import { getExportBorderColor } from '../pdf-svg-shared/exportBorderColor'
import { getSvgHexBorderColor } from '../svg-map/getSvgHexColors'
import { isFluidTerrainHex } from '../utils/board-utils'
import { svgColors } from '../world/maphex/hexColors'
import {
  FLAT_LABEL_SIZES,
  convertFlatTile,
  flatTilePolygonArea,
  getFlatTileArtworkLabels,
  getFlatTileCatalogueCoverage,
  getFlatTileCoverage,
  getFlatTileRecipe,
  getFlatTileTransform,
  renderFlatTileCoverageMarkdown,
  rotateFlatTileCoordinate,
  svgShapePathToFlatGeometries,
} from '../flat-tiles/converter'

const HEX_AREA = (3 * Math.sqrt(3) * HEXGRID_HEX_RADIUS ** 2) / 2
const closeTo = (actual: number, expected: number, tolerance = 1e-5) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)

const artworkPieceIDs = [
  Pieces.fortifiedWall,
  Pieces.cannon,
  Pieces.shipWall,
  Pieces.shipBow,
  Pieces.ropeLadder,
  Pieces.roadWall,
  Pieces.laurWallSquarePillar,
  Pieces.laurWallPillarStackable,
  Pieces.laurWallTrianglePillar,
  Pieces.laurWallShort,
  Pieces.laurWallShortStackable,
  Pieces.laurWallLong,
  Pieces.laurWallLongStackable,
  Pieces.laurWallArch,
  Pieces.laurWallRuin1,
  Pieces.laurWallRuin2,
  Pieces.laurWallRuin3,
  Pieces.deflectorShield,
  Pieces.voidMat,
  Pieces.twoWayPylon,
  Pieces.threeWayPylon,
  Pieces.voidMarker,
  Pieces.hive,
  Pieces.ruins2,
  Pieces.ruins3,
  Pieces.marvel,
  Pieces.marvelBroken,
  Pieces.marvelNoUpper,
  Pieces.marvelNoUpperBroken,
  Pieces.battlement,
  Pieces.ladder,
  Pieces.castleBaseCorner,
  Pieces.castleBaseStraight,
  Pieces.castleBaseEnd,
  Pieces.castleWallCorner,
  Pieces.castleWallStraight,
  Pieces.castleWallEnd,
  Pieces.castleArch,
  Pieces.castleArchNoDoor,
]

describe('flat-tile converter', () => {
  it.each([
    [Pieces.grass1, 1],
    [Pieces.grass3, 3],
    [Pieces.grass24, 24],
  ] as const)(
    'builds %s with the expected footprint area',
    (inventoryID, size) => {
      const recipe = getFlatTileRecipe(inventoryID)
      expect(recipe?.fillGeometry).toBeDefined()
      closeTo(flatTilePolygonArea(recipe!.fillGeometry!), size * HEX_AREA)
    },
  )

  it('creates a compound border ring with a real hole', () => {
    const recipe = getFlatTileRecipe(Pieces.grass24)
    expect(recipe?.borderGeometry).toBeDefined()
    const fillArea = flatTilePolygonArea(recipe!.fillGeometry!)
    const borderArea = flatTilePolygonArea(recipe!.borderGeometry!)
    expect(borderArea).toBeGreaterThan(0)
    expect(borderArea).toBeLessThan(fillArea)
  })

  it('keeps polygon triangles wound toward world +Y', () => {
    const geometry = getFlatTileRecipe(Pieces.grass1)!.fillGeometry!
    geometry.computeVertexNormals()
    const normals = geometry.getAttribute('normal')
    const averageY =
      Array.from({ length: normals.count }, (_, index) =>
        normals.getY(index),
      ).reduce((sum, value) => sum + value, 0) / normals.count
    expect(averageY).toBeGreaterThan(0.99)
  })

  it('converts filled SVG paths and omits open stroked paths', () => {
    const path = new ShapePath()
    path.moveTo(0, 0)
    path.bezierCurveTo(20, 0, 80, 0, 100, 50)
    path.lineTo(0, 100)
    path.currentPath?.closePath()
    path.moveTo(120, 0)
    path.lineTo(180, 80)
    const decorations = svgShapePathToFlatGeometries(path, {
      scale: 0.01,
      fillColor: '#123456',
    })
    expect(decorations).toHaveLength(1)
    const pathGeometry = decorations[0].geometry
    const pathNormals = pathGeometry.getAttribute('normal')
    const pathNormalY =
      Array.from({ length: pathNormals.count }, (_, index) =>
        pathNormals.getY(index),
      ).reduce((sum, value) => sum + value, 0) / pathNormals.count
    expect(pathNormalY).toBeGreaterThan(0.99)
  })

  it('rotates every integer footprint with cube-grid handedness', () => {
    const start = { q: 1, r: 0, s: -1 }
    const local = cubeToPixel(start)
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const target = cubeToPixel(rotateFlatTileCoordinate(start, rotation))
      const angle = (-rotation * Math.PI) / 3
      const rotatedX = local.x * Math.cos(angle) + local.y * Math.sin(angle)
      const rotatedZ = -local.x * Math.sin(angle) + local.y * Math.cos(angle)
      closeTo(rotatedX, target.x)
      closeTo(rotatedZ, target.y)
    }
  })

  it.each([Pieces.grass1, Pieces.grass3, Pieces.grass24])(
    'keeps %s footprint centroid on its template hexes through six rotations',
    (inventoryID) => {
      const piece = piecesSoFar[inventoryID]
      const recipe = getFlatTileRecipe(inventoryID)!
      const geometry = recipe.fillGeometry!
      const positions = geometry.getAttribute('position')
      const index = geometry.getIndex()
      const triangleCount = (index?.count ?? positions.count) / 3
      let totalArea = 0
      let centroidX = 0
      let centroidZ = 0
      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const points = [0, 1, 2].map((corner) => {
          const positionIndex = index
            ? index.getX(triangle * 3 + corner)
            : triangle * 3 + corner
          return {
            x: positions.getX(positionIndex),
            z: positions.getZ(positionIndex),
          }
        })
        const area =
          Math.abs(
            (points[1].x - points[0].x) * (points[2].z - points[0].z) -
              (points[1].z - points[0].z) * (points[2].x - points[0].x),
          ) / 2
        totalArea += area
        centroidX += (area * (points[0].x + points[1].x + points[2].x)) / 3
        centroidZ += (area * (points[0].z + points[1].z + points[2].z)) / 3
      }
      const localCentroid = {
        x: centroidX / totalArea,
        z: centroidZ / totalArea,
      }
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const cells = getPieceTemplateCoords({
          clickedHex: { q: 0, r: 0, s: 0 },
          rotation,
          template: piece.template,
          isVsTile: false,
        })
        const expected = cells.reduce(
          (center, cell) => {
            const pixel = cubeToPixel(cell)
            return { x: center.x + pixel.x, z: center.z + pixel.y }
          },
          { x: 0, z: 0 },
        )
        expected.x /= cells.length
        expected.z /= cells.length
        const angle = (-rotation * Math.PI) / 3
        closeTo(
          localCentroid.x * Math.cos(angle) + localCentroid.z * Math.sin(angle),
          expected.x,
        )
        closeTo(
          -localCentroid.x * Math.sin(angle) +
            localCentroid.z * Math.cos(angle),
          expected.z,
        )
      }
    },
  )

  it('keeps negative coordinates and placement-to-surface altitude', () => {
    const coordinates = { q: -2, r: 3, s: -1 }
    const pixel = cubeToPixel(coordinates)
    const transform = getFlatTileTransform({
      inventoryID: Pieces.grass1,
      rotation: 0,
      pieceCoords: coordinates,
      altitude: 2,
    })
    closeTo(transform.position[0], pixel.x * HEXGRID_SPACING)
    closeTo(transform.position[1], 3 * HEXGRID_HEX_HEIGHT)
    closeTo(transform.position[2], pixel.y * HEXGRID_SPACING)
  })

  it('keeps half-step rotation in the instance transform', () => {
    const transform = getFlatTileTransform({
      inventoryID: Pieces.deflectorShield,
      rotation: 0.5,
      pieceCoords: { q: 0, r: 0, s: 0 },
      altitude: 0,
    })
    closeTo(transform.rotationY, -Math.PI / 6)
  })

  it('returns labels separately from the instance rotation', () => {
    const converted = convertFlatTile({
      inventoryID: Pieces.grass1,
      rotation: 2,
      pieceCoords: { q: -1, r: 0, s: 1 },
      altitude: 0,
    })
    expect(converted?.label.text).toContain(Pieces.grass1)
    expect(converted?.label.position).toEqual(converted?.transform.position)
  })

  it('reuses cached geometry for a piece type and sources SVG fill colors', () => {
    const first = getFlatTileRecipe(Pieces.grass1)
    const second = getFlatTileRecipe(Pieces.grass1)
    expect(second).toBe(first)
    expect(second?.fillGeometry).toBe(first?.fillGeometry)
    expect(first?.fillColor).toBe(svgColors.grass)
  })

  it.each([
    Pieces.grass1,
    Pieces.asphalt1,
    Pieces.toxic1,
    Pieces.water1,
    Pieces.tree415,
  ])('uses the shared export border policy for %s', (inventoryID) => {
    const piece = piecesSoFar[inventoryID]
    const hex = {
      inventoryID,
      terrain: piece.terrain,
      altitude: 0,
      rotation: 0,
      boardHexID: '',
      boardPieceID: '',
      pieceCoords: { q: 0, r: 0, s: 0 },
    }
    const colorBorder = getSvgHexBorderColor(hex)
    const expected = (showColorBorders: boolean) =>
      getExportBorderColor({
        terrain: piece.terrain,
        isFluid: isFluidTerrainHex(piece.terrain),
        isSubLevel: false,
        useTerrainBorderColor: showColorBorders,
        colorBorder,
        defaultBorderColor: svgColors.glacierText,
      })

    expect(getFlatTileRecipe(inventoryID, false)?.borderColor).toBe(
      expected(false),
    )
    expect(getFlatTileRecipe(inventoryID, true)?.borderColor).toBe(
      expected(true),
    )
  })

  it('keeps the PDF toxic-outcrop border when color borders are off', () => {
    const inventoryID = Pieces.toxicOutcrop1
    const piece = piecesSoFar[inventoryID]
    const hex = {
      inventoryID,
      terrain: piece.terrain,
      altitude: 0,
      rotation: 0,
      boardHexID: '',
      boardPieceID: '',
      pieceCoords: { q: 0, r: 0, s: 0 },
    }

    expect(getFlatTileRecipe(inventoryID, false)?.borderColor).toBe(
      getSvgHexBorderColor(hex),
    )
  })

  it('applies the border style to artwork decorations as well as footprints', () => {
    const inventoryID = Pieces.laurPalm14
    const piece = piecesSoFar[inventoryID]
    const hex = {
      inventoryID,
      terrain: piece.terrain,
      altitude: 0,
      rotation: 0,
      boardHexID: '',
      boardPieceID: '',
      pieceCoords: { q: 0, r: 0, s: 0 },
    }

    expect(
      getFlatTileRecipe(inventoryID, false)?.decorations.map(
        ({ color }) => color,
      ),
    ).toContain(svgColors.glacierText)
    expect(
      getFlatTileRecipe(inventoryID, true)?.decorations.map(
        ({ color }) => color,
      ),
    ).toContain(getSvgHexBorderColor(hex))
  })

  it('keeps color and plain recipes in separate cache entries', () => {
    const colored = getFlatTileRecipe(Pieces.grass1, true)
    const plain = getFlatTileRecipe(Pieces.grass1, false)

    expect(plain).not.toBe(colored)
    expect(plain?.borderGeometry).not.toBe(colored?.borderGeometry)
    expect(plain?.borderColor).toBe(svgColors.glacierText)
    expect(colored?.borderColor).toBe(svgColors.outline1)
  })

  it.each([
    Pieces.fortifiedWall,
    Pieces.hive,
    Pieces.ruins2,
    Pieces.ruins3,
    Pieces.ladder,
    Pieces.battlement,
    Pieces.shipWall,
    Pieces.shipBow,
    Pieces.cannon,
    Pieces.ropeLadder,
    Pieces.roadWall,
    Pieces.laurWallShort,
    Pieces.laurWallLong,
    Pieces.laurWallArch,
    Pieces.laurWallRuin1,
    Pieces.deflectorShield,
    Pieces.voidMat,
    Pieces.voidMarker,
    Pieces.twoWayPylon,
    Pieces.threeWayPylon,
  ])('does not add an SVG-absent hex footprint to %s', (inventoryID) => {
    const recipe = getFlatTileRecipe(inventoryID)
    expect(recipe?.fillGeometry).toBeUndefined()
    expect(recipe?.borderGeometry).toBeUndefined()
  })

  it.each([
    Pieces.laurWallSquarePillar,
    Pieces.laurWallPillarStackable,
    Pieces.laurWallTrianglePillar,
    Pieces.castleBaseCorner,
    Pieces.castleBaseStraight,
    Pieces.castleBaseEnd,
    Pieces.castleWallCorner,
    Pieces.castleWallStraight,
    Pieces.castleWallEnd,
    Pieces.glyphPower,
    Pieces.glyphTreasure,
  ])('keeps the SVG-drawn hex footprint for %s', (inventoryID) => {
    const recipe = getFlatTileRecipe(inventoryID)
    expect(recipe?.fillGeometry).toBeDefined()
    expect(recipe?.borderGeometry).toBeDefined()
  })

  it.each([
    [Pieces.castleWallStraight, svgColors.castleWall],
    [Pieces.castleBaseStraight, svgColors.castleBase],
    [Pieces.laurWallSquarePillar, svgColors.outlineLaurWall],
  ])('keeps the terrain border for %s in both border modes', (id, color) => {
    expect(getFlatTileRecipe(id, true)?.borderColor).toBe(color)
    expect(getFlatTileRecipe(id, false)?.borderColor).toBe(color)
  })

  it.each([Pieces.brush9, Pieces.palm14, Pieces.palm15, Pieces.palm16])(
    'draws a gray orientation line for %s',
    (id) => {
      const line = getFlatTileRecipe(id)?.decorations[0]
      expect(line?.color).toBe('#999999')
      line?.geometry.computeBoundingBox()
      const bounds = line?.geometry.boundingBox
      expect(bounds).toBeDefined()
      expect(bounds!.max.z).toBeLessThan(-0.45 * HEXGRID_HEX_RADIUS)
      expect(bounds!.min.z).toBeLessThan(-0.8 * HEXGRID_HEX_RADIUS)
      expect(bounds!.max.z - bounds!.min.z).toBeGreaterThan(
        (bounds!.max.x - bounds!.min.x) * 3,
      )
    },
  )

  it('keeps the pillar shape pink without color borders', () => {
    for (const id of [
      Pieces.laurWallSquarePillar,
      Pieces.laurWallPillarStackable,
      Pieces.laurWallTrianglePillar,
    ]) {
      const colors = getFlatTileRecipe(id, false)?.decorations.map(
        (decoration) => decoration.color,
      )
      expect(colors).toEqual([svgColors.outlineLaurWall])
    }
  })

  it('converts every catalogue piece at integer and half-step rotations', () => {
    for (const piece of Object.values(piecesSoFar)) {
      for (let halfStep = 0; halfStep < 12; halfStep += 1) {
        expect(() =>
          convertFlatTile({
            inventoryID: piece.id,
            rotation: halfStep / 2,
            pieceCoords: { q: 0, r: 0, s: 0 },
            altitude: 0,
          }),
        ).not.toThrow()
      }
    }
  })

  it.each([
    [Pieces.snow1, 1],
    [Pieces.ice1, 1],
    [Pieces.road1, 4],
    [Pieces.toxic1, 3],
    [Pieces.toxicWater1, 3],
    [Pieces.wood2, 6],
  ] as const)(
    'converts the %s SVG decoration paths into footprint geometry',
    (inventoryID, minimumDecorationCount) => {
      const recipe = getFlatTileRecipe(inventoryID)!
      expect(recipe.decorations.length).toBeGreaterThanOrEqual(
        minimumDecorationCount,
      )
      expect(
        convertFlatTile({
          inventoryID,
          rotation: 2,
          pieceCoords: { q: 0, r: 0, s: 0 },
          altitude: 0,
        })?.recipe.decorations,
      ).toBe(recipe.decorations)
      expect(recipe.coverage).toBe('full')
    },
  )

  it('keeps terrain decoration vertices inside their filled footprint', () => {
    const cross = (
      first: [number, number],
      second: [number, number],
      third: [number, number],
    ) =>
      (second[0] - first[0]) * (third[1] - first[1]) -
      (second[1] - first[1]) * (third[0] - first[0])

    const containsPoint = (
      geometry: NonNullable<
        ReturnType<typeof getFlatTileRecipe>
      >['fillGeometry'],
      point: [number, number],
    ) => {
      if (!geometry) return false
      const positions = geometry.getAttribute('position')
      const index = geometry.getIndex()
      const triangleCount = (index?.count ?? positions.count) / 3
      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const points = [0, 1, 2].map((corner) => {
          const vertex = index
            ? index.getX(triangle * 3 + corner)
            : triangle * 3 + corner
          return [positions.getX(vertex), positions.getZ(vertex)] as [
            number,
            number,
          ]
        })
        const signs = [
          cross(points[0], points[1], point),
          cross(points[1], points[2], point),
          cross(points[2], points[0], point),
        ]
        if (
          signs.every((value) => value >= -1e-5) ||
          signs.every((value) => value <= 1e-5)
        ) {
          return true
        }
      }
      return false
    }

    for (const inventoryID of [
      Pieces.snow1,
      Pieces.ice1,
      Pieces.road1,
      Pieces.toxic1,
      Pieces.toxicWater1,
      Pieces.wood2,
    ]) {
      const recipe = getFlatTileRecipe(inventoryID)!
      for (const decoration of recipe.decorations) {
        const positions = decoration.geometry.getAttribute('position')
        for (let index = 0; index < positions.count; index += 1) {
          expect(
            containsPoint(recipe.fillGeometry, [
              positions.getX(index),
              positions.getZ(index),
            ]),
          ).toBe(true)
        }
      }
    }
  })

  it('returns SVG labels as upright text with SVG-matched positions', () => {
    // Upright text has no wall angle, and the SVG view's own color.
    expect(getFlatTileArtworkLabels(Pieces.glyphPower)).toEqual([
      {
        text: '?',
        position: [0, 0, 0],
        ...FLAT_LABEL_SIZES.glyph,
        color: svgColors.glyphText,
        noOutline: true,
      },
    ])
    expect(getFlatTileArtworkLabels(Pieces.tree10)).toEqual([
      {
        text: '10',
        position: [0, 0, 0],
        ...FLAT_LABEL_SIZES.height,
        color: svgColors.evergreenText,
      },
    ])
    const doorPosition = getFlatTileArtworkLabels(Pieces.castleArch, 2).find(
      ({ text }) => text === 'D O O R',
    )?.position
    // On the door's middle hex. The SVG turns the word around here, not its place.
    closeTo(doorPosition![0], (-HEXGRID_HEX_RADIUS * Math.sqrt(3)) / 2)
    closeTo(doorPosition![2], 1.5 * HEXGRID_HEX_RADIUS)
    const laurArchLabel = getFlatTileArtworkLabels(Pieces.laurWallArch, 0.5)[0]
    // The middle of the wall, which runs from 0.25 to 3 hex radii.
    const laurArchX = 1.625 * HEXGRID_HEX_RADIUS
    closeTo(laurArchLabel.position[0], laurArchX * Math.cos(Math.PI / 6))
    closeTo(laurArchLabel.position[2], laurArchX * Math.sin(Math.PI / 6))
    const outcropRing = [
      [2 * HEXGRID_HEX_APOTHEM, 0],
      [HEXGRID_HEX_APOTHEM, 1.5 * HEXGRID_HEX_RADIUS],
      [-HEXGRID_HEX_APOTHEM, 1.5 * HEXGRID_HEX_RADIUS],
      [-2 * HEXGRID_HEX_APOTHEM, 0],
      [-HEXGRID_HEX_APOTHEM, -1.5 * HEXGRID_HEX_RADIUS],
      [HEXGRID_HEX_APOTHEM, -1.5 * HEXGRID_HEX_RADIUS],
    ]
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const outcropLabels = getFlatTileArtworkLabels(Pieces.outcrop3, rotation)
      expect(outcropLabels.map(({ text }) => text)).toEqual(['5', '9', '7'])
      closeTo(outcropLabels[1].position[0], outcropRing[rotation][0])
      closeTo(outcropLabels[1].position[2], outcropRing[rotation][1])
      closeTo(outcropLabels[2].position[0], outcropRing[(rotation + 1) % 6][0])
      closeTo(outcropLabels[2].position[2], outcropRing[(rotation + 1) % 6][1])
    }
    expect(
      getFlatTileArtworkLabels(Pieces.glacier4, 3).map(({ text }) => text),
    ).toEqual(['7', '11', '11', '9'])
    expect(
      getFlatTileArtworkLabels(Pieces.glacier6, 5).map(({ text }) => text),
    ).toEqual(['9', '17', '17', '9', '17', '17'])
    expect(
      getFlatTileArtworkLabels(Pieces.shroudshroom13, 0)[0].position,
    ).not.toEqual(
      getFlatTileArtworkLabels(Pieces.shroudshroom13, 1)[0].position,
    )
  })

  it.each([Pieces.outcrop3, Pieces.glacier3, Pieces.glacier4, Pieces.glacier6])(
    '%s keeps each height label on its own hex at every rotation',
    (id) => {
      const key = (text: string, x: number, z: number) =>
        `${text}@${(x + 0).toFixed(3)},${(z + 0).toFixed(3)}`.replace(
          /-0\.000/g,
          '0.000',
        )
      const base = getFlatTileArtworkLabels(id, 0)
      for (let rotation = 0; rotation < 6; rotation += 1) {
        const angle = (rotation * Math.PI) / 3
        const expected = base.map(({ text, position: [x, , z] }) =>
          key(
            text,
            x * Math.cos(angle) - z * Math.sin(angle),
            x * Math.sin(angle) + z * Math.cos(angle),
          ),
        )
        const actual = getFlatTileArtworkLabels(id, rotation).map(
          ({ text, position: [x, , z] }) => key(text, x, z),
        )
        expect(actual.sort()).toEqual(expected.sort())
      }
    },
  )

  it.each([Pieces.castleArch, Pieces.castleArchNoDoor])(
    'separates the %s backing from its overlapping silhouette',
    (id) => {
      const recipe = getFlatTileRecipe(id)
      expect(recipe?.fillGeometry).toBeDefined()
      expect(recipe?.borderGeometry).toBeUndefined()
      expect(recipe?.decorations).toHaveLength(1)
      expect(recipe?.decorations[0].color).not.toBe(recipe?.fillColor)
    },
  )

  it.each([Pieces.castleArch, Pieces.castleArchNoDoor, Pieces.laurWallArch])(
    '%s has one word, in the middle of its wall at every rotation',
    (id) => {
      const recipe = getFlatTileRecipe(id)
      const wall = recipe?.decorations.slice(-1)[0]?.geometry
      wall?.computeBoundingBox()
      const box = wall?.boundingBox
      if (!box) throw new Error(`${id} has no wall`)
      const middle = (box.min.x + box.max.x) / 2
      for (let rotation = 0; rotation < 6; rotation += 0.5) {
        const angle = (rotation * Math.PI) / 3
        const labels = getFlatTileArtworkLabels(id, rotation)
        // No height: the 2D view doesn't show one here either.
        expect(labels.map(({ text }) => text)).toEqual([
          id === Pieces.laurWallArch ? 'ARCH' : 'D O O R',
        ])
        const [{ position, wallAngle, maxWidth }] = labels
        expect(wallAngle).toBeCloseTo(angle)
        expect(position[0]).toBeCloseTo(middle * Math.cos(angle), 4)
        expect(position[2]).toBeCloseTo(middle * Math.sin(angle), 4)
        expect(maxWidth).toBeLessThan(box.max.x - box.min.x)
      }
    },
  )

  it('puts the height of tree 415 in the middle of its four hexes', () => {
    const fill = getFlatTileRecipe(Pieces.tree415)?.fillGeometry
    fill?.computeBoundingBox()
    const box = fill?.boundingBox
    if (!box) throw new Error('Tree 415 has no shape')
    const x = (box.min.x + box.max.x) / 2
    const z = (box.min.z + box.max.z) / 2
    for (let rotation = 0; rotation < 6; rotation += 1) {
      const angle = (rotation * Math.PI) / 3
      const [label] = getFlatTileArtworkLabels(Pieces.tree415, rotation)
      expect(label.position[0]).toBeCloseTo(
        x * Math.cos(angle) - z * Math.sin(angle),
        4,
      )
      expect(label.position[2]).toBeCloseTo(
        x * Math.sin(angle) + z * Math.cos(angle),
        4,
      )
    }
  })

  it('draws start zones and glyphs smaller, so the land under them shows', () => {
    const halfWidth = (id: string) => {
      const geometry = getFlatTileRecipe(id)?.fillGeometry
      geometry?.computeBoundingBox()
      return geometry?.boundingBox?.max.x ?? 0
    }
    expect(halfWidth(Pieces.startZone1)).toBeGreaterThan(0)
    expect(halfWidth(Pieces.startZone1)).toBeCloseTo(
      halfWidth(Pieces.grass1) / 2,
    )
    expect(halfWidth(Pieces.glyphPower)).toBeLessThan(
      halfWidth(Pieces.grass1) * 0.75,
    )
  })

  it('reports every catalogue entry without equating undrawn pieces with coverage', () => {
    const coverage = getFlatTileCatalogueCoverage()
    expect(coverage).toHaveLength(Object.keys(piecesSoFar).length)
    expect(coverage.map((piece) => piece.inventoryID)).toEqual(
      Object.values(piecesSoFar)
        .map((piece) => piece.id)
        .sort((a, b) => a.localeCompare(b)),
    )
    expect(coverage.some((piece) => piece.coverage === 'none')).toBe(false)
    expect(getFlatTileCoverage(Pieces.startZone1).missing).toEqual([
      'Legacy start-zone concentric circles are not represented',
    ])
    expect(getFlatTileCoverage(Pieces.voidMat).missing).toEqual([
      'Void Mat cell-grid strokes are not represented',
    ])
    expect(getFlatTileCoverage(Pieces.twoWayPylon).missing).toEqual([
      'Thin black outlines on pylon panels are not represented',
    ])
    expect(renderFlatTileCoverageMarkdown()).toContain('`undrawnExportPieces`')
    expect(renderFlatTileCoverageMarkdown()).toContain(
      'set do not determine artwork coverage.',
    )
  })

  it.each(artworkPieceIDs)(
    'converts %s filled artwork for all six rotations',
    (inventoryID) => {
      const recipe = getFlatTileRecipe(inventoryID)
      expect(recipe?.decorations.length).toBeGreaterThan(0)
      expect(getFlatTileCoverage(inventoryID).coverage).not.toBe('none')

      for (let rotation = 0; rotation < 6; rotation += 1) {
        const converted = convertFlatTile({
          inventoryID,
          rotation,
          pieceCoords: { q: -1, r: 0, s: 1 },
          altitude: 0,
        })
        expect(converted?.recipe.decorations.length).toBeGreaterThan(0)
        closeTo(converted!.transform.rotationY, (-rotation * Math.PI) / 3)
      }

      for (const decoration of recipe!.decorations) {
        expect(
          decoration.geometry.getAttribute('position').count,
        ).toBeGreaterThan(0)
        expect(flatTilePolygonArea(decoration.geometry)).toBeGreaterThan(0)
      }
    },
  )

  it.each([
    Pieces.marvel,
    Pieces.marvelBroken,
    Pieces.marvelNoUpper,
    Pieces.marvelNoUpperBroken,
  ])('does not add an SVG-absent footprint to %s', (inventoryID) => {
    const recipe = getFlatTileRecipe(inventoryID)
    expect(recipe?.fillGeometry).toBeUndefined()
    expect(recipe?.borderGeometry).toBeUndefined()
    expect(recipe?.decorations.length).toBeGreaterThan(0)
  })

  it('keeps hive artwork available to Node-based converter tests', () => {
    const hive = getFlatTileRecipe(Pieces.hive)
    expect(hive?.decorations.length).toBeGreaterThan(0)
    expect(hive?.decorations.some(({ color }) => color === '#000000')).toBe(
      true,
    )
    expect(
      hive?.decorations.some(({ color }) => color === hive?.fillColor),
    ).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import * as shapeFunctions from '../pdf-svg-shared/hexPolygonPoints'

type ShapeFixture = {
  args: number[]
  scaleArgs: number[]
  borderWidthArg?: number
  offsetArg?: number
}

const withBorderWidth = (): ShapeFixture => ({
  args: [100, 0],
  scaleArgs: [0, 1],
  borderWidthArg: 1,
})

const shapeFixtures: Record<keyof typeof shapeFunctions, ShapeFixture> = {
  getRoadWallSvgPolygonPoints: withBorderWidth(),
  getShipWallSvgPolygonPoints: withBorderWidth(),
  generateArrowPath: { args: [100, 0.6], scaleArgs: [0] },
  getShipBowSvgPolygonPoints: withBorderWidth(),
  genWoodPlankPath1: withBorderWidth(),
  genWoodPlankPath2: withBorderWidth(),
  genWoodPlankPath3: withBorderWidth(),
  getBattlementSvgPolygonPoints: withBorderWidth(),
  getFortressBannerStripePolygons: { args: [100], scaleArgs: [0] },
  getBattlementSvgStrokePolygons: {
    args: [100, 8],
    scaleArgs: [0, 1],
  },
  getLadderSvgPolygonPoints: {
    args: [100, 0, 0],
    scaleArgs: [0, 1, 2],
    borderWidthArg: 1,
    offsetArg: 2,
  },
  getLadderSvgStrokePolygons: {
    args: [100, 4, 0],
    scaleArgs: [0, 1, 2],
    offsetArg: 2,
  },
  getHiveBlobSvgStrokePolygons: {
    args: [100, 20],
    scaleArgs: [0, 1],
  },
  getCastleArchShapeSvgPolygonPoints: withBorderWidth(),
  getCastleArchSvgFilledSilhouettePoints: {
    args: [100, 10, 4],
    scaleArgs: [0, 1, 2],
  },
  getCastleCornerShapeSvgPolygonPoints: withBorderWidth(),
  getCastleEndShapeSvgPolygonPoints: withBorderWidth(),
  getCastleStraightShapeSvgPolygonPoints: withBorderWidth(),
  getLaurShortWallPolygonPoints: { args: [100, 0.5], scaleArgs: [0] },
  getLaurLongWallSvgPolygonPoints: { args: [100], scaleArgs: [0] },
  getLaurLongWallPdfPolygonPoints: withBorderWidth(),
  getLaurWallRuinSvgPolygonPoints: { args: [100], scaleArgs: [0] },
  getLaurWallRuinPdfPolygonPoints: { args: [100], scaleArgs: [0] },
  getRuins2SvgPolygonPoints: withBorderWidth(),
  getRuins2SvgFilledPolygons: { args: [100, 20], scaleArgs: [0, 1] },
  getRuins3SvgPolygonPoints: withBorderWidth(),
  getRuins3SvgFilledPolygons: { args: [100, 20], scaleArgs: [0, 1] },
  getFortifiedWallSvgPolygonPoints: withBorderWidth(),
  getMarvelRuinsShapeSvgPath: { args: [100], scaleArgs: [0] },
  getMarvelRuinsSvgFilledPolygons: {
    args: [100, 20],
    scaleArgs: [0, 1],
  },
  getLaurPillarShape: withBorderWidth(),
  getLaurPillarPdfShape: withBorderWidth(),
  getJungleTriangleShape: withBorderWidth(),
  getHexagonSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  getHexagonPdfPolygonPointsAt00: withBorderWidth(),
  get1HexOutlineSvgPolygonPoints: withBorderWidth(),
  get2HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get2HexPdfPolygonPointsAt00: withBorderWidth(),
  get2HexOutlineSvgPolygonPoints: withBorderWidth(),
  get3HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get3HexPdfPolygonPointsAt00: withBorderWidth(),
  get3HexOutlineSvgPolygonPoints: withBorderWidth(),
  get3HexStraightSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get3HexStraightPdfPolygonPointsAt00: withBorderWidth(),
  get5HexStraightSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get5HexStraightPdfPolygonPointsAt00: withBorderWidth(),
  get5HexOutlineSvgPolygonPoints: withBorderWidth(),
  get4HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get4HexPdfPolygonPointsAt00: withBorderWidth(),
  get4HexOutlineSvgPolygonPoints: withBorderWidth(),
  get6HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get6HexPdfPolygonPointsAt00: withBorderWidth(),
  get6HexOutlineSvgPolygonPoints: withBorderWidth(),
  getMarvel6HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  getMarvel6HexPdfPolygonPointsAt00: withBorderWidth(),
  getMarvel6HexOutlineSvgPolygonPoints: withBorderWidth(),
  get7HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get7HexPdfPolygonPointsAt00: withBorderWidth(),
  get7HexOutlineSvgPolygonPoints: withBorderWidth(),
  get24HexSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get24HexPdfPolygonPointsAt00: withBorderWidth(),
  get24HexOutlineSvgPolygonPoints: withBorderWidth(),
  get7HexWallWalkSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get7HexWallWalkPdfPolygonPointsAt00: withBorderWidth(),
  get7HexWallWalkOutlineSvgPolygonPoints: withBorderWidth(),
  get9HexWallWalkSvgPolygonPointsAt00: { args: [100], scaleArgs: [0] },
  get9HexWallWalkPdfPolygonPointsAt00: withBorderWidth(),
  get9HexWallWalkOutlineSvgPolygonPoints: withBorderWidth(),
}

const pathCommands = new Set(['M', 'L', 'Z', 'h', 'v', 'l'])
const pathTokenPattern = /[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?|[a-z]/gi

const getPathTokens = (path: string) => {
  const tokens = Array.from(path.matchAll(pathTokenPattern), ([token]) => token)
  expect(path.replace(pathTokenPattern, '').replace(/[\s,]/g, '')).toBe('')
  return tokens
}

const shapeFunctionsByName = new Map(
  Object.entries(shapeFunctions) as [
    string,
    (...shapeArgs: number[]) => unknown,
  ][],
)

const expectScaledGeometry = (
  original: unknown,
  doubled: unknown,
  location = 'geometry',
) => {
  if (typeof original === 'number') {
    expect(typeof doubled, location).toBe('number')
    expect(doubled as number, location).toBeCloseTo(original * 2, 8)
    return
  }

  if (typeof original === 'string') {
    expect(typeof doubled, location).toBe('string')
    const originalTokens = getPathTokens(original)
    const doubledTokens = getPathTokens(doubled as string)
    expect(doubledTokens, `${location} token count`).toHaveLength(
      originalTokens.length,
    )

    originalTokens.forEach((token, index) => {
      const doubledToken = doubledTokens[index]
      if (/^[a-z]$/i.test(token)) {
        expect(
          pathCommands.has(token),
          `unsupported path command ${token}`,
        ).toBe(true)
        expect(doubledToken, `${location} command ${index}`).toBe(token)
      } else {
        expect(
          Number(doubledToken),
          `${location} coordinate ${index}`,
        ).toBeCloseTo(Number(token) * 2, 8)
      }
    })
    return
  }

  if (Array.isArray(original)) {
    expect(Array.isArray(doubled), location).toBe(true)
    expect(doubled as unknown[], `${location} length`).toHaveLength(
      original.length,
    )
    original.forEach((value, index) => {
      expectScaledGeometry(
        value,
        (doubled as unknown[])[index],
        `${location}[${index}]`,
      )
    })
    return
  }

  if (original !== null && typeof original === 'object') {
    expect(doubled !== null && typeof doubled === 'object', location).toBe(true)
    const originalRecord = original as Record<string, unknown>
    const doubledRecord = doubled as Record<string, unknown>
    expect(Object.keys(doubledRecord).sort(), `${location} fields`).toEqual(
      Object.keys(originalRecord).sort(),
    )
    Object.entries(originalRecord).forEach(([key, value]) => {
      expectScaledGeometry(value, doubledRecord[key], `${location}.${key}`)
    })
    return
  }

  expect(doubled, location).toEqual(original)
}

describe('shared SVG shape scaling', () => {
  it('has a fixture for every exported shape function', () => {
    expect(Object.keys(shapeFixtures).sort()).toEqual(
      Object.keys(shapeFunctions).sort(),
    )
  })

  it.each(Object.entries(shapeFixtures))(
    'scales %s geometry with its dimensions',
    (name, fixture) => {
      const borderWidths =
        fixture.borderWidthArg === undefined ? [undefined] : [0, 8]
      const offsets = fixture.offsetArg === undefined ? [undefined] : [0, 12]
      const shapeFunction = shapeFunctionsByName.get(name)
      if (!shapeFunction) throw new Error(`Missing shape function: ${name}`)

      for (const borderWidth of borderWidths) {
        for (const offset of offsets) {
          const args = [...fixture.args]
          if (
            fixture.borderWidthArg !== undefined &&
            borderWidth !== undefined
          ) {
            args[fixture.borderWidthArg] = borderWidth
          }
          if (fixture.offsetArg !== undefined && offset !== undefined) {
            args[fixture.offsetArg] = offset
          }
          const doubledArgs = args.map((value, index) =>
            fixture.scaleArgs.includes(index) ? value * 2 : value,
          )

          expectScaledGeometry(
            shapeFunction(...args),
            shapeFunction(...doubledArgs),
            name,
          )
        }
      }
    },
  )

  it('preserves the Ship Bow points at radius 100', () => {
    const { points } = shapeFunctions.getShipBowSvgPolygonPoints(100, 0)

    expect(points).toBe(
      [
        '-86.60254037844386,-25',
        '-30,-217.322',
        '0,-200',
        '0,-100',
        '86.60254037844386,-50',
        '86.60254037844386,-50',
        '173.20508075688772,-100',
        '259.8076211353316,-50',
        '259.8076211353316,-50',
        '346.41016151377545,-100',
        '433.0127018922193,-50',
        '433.0127018922193,-25',
      ].join(' '),
    )
  })
})

import {
  Children,
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  PdfGlyphPower,
  PdfHive6,
  PdfLadder,
  PdfMarvelRuin,
  PdfMultiHex1,
  PdfSvgRuins2,
} from '../pdf-map/PdfMapShapes'
import { blendColorWithWhite } from '../pdf-svg-shared/blendColorWithWhite'
import { OPACITY_SUBLEVEL } from '../utils/constants'
import { type BoardHex, HexTerrain, Pieces } from '../types'
import { svgColors, svgSubLevelColors } from '../world/maphex/hexColors'
import {
  SvgBattlement,
  SvgCastleArch,
  SvgHexDecor,
  SvgHive6,
  SvgLadder,
  SvgMultiHex1,
  SvgMultiHex2,
  SvgMarvelRuin,
  SvgRuins2,
  SvgRuins3,
} from '../svg-map/SvgMapShapes'

const makeHex = (
  inventoryID: string,
  terrain: string,
  q: number,
  altitude: number,
): BoardHex => ({
  id: `${altitude}~${q}~0`,
  q,
  r: 0,
  s: -q,
  altitude,
  pieceID: `${altitude}~${q}~0~0~${inventoryID}`,
  inventoryID,
  terrain,
  pieceRotation: 0,
  isObstacleOrigin: true,
})

type PdfChildProps = {
  children?: ReactNode
  fill?: string
  stroke?: string
}

const childrenOf = (element: ReactElement | null) => {
  if (!element) throw new Error('Expected PDF output')
  return Children.toArray(element.props.children).filter(
    (child): child is ReactElement<PdfChildProps> =>
      isValidElement<PdfChildProps>(child),
  )
}

const hexes = [
  makeHex(Pieces.grass1, HexTerrain.grass, 0, 0),
  makeHex(Pieces.rock1, HexTerrain.rock, 0, 1),
  makeHex(Pieces.sand1, HexTerrain.sand, 0, 2),
  makeHex(Pieces.water1, HexTerrain.water, 1, 0),
  makeHex(Pieces.ice1, HexTerrain.ice, 1, 1),
  makeHex(Pieces.snow1, HexTerrain.snow, 1, 2),
  makeHex(Pieces.road1, HexTerrain.road, 2, 0),
  makeHex(Pieces.toxic1, HexTerrain.toxic, 3, 0),
  makeHex(Pieces.wood2, HexTerrain.wood, 4, 0),
]

const renderHex = (hex: BoardHex) => {
  const isSubLevel = hex.altitude < 2
  const shape =
    hex.inventoryID === Pieces.wood2
      ? createElement(SvgMultiHex2, { hex, isSubLevel })
      : createElement(SvgMultiHex1, { hex, isSubLevel })

  return createElement(
    'g',
    { key: hex.id, transform: `translate(${hex.q * 150}, 0)` },
    shape,
    createElement(SvgHexDecor, { hex, isSubLevel }),
  )
}

describe('PDF sub-level colors', () => {
  it('blends supported hex and rgb colors with white as opaque hex', () => {
    expect(blendColorWithWhite('#123456', 0)).toBe('#FFFFFF')
    expect(blendColorWithWhite('#123456', 1)).toBe('#123456')
    expect(blendColorWithWhite('rgb(160, 0, 0)', 0.5)).toBe('#D08080')
    expect(blendColorWithWhite('#abc', 0.5)).toBe('#D5DDE6')
    expect(blendColorWithWhite('#C5BCBC', 0.6)).toBe('#DCD7D7')
    expect(() => blendColorWithWhite('#123456', -0.1)).toThrow(RangeError)
    expect(() => blendColorWithWhite('red', 0.5)).toThrow(TypeError)
  })

  it('uses the SVG composite for liquid and solid PDF sub-level fills', () => {
    const grass = makeHex(Pieces.grass1, HexTerrain.grass, 0, 0)
    const water = makeHex(Pieces.water1, HexTerrain.water, 1, 0)

    expect(PdfMultiHex1({ hex: grass, isSubLevel: true }).props.fill).toBe(
      svgSubLevelColors[HexTerrain.grass],
    )
    expect(PdfMultiHex1({ hex: water, isSubLevel: true }).props.fill).toBe(
      svgSubLevelColors[HexTerrain.water],
    )
  })

  it('flattens PDF obstacle fills and borders and matches glyph fills', () => {
    const hive = makeHex(Pieces.hive, HexTerrain.hive, 0, 0)
    const [hiveOutline, hiveBlob] = childrenOf(
      PdfHive6({ hex: hive, isSubLevel: true }),
    )
    expect(hiveOutline.props.fill).toBe(
      blendColorWithWhite(svgColors.hive, OPACITY_SUBLEVEL),
    )
    expect(hiveOutline.props.stroke).toBe(
      blendColorWithWhite(svgColors.outlineWater, OPACITY_SUBLEVEL),
    )
    expect(hiveBlob.props.stroke).toBe(
      blendColorWithWhite(svgColors.jungleText, OPACITY_SUBLEVEL),
    )

    const ladder = makeHex(Pieces.ladder, HexTerrain.ladder, 1, 0)
    const ladderShape = PdfLadder({ hex: ladder, isSubLevel: true })
    expect(ladderShape.props.fill).toBe(
      blendColorWithWhite(svgColors.ladder, OPACITY_SUBLEVEL),
    )
    expect(ladderShape.props.stroke).toBe('#808080')

    const ruins = makeHex(Pieces.ruins2, HexTerrain.ruin, 2, 0)
    expect(PdfSvgRuins2({ hex: ruins, isSubLevel: true }).props.stroke).toBe(
      blendColorWithWhite(svgColors.ruin, OPACITY_SUBLEVEL),
    )

    const marvel = makeHex(Pieces.marvel, HexTerrain.marvelRuin, 3, 0)
    expect(PdfMarvelRuin({ hex: marvel, isSubLevel: true }).props.stroke).toBe(
      blendColorWithWhite(svgSubLevelColors.castleWall, OPACITY_SUBLEVEL),
    )

    const glyph = PdfGlyphPower({ isSubLevel: true })
    expect(glyph.props.fill).toBe(svgSubLevelColors[HexTerrain.glyphPower])
    expect(glyph.props.stroke).toBe(svgSubLevelColors.glyphBorder)
  })

  it('keeps the stacked SVG map output unchanged', () => {
    const markup = renderToStaticMarkup(
      createElement(
        'svg',
        { xmlns: 'http://www.w3.org/2000/svg' },
        ...hexes.map(renderHex),
      ),
    )

    expect(JSON.stringify(markup)).toMatchInlineSnapshot(
      `""<svg xmlns=\\"http://www.w3.org/2000/svg\\"><g transform=\\"translate(0, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#C3E9CD\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#F4C5C5\\"></polygon></g><g transform=\\"translate(0, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#CDCDCD\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#F4C5C5\\"></polygon></g><g transform=\\"translate(0, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#D9E176\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#E50101\\"></polygon></g><g transform=\\"translate(150, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#A6D5D8\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#BBC3E1\\"></polygon></g><g transform=\\"translate(150, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#B4C2EF\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#BBC3E1\\"></polygon><g transform=\\"scale(10.5) translate(-28.7, -1074.2)\\"><path d=\\"M32.4588 1076.05L34.0088 1075.13L33.4088 1074.78L31.8588 1075.7L29.3338 1074.24L31.8588 1072.78L33.4088 1073.7L34.0088 1073.35L32.4588 1072.43L34.0755 1071.5L33.7755 1070.98L32.1588 1071.91L32.1421 1070.11L31.5421 1070.46L31.5588 1072.26L29.0338 1073.71V1070.8L30.6005 1069.91V1069.22L29.0338 1070.11V1068.24H28.4255V1070.11L26.8671 1069.22V1069.91L28.4255 1070.8V1073.71L25.9005 1072.26L25.9171 1070.46L25.3171 1070.11L25.3005 1071.91L23.6838 1070.98L23.3838 1071.5L25.0005 1072.43L23.4505 1073.35L24.0505 1073.7L25.6005 1072.78L28.1255 1074.24L25.6005 1075.7L24.0505 1074.78L23.4505 1075.13L25.0005 1076.05L23.3838 1076.98L23.6838 1077.5L25.3005 1076.56L25.3171 1078.36L25.9171 1078.01L25.9005 1076.22L28.4255 1074.76V1077.68L26.8671 1078.56V1079.26L28.4255 1078.37V1080.24H29.0338V1078.37L30.6005 1079.26V1078.56L29.0338 1077.68V1074.76L31.5588 1076.22L31.5421 1078.01L32.1421 1078.36L32.1588 1076.56L33.7755 1077.5L34.0755 1076.98L32.4588 1076.05Z\\" fill=\\"#FFFFFF\\"></path></g></g><g transform=\\"translate(150, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#FFFFFF\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#E50101\\"></polygon><g transform=\\"scale(10.5) translate(-28.7, -1074.2)\\"><path d=\\"M32.4588 1076.05L34.0088 1075.13L33.4088 1074.78L31.8588 1075.7L29.3338 1074.24L31.8588 1072.78L33.4088 1073.7L34.0088 1073.35L32.4588 1072.43L34.0755 1071.5L33.7755 1070.98L32.1588 1071.91L32.1421 1070.11L31.5421 1070.46L31.5588 1072.26L29.0338 1073.71V1070.8L30.6005 1069.91V1069.22L29.0338 1070.11V1068.24H28.4255V1070.11L26.8671 1069.22V1069.91L28.4255 1070.8V1073.71L25.9005 1072.26L25.9171 1070.46L25.3171 1070.11L25.3005 1071.91L23.6838 1070.98L23.3838 1071.5L25.0005 1072.43L23.4505 1073.35L24.0505 1073.7L25.6005 1072.78L28.1255 1074.24L25.6005 1075.7L24.0505 1074.78L23.4505 1075.13L25.0005 1076.05L23.3838 1076.98L23.6838 1077.5L25.3005 1076.56L25.3171 1078.36L25.9171 1078.01L25.9005 1076.22L28.4255 1074.76V1077.68L26.8671 1078.56V1079.26L28.4255 1078.37V1080.24H29.0338V1078.37L30.6005 1079.26V1078.56L29.0338 1077.68V1074.76L31.5588 1076.22L31.5421 1078.01L32.1421 1078.36L32.1588 1076.56L33.7755 1077.5L34.0755 1076.98L32.4588 1076.05Z\\" fill=\\"#506CC7\\"></path></g></g><g transform=\\"translate(300, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#EEEEEE\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#F4C5C5\\"></polygon><g transform=\\"translate(-316.932, -22419.21) scale(11)\\"><path d=\\"M26.9734 2037.14C27.6223 2037.12 28.5262 2037.8 28.7889 2038.44C29.0824 2039.18 28.6498 2040.4 28.1399 2040.95C28.0163 2041.07 26.8884 2042.03 26.8035 2042.06C26.6567 2042.1 26.5022 2042.09 26.3477 2042.06C26.0773 2042 25.0884 2041.69 24.8567 2041.56C24.6249 2041.44 24.5399 2041.25 24.4704 2041C24.37 2040.69 24.1614 2039.59 24.2695 2039.31C24.3777 2039.03 25.1502 2038.55 25.3974 2038.28C25.9459 2037.68 25.9923 2037.15 26.9811 2037.14H26.9734Z\\" fill=\\"#CDCDCD\\"></path><path d=\\"M29.4454 2038.67C29.2523 2038.42 28.9046 2037.32 28.9355 2037C28.951 2036.8 29.4995 2035.58 29.6385 2035.5C29.8162 2035.39 30.6737 2035.3 30.9209 2035.3C31.2145 2035.3 31.9948 2035.4 32.242 2035.53C32.5201 2035.66 33.254 2036.67 33.2308 2036.98C33.2231 2037.1 32.5741 2038.47 32.466 2038.64C31.9407 2039.48 31.5312 2039.1 30.7742 2038.99C30.3338 2038.93 29.7853 2039.1 29.4454 2038.67Z\\" fill=\\"#CDCDCD\\"></path><path d=\\"M26.7569 2034.12C27.0273 2034.07 28.1397 2034.06 28.3946 2034.12C28.6882 2034.19 29.0899 2034.79 29.0667 2035.11C29.0281 2035.63 28.4719 2036.8 27.9234 2036.81C27.6685 2036.81 26.9423 2036.76 26.6796 2036.72C25.9998 2036.62 26.2547 2036.23 26.2316 2035.79C26.1929 2035.18 25.9303 2034.27 26.7646 2034.12L26.7569 2034.12Z\\" fill=\\"#CDCDCD\\"></path><path d=\\"M30.6574 2039.38C30.9742 2039.34 32.0248 2039.71 32.2643 2039.94C32.8978 2040.57 32.3956 2041.79 31.6154 2041.86C31.1364 2041.9 30.0781 2041.46 29.6532 2041.19C29.2514 2040.94 29.2128 2040.39 29.4909 2040C29.6454 2039.79 30.418 2039.41 30.6574 2039.38V2039.38Z\\" fill=\\"#CDCDCD\\"></path></g></g><g transform=\\"translate(450, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#7A7A7A\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 60.22077543810859,34.76848091 60.22077543810859,-34.76848091 0,-69.53696182\\" fill=\\"#F4C5C5\\"></polygon><g transform=\\"translate(-316.03000000000003, -17117.704999999998) scale(11)\\"><path d=\\"M26.3712 1552.22C25.8891 1552.51 25.4843 1552.86 25.1434 1553.29C24.5812 1553.99 24.2677 1554.84 24.2354 1555.74L24.2305 1555.87H27.3811V1555.84C27.3811 1555.82 27.3846 1555.78 27.3888 1555.74C27.4331 1555.35 27.6517 1555.01 27.9897 1554.8L28.0558 1554.75L28.0354 1554.72C27.5259 1553.87 26.4864 1552.16 26.4801 1552.16C26.4752 1552.16 26.426 1552.19 26.3712 1552.22Z\\" fill=\\"#B2F2AF\\"></path><path d=\\"M30.7949 1552.46C30.5109 1552.93 29.4111 1554.75 29.4083 1554.75C29.4069 1554.75 29.4315 1554.77 29.4624 1554.79C29.7646 1554.98 29.9817 1555.28 30.0513 1555.61C30.0668 1555.69 30.0801 1555.79 30.0801 1555.84V1555.87H33.2308L33.2258 1555.74C33.2097 1555.3 33.1317 1554.89 32.989 1554.49C32.6713 1553.6 32.0592 1552.84 31.2362 1552.31C31.1161 1552.23 30.9924 1552.16 30.9818 1552.16C30.9776 1552.16 30.894 1552.29 30.7949 1552.46Z\\" fill=\\"#B2F2AF\\"></path><path d=\\"M28.6079 1555.02C28.1336 1555.08 27.7885 1555.5 27.8377 1555.95C27.8602 1556.16 27.9445 1556.33 28.0977 1556.47C28.2516 1556.62 28.4294 1556.7 28.648 1556.72C28.901 1556.75 29.1639 1556.66 29.3515 1556.49C29.6811 1556.18 29.7219 1555.7 29.4478 1555.35C29.2545 1555.11 28.9291 1554.98 28.6079 1555.02Z\\" fill=\\"#B2F2AF\\"></path><path d=\\"M27.6989 1557.58C26.4339 1559.67 26.4859 1559.58 26.4964 1559.59C26.5133 1559.6 26.7248 1559.71 26.8436 1559.76C27.3208 1559.97 27.798 1560.1 28.3448 1560.15C28.5198 1560.16 28.9379 1560.16 29.1164 1560.15C29.6534 1560.1 30.1348 1559.98 30.6071 1559.77C30.7083 1559.72 30.9332 1559.61 30.9592 1559.59L30.9746 1559.58L30.217 1558.33C29.8003 1557.64 29.4467 1557.05 29.432 1557.03L29.4053 1556.99L29.3223 1557.02C29.179 1557.09 29.0258 1557.13 28.8627 1557.15C28.6245 1557.18 28.3595 1557.13 28.1374 1557.02L28.0559 1556.99L27.6989 1557.58Z\\" fill=\\"#B2F2AF\\"></path></g></g><g transform=\\"translate(600, 0)\\"><polygon points=\\"0,-100 86.60254037844386,-50 173.20508075688772,-100 259.8076211353316,-50 259.8076211353316,50 173.20508075688772,100 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50\\" fill=\\"#BC9074\\"></polygon><polygon points=\\"0,-100 86.60254037844386,-50 173.20508075688772,-100 259.8076211353316,-50 259.8076211353316,50 173.20508075688772,100 86.60254037844386,50 0,100 -86.60254037844386,50 -86.60254037844386,-50 0,-100 0,-69.53696182 -60.22077543810859,-34.76848091 -60.22077543810859,34.76848091 0,69.53696182 86.60254037844386,19.53696182 173.20508075688772,69.53696182 233.4258561949963,34.76848091 233.4258561949963,-34.76848091 173.20508075688772,-69.53696182 86.60254037844386,-19.53696182 0,-69.53696182\\" fill=\\"#F3DCCB\\"></polygon><g transform=\\"rotate(0)\\"><path d=\\"M -25.292725684005596,-54.93419983780001 \\n    L 25.292725684005596,-54.93419983780001\\n    L 34.92804975410298,-49.3712428922\\n    L -0.6953696182,-49.3712428922\\n    L -0.6953696182,-20.1657189278\\n    L 86.60254037844386,-20.1657189278\\n    L 86.60254037844386,-14.6027619822\\n    L -60.22077543810859,-14.6027619822\\n    L -60.22077543810859,-20.1657189278\\n    L -6.2583265638,-20.1657189278\\n    L -6.2583265638,-49.3712428922\\n    L -34.92804975410298,-49.3712428922\\n  Z\\n  \\" fill=\\"#858585\\"></path><path d=\\"M -60.22077543810859,14.6027619822 \\n  L 86.60254037844386,14.6027619822\\n  L 86.60254037844386,20.1657189278\\n  L -60.22077543810859,20.1657189278\\n  Z\\n  \\" fill=\\"#858585\\"></path><path d=\\"M 34.92804975410298,49.3712428922 \\n  L -34.92804975410298,49.3712428922\\n  L -25.292725684005596,54.93419983780001\\n  L 25.292725684005596,54.93419983780001\\n  Z\\n  \\" fill=\\"#858585\\"></path></g></g></svg>""`,
    )
  })

  it('renders targeted SVG outlines as filled artwork, without SVG strokes', () => {
    const battlement = {
      boardPieceID: 'battlement',
      inventoryID: Pieces.battlement,
      altitude: 0,
      rotation: 0,
      boardHexID: '0~0~0',
      pieceCoords: { q: 0, r: 0, s: 0 },
      terrain: HexTerrain.battlement,
    }
    const artwork = renderToStaticMarkup(
      createElement(
        'g',
        null,
        createElement(SvgHive6, {
          hex: makeHex(Pieces.hive, HexTerrain.hive, 0, 0),
          isSubLevel: true,
        }),
        createElement(SvgRuins2, {
          hex: makeHex(Pieces.ruins2, HexTerrain.ruin, 1, 0),
        }),
        createElement(SvgRuins3, {
          hex: makeHex(Pieces.ruins3, HexTerrain.ruin, 2, 0),
        }),
        createElement(SvgMarvelRuin, {
          hex: makeHex(Pieces.marvel, HexTerrain.marvelRuin, 3, 0),
        }),
        createElement(SvgBattlement, { piece: battlement }),
        createElement(SvgLadder, {
          hex: makeHex(Pieces.ladder, HexTerrain.ladder, 4, 0),
          isSubLevel: true,
        }),
        createElement(SvgCastleArch, {
          hex: makeHex(Pieces.castleArch, HexTerrain.castleWall, 5, 0),
        }),
      ),
    )

    expect(artwork).not.toContain('stroke=')
    expect(artwork).toContain('fill-rule="evenodd"')
    expect(artwork).toContain('fill="white"')
    expect(artwork).toContain('D O O R')
  })
})

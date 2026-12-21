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
  SvgHive6,
  SvgLadder,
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

  it('flattens PDF obstacle fills and borders and matches glyph fills', () => {
    const grass = makeHex(Pieces.grass1, HexTerrain.grass, 0, 0)
    const water = makeHex(Pieces.water1, HexTerrain.water, 1, 0)

    expect(PdfMultiHex1({ hex: grass, isSubLevel: true }).props.fill).toBe(
      svgSubLevelColors[HexTerrain.grass],
    )
    expect(PdfMultiHex1({ hex: water, isSubLevel: true }).props.fill).toBe(
      svgSubLevelColors[HexTerrain.water],
    )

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

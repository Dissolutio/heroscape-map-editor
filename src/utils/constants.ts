export const HEXGRID_SPACING = 1 // removed for the sake of blender/grid niceness
export const HEX_FLAT_TO_FLAT_INCHES = 1.75
export const HEXGRID_HEX_RADIUS = 1
export const HEXGRID_HEX_APOTHEM = (Math.sqrt(3) / 2) * HEXGRID_HEX_RADIUS
export const SVG_HEX_RADIUS = 100 // PDF HEX RADIUS ALSO
export const SVG_HEX_APOTHEM = (Math.sqrt(3) / 2) * SVG_HEX_RADIUS
export const PDF_BORDER_WIDTH = SVG_HEX_RADIUS * 0.2 // until we catch pdfs up with svg from renegade work
export const SVG_BORDER_WIDTH = SVG_HEX_RADIUS * 0.3046303818
export const PDF_EMPTYHEX_BORDER_WIDTH = SVG_HEX_RADIUS * 0.02
export const SVG_EMPTYHEX_BORDER_WIDTH = SVG_HEX_RADIUS * 0.18181818181 // per AllMapTiles/GridBG.svg hex radius is 10, stroke width is 2, so half stroke is 1, stroke is half-in half-out, 10 + 1 = 11,  2 / 11 = 0.18181818181
export const SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH = SVG_HEX_RADIUS * 0.201612903 // per AllMapTiles/1hex-new.svg hex radius is 8.92, stroke width is 2, so half stroke is 1, stroke is half-in half-out, 8.92 + 1 = 9.92,  2 / 9.92 = 0.2016129030
export const OPACITY_EMPTY = 0.1
export const OPACITY_SUBLEVEL = 0.5
export const OPACITY_STACKED_OVERLAY = 0.8
export const ORIGIN_000 = { q: 0, r: 0, s: 0 }
export const CUBE_EAST = { q: 1, r: 0, s: -1 }
export const CUBE_SE = { q: 0, r: 1, s: -1 }
export const CUBE_SW = { q: -1, r: 1, s: 0 }
export const CUBE_WEST = { q: -1, r: 0, s: 1 }
export const CUBE_NW = { q: 0, r: -1, s: 1 }
export const CUBE_NE = { q: 1, r: -1, s: 0 }
// HEX DIMENSIONS: according to HS hex image
// solid hex height: 7/16" (1.11125 cm)
// fluid hex height: 3/16" (0.47625 cm)
// solid height to fluid height 7:3, 2.3333
// hex height to solid cap height: 7:1
// -------------------------------------
// CAP DIMENSIONS
// solid hex subterrain height: 3/8" (0.9525cm)
// solid hex cap height: 1/16" (0.15875cm)
// solid hex flat-to-flat: 1 3/4" (4.445cm)
// solid hex flat-to-flat wall thickness: 1/32" (0.079375cm)
// solid hex side: 1 1/128" (2.55984375cm)
// hex side male plug width: 7/32" (0.555625cm)
// hex side female plug width: 6/32" (0.47625cm)
export const HEXGRID_HEX_HEIGHT = 0.35 // 0.375 was BEST fit to the 24-hex tile scan, but castle-walls and ladders have already been tailored to 0.35!
// Altitude (game-logic level number) increments. Solid land, obstacles, etc. always
// rise a whole level. A fluid tile stacked directly on another fluid tile only rises
// a half level (two stacked fluids reach the same height as one solid level).
export const HEXGRID_LEVEL_INCREMENT = 1
export const HEXGRID_FLUID_LEVEL_INCREMENT = 0.5
export const HEXGRID_HEXCAP_HEIGHT = HEXGRID_HEX_HEIGHT / 7 // for solid tiles the cap is a seventh of the height
export const HEXGRID_HEXCAP_FLUID_SCALE = 1 / 2 // fluid tiles are 3/7 the height of solid tiles in real life
export const HEXGRID_HEXCAP_FLUID_HEIGHT =
  HEXGRID_HEX_HEIGHT * HEXGRID_HEXCAP_FLUID_SCALE // 0.35 / 2 === 0.175
export const HEXGRID_OBSTACLE_BASE_HEIGHT = HEXGRID_HEXCAP_FLUID_HEIGHT
export const HEXGRID_EMPTYHEX_HEIGHT = HEXGRID_HEX_HEIGHT / 20
export const HEXGRID_GLYPH_HEIGHT = 0.05
export const HEXGRID_MAX_ALTITUDE = 100 // Arbitrary
// A press that moves less than this is a click, not a drag (pick pen, drag-to-move)
export const CLICK_DRAG_TOLERANCE_PX = 5
export const MAX_RECTANGLE_MAP_DIMENSION = 40 // Arbitrary : BUT a 3ft/6ft table with 27mm based minis would be 34x68 hex rectangle
// 32 fits a fully covered 40x40 rectangle plus one empty hex ring.
export const MAX_HEXAGON_MAP_DIMENSION = 32
export const DEFAULT_NEW_RECTANGLE_MAP_LENGTH = 20
export const DEFAULT_NEW_RECTANGLE_MAP_WIDTH = 20
export const DEFAULT_NEW_HEXAGON_MAP_SIZE = 10
export const INSTANCE_LIMIT =
  MAX_RECTANGLE_MAP_DIMENSION *
  MAX_RECTANGLE_MAP_DIMENSION *
  HEXGRID_MAX_ALTITUDE
export const PIECE_PREVIEW_OPACITY = 0.8
export const CAMERA_FOV = 65
export const EVENTS = {
  savePng: 'savePng',
  mapPortrait: 'mapPortrait',
}

export const PDF_RENDER_FORMATS = {
  COVERSHEET: 'coversheet',
  SHORT_HEADER: 'shortHeader',
  CONDENSED_COVERSHEET: 'condensedCoversheet',
} as const

export const PDF_FORMAT_LABELS = {
  [PDF_RENDER_FORMATS.COVERSHEET]: 'Coversheet Format',
  [PDF_RENDER_FORMATS.SHORT_HEADER]: 'Short Header Format',
  [PDF_RENDER_FORMATS.CONDENSED_COVERSHEET]: 'Condensed Coversheet Format',
} as const

export const PDF_FORMAT_DESCRIPTIONS = {
  [PDF_RENDER_FORMATS.COVERSHEET]:
    'Centered layout with title, map image, and sets used on first page',
  [PDF_RENDER_FORMATS.SHORT_HEADER]:
    'Legacy format with instructions and inventory',
  [PDF_RENDER_FORMATS.CONDENSED_COVERSHEET]:
    'Coversheet format with inventory section on first page below sets used',
} as const

export const LAYOUT_POINTY = {
  f0: Math.sqrt(3.0),
  f1: Math.sqrt(3.0) / 2.0,
  f2: 0.0,
  f3: 3.0 / 2.0,
  b0: Math.sqrt(3.0) / 3.0,
  b1: -1.0 / 3.0,
  b2: 0.0,
  b3: 2.0 / 3.0,
  startAngle: 0.5,
}
// const LAYOUT_FLAT = {
//   f0: 3.0 / 2.0,
//   f1: 0.0,
//   f2: Math.sqrt(3.0) / 2.0,
//   f3: Math.sqrt(3.0),
//   b0: 2.0 / 3.0,
//   b1: 0.0,
//   b2: -1.0 / 3.0,
//   b3: Math.sqrt(3.0) / 3.0,
//   startAngle: 0.0,
// }

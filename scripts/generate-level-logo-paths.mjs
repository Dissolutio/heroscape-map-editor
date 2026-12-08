import { readFile, writeFile } from 'node:fs/promises'
import opentype from 'opentype.js'

const root = new URL('../', import.meta.url)
const fontPath = new URL(
  'public/fonts/SofiaSansCondensed-Black.ttf',
  root,
)
const outputPath = new URL(
  'src/pdf-svg-shared/levelLogoTextPaths.ts',
  root,
)
const LOGO_UNITS_PER_FONT_UNIT = 0.012
const LABEL_FONT_SIZE = 10
const GLYPH_FONT_SIZE = 12

const fontBytes = await readFile(fontPath)
const fontBuffer = fontBytes.buffer.slice(
  fontBytes.byteOffset,
  fontBytes.byteOffset + fontBytes.byteLength,
)
const font = opentype.parse(fontBuffer)
const getLogoFontSize = (fontSize) =>
  font.unitsPerEm * LOGO_UNITS_PER_FONT_UNIT * (fontSize / GLYPH_FONT_SIZE)
const getPath = (text, fontSize) =>
  font
    .getPath(text, 0, 0, getLogoFontSize(fontSize), { kerning: true })
    .toPathData(3)
const getAdvance = (text, fontSize) =>
  Number(
    font.getAdvanceWidth(text, getLogoFontSize(fontSize), { kerning: true })
      .toFixed(4),
  )

const digits = Array.from({ length: 10 }, (_, digit) => String(digit))
const digitPaths = digits.map((digit) => getPath(digit, GLYPH_FONT_SIZE))
const digitAdvances = digits.map((digit) =>
  getAdvance(digit, GLYPH_FONT_SIZE),
)

const generated = `// Generated from public/fonts/SofiaSansCondensed-Black.ttf via
// scripts/generate-level-logo-paths.mjs. Coordinates use 0.012 logo units
// per font unit, preserving the existing 10-unit label and 12-unit glyph sizes.
// The PDF and default SVG use these paths; optional designer SVG text does not
// load or ship Proxima Nova.

export const LEVEL_LOGO_LABEL_PATH =
  '${getPath('LEVEL', LABEL_FONT_SIZE)}'

export const LEVEL_LOGO_LABEL_ADVANCE_WIDTH = ${getAdvance('LEVEL', LABEL_FONT_SIZE)}

export const LEVEL_LOGO_DIGIT_PATHS: string[] = [
${digitPaths.map((path) => `  '${path}',`).join('\n')}
]

export const LEVEL_LOGO_DIGIT_ADVANCE_WIDTHS: number[] = [
  ${digitAdvances.join(', ')},
]

// "." for half levels (fluid stacked on fluid), traced at the same size as digits.
export const LEVEL_LOGO_DECIMAL_POINT_PATH =
  '${getPath('.', GLYPH_FONT_SIZE)}'

export const LEVEL_LOGO_DECIMAL_POINT_ADVANCE_WIDTH = ${getAdvance('.', GLYPH_FONT_SIZE)}
`

await writeFile(outputPath, generated)

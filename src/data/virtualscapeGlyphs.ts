export const virtualscapeGlyphs = [
  { inventoryID: 'y5', type: 14066, glyphLetter: 'B' },
  { inventoryID: 'y6', type: 14069, glyphLetter: 'E' },
  { inventoryID: 'y7', type: 14075, glyphLetter: 'K' },
  { inventoryID: 'y8', type: 14077, glyphLetter: 'M' },
  { inventoryID: 'y9', type: 14083, glyphLetter: 'S' },
  { inventoryID: 'y10', type: 14078, glyphLetter: 'N' },
  { inventoryID: 'y12', type: 14079, glyphLetter: 'O' },
  { inventoryID: 'y13', type: 14065, glyphLetter: 'A' },
  { inventoryID: 'y14', type: 14071, glyphLetter: 'G' },
  { inventoryID: 'y15', type: 14086, glyphLetter: 'V' },
  { inventoryID: 'y16', type: 14073, glyphLetter: 'I' },
  { inventoryID: 'y17', type: 14068, glyphLetter: 'D' },
  { inventoryID: 'y18', type: 14074, glyphLetter: 'J' },
  { inventoryID: 'y19', type: 14076, glyphLetter: 'L' },
  { inventoryID: 'y20', type: 14082, glyphLetter: 'R' },
  { inventoryID: 'y21', type: 14067, glyphLetter: 'C' },
  { inventoryID: 'y22', type: 14084, glyphLetter: 'T' },
  { inventoryID: 'y23', type: 14080, glyphLetter: 'P' },
  { inventoryID: 'y24', type: 14085, glyphLetter: 'U' },
  { inventoryID: 'y25', type: 14087, glyphLetter: 'W' },
] as const

type VirtualscapeGlyph = (typeof virtualscapeGlyphs)[number]

export const virtualscapeGlyphsByID = new Map<string, VirtualscapeGlyph>(
  virtualscapeGlyphs.map((glyph) => [glyph.inventoryID, glyph] as const),
)

export const virtualscapeGlyphsByType = new Map<number, VirtualscapeGlyph>(
  virtualscapeGlyphs.map((glyph) => [glyph.type, glyph] as const),
)

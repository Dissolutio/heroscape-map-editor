import type { Piece } from '../types'

export function getPieceSizeLabel(size: number, variant?: Piece) {
  const description = variant
    ? `${variant.size} hex, ${variant.variantLabel ?? variant.title}`
    : `${size}-hex sized piece`
  return { description, accessibleName: `${size}, ${description}` }
}

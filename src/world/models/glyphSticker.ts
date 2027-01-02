import * as THREE from 'three'

// The glyph body in glyph-with-logo.glb is a pointy-top hex (corners on ±z)
// with circumradius 0.85 and its top face at y = 0.025.
export const GLYPH_TOP_RADIUS = 0.85
export const GLYPH_TOP_Y = 0.025
// Sticker art is a flat-top hex. It fits the pointy-top body turned 30°;
// image "up" then leans 30° off the camera's birds-eye up (world -z).
const STICKER_TURN = Math.PI / 6
// Sample just inside the art's own hex edge so no transparent pixels show.
export const STICKER_UV_INSET = 0.97
export const STICKER_HIGHLIGHT_TINT = '#ffee77'

/**
 * A hex the size of the glyph's top face, lying in the XZ plane, with UVs
 * that place a flat-top hex image (width : height = 2 : √3) on it.
 */
export function makeGlyphStickerGeometry(): THREE.BufferGeometry {
  // Corners at 90° + k·60° in the circle's plane: after the -90° turn about x
  // they sit on ±z, matching the glyph body.
  const geometry = new THREE.CircleGeometry(GLYPH_TOP_RADIUS, 6, Math.PI / 2)
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  const cos = Math.cos(-STICKER_TURN)
  const sin = Math.sin(-STICKER_TURN)
  const r = GLYPH_TOP_RADIUS / STICKER_UV_INSET
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    // Into the image's frame, where the hex corners lie on its X axis.
    const ix = x * cos - y * sin
    const iy = x * sin + y * cos
    uv.setXY(i, 0.5 + ix / (2 * r), 0.5 + iy / (Math.sqrt(3) * r))
  }
  uv.needsUpdate = true
  geometry.rotateX(-Math.PI / 2)
  return geometry
}

/** Font size so the glyph's letters fit across its top face. */
export function glyphLetterFontSize(letter: string): number {
  return Math.min(0.8, 1.2 / Math.max(1, letter.length))
}

/** Font size of the name under the letters; long names are set smaller. */
export function glyphNameFontSize(name: string): number {
  return name.length > 16 ? 0.13 : 0.16
}

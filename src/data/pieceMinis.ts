/**
 * The built mini files (`npm run minis:build`): which pieces have one, and
 * loading it when its piece becomes active.
 */
import { landPictures, pictureFamilies } from './pieceIcons'
import { decodeMini, type Mini } from './pieceMini'
import type { GraphicsTier } from '../local-storage/settings'

/** How many minis stay in memory. */
export const KEPT_MINIS = 6

const pieces = new Set(pictureFamilies.flatMap(({ ids }) => ids))
const textured = new Set([...pieces, ...landPictures])
const kept = new Map<string, Mini>()

/** Where a piece's mini is, for the pieces that have a picture. */
export function pieceMiniUrl(id: string) {
  return pieces.has(id) ? `/piece-minis/${id}.bin` : undefined
}

export function shouldUseTexturedPieceModel(
  id: string,
  effectiveGraphicsTier: GraphicsTier,
) {
  return effectiveGraphicsTier !== 'low' && textured.has(id)
}

export function keptPieceMini(id: string) {
  return kept.get(id)
}

/** Rejects when the piece has none or the file can't be had. */
export async function loadPieceMini(id: string): Promise<Mini> {
  let mini = kept.get(id)
  if (!mini) {
    const url = pieceMiniUrl(id)
    if (!url) throw new Error(`No mini for ${id}`)
    const response = await fetch(url)
    if (!response.ok) throw new Error(`No mini for ${id}`)
    mini = decodeMini(await response.arrayBuffer())
  }
  // Newest last; the oldest goes first.
  kept.delete(id)
  kept.set(id, mini)
  if (kept.size > KEPT_MINIS) kept.delete(kept.keys().next().value as string)
  return mini
}

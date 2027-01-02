import { getVoidMatHexes, isVoidMatPieceID } from '../../data/voidMat'
import { type BoardPiece, Pieces } from '../../types'

const NEIGHBORS = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
]

/** The hexes a mat may touch: its edges also cover halves of their neighbors. */
function getTouchedHexes(mat: BoardPiece) {
  const touched = new Set<string>()
  for (const { q, r } of getVoidMatHexes(mat)) {
    touched.add(`${q},${r}`)
    if (mat.inventoryID === Pieces.voidMarker) continue
    for (const [dq, dr] of NEIGHBORS) touched.add(`${q + dq},${r + dr}`)
  }
  return touched
}

/**
 * Mats and markers all lie flat on the table, at the same height. Each goes one
 * layer over the earlier ones it may overlap, so a later one is on top. One that
 * overlaps no other needs no layer, and isn't in the result.
 */
export function getVoidMatLayers(boardPieces: readonly BoardPiece[]) {
  const mats = boardPieces
    .filter((piece) => isVoidMatPieceID(piece.inventoryID))
    .map((mat) => ({ uid: mat.uid, touched: getTouchedHexes(mat) }))
  const matsAtHex = new Map<string, number>()
  for (const { touched } of mats)
    for (const hex of touched) matsAtHex.set(hex, (matsAtHex.get(hex) ?? 0) + 1)
  const layers = new Map<string, number>()
  const topByHex = new Map<string, number>()
  for (const { uid, touched } of mats) {
    if (![...touched].some((hex) => (matsAtHex.get(hex) ?? 0) > 1)) continue
    let layer = 0
    for (const hex of touched)
      layer = Math.max(layer, (topByHex.get(hex) ?? -1) + 1)
    for (const hex of touched) topByHex.set(hex, layer)
    layers.set(uid, layer)
  }
  return layers
}

let cache: { pieces?: readonly BoardPiece[]; layers: Map<string, number> } = {
  layers: new Map(),
}

/** For rendering: every mat asks for its own layer of the same board. */
export function getVoidMatLayer(
  boardPieces: readonly BoardPiece[],
  uid: string,
) {
  if (cache.pieces !== boardPieces)
    cache = { pieces: boardPieces, layers: getVoidMatLayers(boardPieces) }
  return cache.layers.get(uid)
}

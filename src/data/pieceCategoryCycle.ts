import { piecesSoFar } from './pieces'

export type PieceCategoryOption = {
  id: string
  enabled: boolean
}

export type PieceCategoryCycleOptions = {
  pieces: PieceCategoryOption[]
  mapMarks: boolean
}

let categoryOptions: PieceCategoryCycleOptions = {
  pieces: [],
  mapMarks: false,
}
let rememberedPieceSize = 0

export function setPieceCategoryCycleOptions(
  pieces: PieceCategoryOption[],
  mapMarks: boolean,
) {
  categoryOptions = { pieces, mapMarks }
}

export function getPieceCategoryCycleOptions() {
  return categoryOptions
}

export function rememberPieceCategorySize(size: number) {
  if (size > 0) rememberedPieceSize = size
}

export function getRememberedPieceCategorySize(fallback: number) {
  return rememberedPieceSize || fallback
}

const kindFor = (id: string, mapMarks: boolean) => {
  if (mapMarks) return id
  const piece = piecesSoFar[id]
  return piece?.landPrefix ?? piece?.pieceSizeFamily ?? id
}

const sizeFor = (id: string) => {
  const piece = piecesSoFar[id]
  return piece?.landPrefix ? piece.size : (piece?.variantOrder ?? piece?.size)
}

export function getNextPieceInCategory(
  options: readonly PieceCategoryOption[],
  activeID: string,
  activeSize: number,
  mapMarks: boolean,
  direction: 1 | -1 = 1,
): string | null {
  const kinds = new Map<string, string[]>()
  for (const { id, enabled } of options) {
    if (!enabled) continue
    const kind = kindFor(id, mapMarks)
    const ids = kinds.get(kind) ?? []
    ids.push(id)
    kinds.set(kind, ids)
  }
  if (kinds.size <= 1) return null

  const kindNames = [...kinds.keys()]
  let index = kindNames.indexOf(kindFor(activeID, mapMarks))
  if (index === -1) index = direction === 1 ? -1 : 0
  const next =
    kindNames[(index + direction + kindNames.length) % kindNames.length]
  const ids = kinds.get(next) ?? []
  return ids.find((id) => sizeFor(id) === activeSize) ?? ids[0] ?? null
}

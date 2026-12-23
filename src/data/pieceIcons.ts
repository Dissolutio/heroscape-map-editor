import { Pieces } from '../types'
import { buildPickerGroups } from './buildPickerFamilies'
import manifest from './pieceIconManifest.json'

/** Each family that has pictures, and the piece shown on its button. */
export const pictureFamilyPiece: Record<string, string> = {
  'Trees and plants': Pieces.tree11,
  Rocks: Pieces.outcrop3,
  'Laur Wall': Pieces.laurWallLong,
  Ruins: Pieces.ruins3,
  Fortress: Pieces.castleArch,
  'Ship and gear': Pieces.shipBow,
}

/** Every piece that should have a picture, by family, in picker order. */
export const pictureFamilies = Object.keys(pictureFamilyPiece).map(
  (family) => ({
    family,
    ids: buildPickerGroups
      .filter((group) => group.family === family)
      .flatMap((group) => group.ids),
  }),
)

const files: Record<string, string | undefined> = manifest

/**
 * The picture for a piece, or for a family's button when there is no piece.
 * Undefined where the built set (`npm run icons:build`) has none.
 */
export function pieceIconUrl(id: string, family?: string) {
  const file = files[id || pictureFamilyPiece[family ?? '']]
  return file && `/piece-icons/${file}`
}

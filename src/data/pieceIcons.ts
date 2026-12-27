import type { GraphicsTier } from '../local-storage/settings'
import { HexTerrain, Pieces } from '../types'
import { buildPickerGroups } from './buildPickerFamilies'
import manifest from './pieceIconManifest.json'
import { piecesSoFar } from './pieces'

/** Each family that has pictures, and the piece shown on its button. */
export const pictureFamilyPiece: Record<string, string> = {
  'Trees & plants': Pieces.tree11,
  Rocks: Pieces.outcrop3,
  'Laur Wall': Pieces.laurWallLong,
  Structures: Pieces.ruins3,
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

/**
 * Land tiles with a top-down picture of their textured model, for Medium and
 * High graphics. Low draws its own (LandTileIcon). Generic terrain has no
 * texture, as there is no real piece to show.
 */
export const landPictures = buildPickerGroups
  .flatMap(({ ids }) => ids)
  .filter((id) => {
    const piece = piecesSoFar[id]
    return (
      !!piece?.landPrefix &&
      piece.terrain !== HexTerrain.generic &&
      piece.terrain !== HexTerrain.genericFluid
    )
  })

const files: Record<string, string | undefined> = manifest

/**
 * The picture for a piece, or for a family's button when there is no piece.
 * Undefined where the built set (`npm run icons:build`) has none.
 */
export function pieceIconUrl(id: string, family?: string) {
  const file = files[id || pictureFamilyPiece[family ?? '']]
  return file && `/piece-icons/${file}`
}

/** A land tile's picture. Undefined on Low and for generic terrain. */
export function landIconUrl(id: string, tier: GraphicsTier) {
  return tier === 'low' ? undefined : pieceIconUrl(id)
}

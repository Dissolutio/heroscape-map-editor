import { categoryIconIDs } from './categoryIcons'
import type { GraphicsTier } from '../local-storage/settings'
import { HexTerrain, Pieces } from '../types'
import { buildPickerGroups } from './buildPickerFamilies'
import manifest from './pieceIconManifest.json'
import { piecesSoFar } from './pieces'

/** Each family that has pictures, and the piece shown on its button. */
export const pictureFamilyPiece: Record<string, string> = {
  'Trees & plants': Pieces.tree11,
  Outcrops: Pieces.outcrop3,
  'Laur Wall': Pieces.laurWallLong,
  Structures: Pieces.ruins3,
  Fortress: Pieces.castleArch,
  'Ship & Void': Pieces.shipBow,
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
export function pieceIconUrl(id: string, family?: string, includeVC = true) {
  const category =
    family === 'Ship & Void' && !includeVC ? 'Ship' : (family ?? '')
  const file = id
    ? files[id]
    : (files[categoryIconIDs[category]] ??
      files[pictureFamilyPiece[family ?? '']])
  return file && `/piece-icons/${file}`
}

/** A land tile's picture. Undefined on Low and for generic terrain. */
export function landIconUrl(id: string, tier: GraphicsTier) {
  return tier === 'low' ? undefined : pieceIconUrl(id)
}

/** Studio entries for the supplied multi-piece category scenes. */
export const categoryScenes = [
  {
    family: 'Trees & plants',
    id: categoryIconIDs['Trees & plants'],
    title: 'Trees & plants category',
  },
  {
    family: 'Outcrops',
    id: categoryIconIDs.Outcrops,
    title: 'Outcrops category',
  },
  {
    family: 'Laur Wall',
    id: categoryIconIDs['Laur Wall'],
    title: 'Laur Wall category',
  },
  {
    family: 'Structures',
    id: categoryIconIDs.Structures,
    title: 'Structures category',
  },
  {
    family: 'Fortress',
    id: categoryIconIDs.Fortress,
    title: 'Fortress category',
  },
  { family: 'Ship & Void', id: categoryIconIDs.Ship, title: 'Ship category' },
  {
    family: 'Ship & Void',
    id: categoryIconIDs['Ship & Void'],
    title: 'Ship & Void category',
  },
]

export const studioPictureFamilies = pictureFamilies.map(({ family, ids }) => ({
  family,
  ids: [
    ...categoryScenes
      .filter((scene) => scene.family === family)
      .map((scene) => scene.id),
    ...ids,
  ],
}))

/** Medium and High show the textured model for pictured pieces and land. */
const texturedPieces = new Set([
  ...pictureFamilies.flatMap(({ ids }) => ids),
  ...landPictures,
])

export function shouldUseTexturedPieceModel(id: string, tier: GraphicsTier) {
  return tier !== 'low' && texturedPieces.has(id)
}

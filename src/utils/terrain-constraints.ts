import { piecesSoFar } from '../data/pieces'
import { terrainSetsByShortID } from '../data/terrainSets'
import { PiecePrefixes, Pieces } from '../types'
import type { PieceInventory, TerrainConstraintSource } from '../types'
import { normalizePieceInventory } from './piece-inventory'

export function getSetConstrainedInventory(setsUsed?: string[]) {
  return (setsUsed ?? []).reduce<Record<string, number>>((acc, setID) => {
    const set = terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
    if (!set?.inventory) {
      return acc
    }

    for (const [pieceID, count] of Object.entries(set.inventory)) {
      acc[pieceID] = (acc[pieceID] ?? 0) + Number(count)
    }

    return acc
  }, {})
}

export function getEffectiveTerrainConstraintInventory({
  setsUsed,
  terrainConstraintSource,
  customConstraintInventory,
  userPieceInventory,
}: {
  setsUsed?: string[]
  terrainConstraintSource?: TerrainConstraintSource
  customConstraintInventory?: PieceInventory | null
  userPieceInventory?: PieceInventory
}) {
  switch (terrainConstraintSource) {
    case 'setsUsed':
      return getSetConstrainedInventory(setsUsed)
    case 'personalInventory':
      return normalizePieceInventory(userPieceInventory)
    case 'inventoryFile':
      return normalizePieceInventory(customConstraintInventory)
    default:
      return {}
  }
}

export function hasActiveTerrainConstraints({
  setsUsed,
  terrainConstraintSource,
  customConstraintInventoryFileName,
}: {
  setsUsed?: string[]
  terrainConstraintSource?: TerrainConstraintSource
  customConstraintInventoryFileName?: string
}) {
  switch (terrainConstraintSource) {
    case 'setsUsed':
      return (setsUsed ?? []).length > 0
    case 'personalInventory':
      return true
    case 'inventoryFile':
      return Boolean(customConstraintInventoryFileName)
    default:
      return false
  }
}

export function isInventoryPieceAvailable(
  pieceID: string,
  constrainedInventory: PieceInventory,
  hasConstraints: boolean,
  aliases: string[] = [],
) {
  if (!hasConstraints || (constrainedInventory[pieceID] ?? 0) > 0) {
    return true
  }
  return aliases.some((alias) => (constrainedInventory[alias] ?? 0) > 0)
}

const penModeInventoryAliases: Record<string, string[]> = {
  [Pieces.castleArchNoDoor]: [Pieces.castleArch],
  [Pieces.marvelBroken]: [Pieces.marvel],
  [Pieces.marvelNoUpper]: [Pieces.marvel],
  [Pieces.marvelNoUpperBroken]: [Pieces.marvel],
  // No set counts Void Markers. They come with the Void Mats.
  [Pieces.voidMarker]: [Pieces.voidMat],
  [Pieces.laurWallRuin1]: [Pieces.laurWallRuin2, Pieces.laurWallRuin3],
}

export function isPenModePieceAvailable(
  pieceID: string,
  constrainedInventory: PieceInventory,
  hasConstraints: boolean,
) {
  return isInventoryPieceAvailable(
    pieceID,
    constrainedInventory,
    hasConstraints,
    penModeInventoryAliases[pieceID] ?? [],
  )
}

export function getAvailableLandPrefixesForInventory(
  constrainedInventory?: PieceInventory,
) {
  const prefixes = new Set<string>()
  prefixes.add(PiecePrefixes.generic)
  prefixes.add(PiecePrefixes.genericFluid)

  for (const [pieceID, count] of Object.entries(constrainedInventory ?? {})) {
    if (count <= 0) {
      continue
    }

    const landPrefix = piecesSoFar[pieceID]?.landPrefix
    if (landPrefix) {
      prefixes.add(landPrefix)
    }
  }

  return prefixes
}

export function getAvailableLandPrefixesForSets(setsUsed?: string[]) {
  return getAvailableLandPrefixesForInventory(
    getSetConstrainedInventory(setsUsed),
  )
}

export function getConstrainedLandInventoryByTerrainAndSizeFromInventory(
  constrainedInventory?: PieceInventory,
) {
  const lookup = new Map<string, Map<number, string>>()

  for (const [pieceID, count] of Object.entries(constrainedInventory ?? {})) {
    if ((count ?? 0) <= 0) {
      continue
    }

    const piece = piecesSoFar[pieceID]
    if (!piece?.isHexTerrainPiece || !piece.terrain) {
      continue
    }

    if (!lookup.has(piece.terrain)) {
      lookup.set(piece.terrain, new Map<number, string>())
    }

    lookup.get(piece.terrain)?.set(piece.size, piece.id)
  }

  return lookup
}

export function getConstrainedLandInventoryByTerrainAndSize(
  setsUsed?: string[],
) {
  return getConstrainedLandInventoryByTerrainAndSizeFromInventory(
    getSetConstrainedInventory(setsUsed),
  )
}

/**
 * Whether any piece may be used. The constrained inventory is empty then, which
 * must not be read as owning nothing.
 */
export function isTerrainUnlimited(
  terrainConstraintSource: TerrainConstraintSource,
  setsUsed?: string[],
) {
  return (
    terrainConstraintSource === 'none' ||
    (terrainConstraintSource === 'setsUsed' && !setsUsed?.length)
  )
}

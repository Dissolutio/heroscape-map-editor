import { type BoardHex, type BoardHexes, HexTerrain, Pieces } from '../types'
import {
  HEXGRID_FLUID_LEVEL_INCREMENT,
  HEXGRID_LEVEL_INCREMENT,
} from './constants'

export function isFluidTerrainHex(terrain: string) {
  return (
    terrain === HexTerrain.wellspringWater ||
    terrain === HexTerrain.water ||
    terrain === HexTerrain.lava ||
    terrain === HexTerrain.swampWater ||
    terrain === HexTerrain.ice ||
    terrain === HexTerrain.toxicWater ||
    terrain === HexTerrain.shadow ||
    terrain === HexTerrain.genericFluid
  )
}

/**
 * Whether a land footprint can settle half a level onto fluid: it must cover
 * at least one fluid hex, and every other footprint position must be fluid or
 * have no hex. Solids, obstacles, the table, and other supports hold it up.
 */
export function isSettledOnFluid(
  underHexes: (BoardHex | undefined)[],
): boolean {
  return (
    underHexes.some((hex) => isFluidTerrainHex(hex?.terrain ?? '')) &&
    underHexes.every(
      (hex) => hex === undefined || isFluidTerrainHex(hex.terrain),
    )
  )
}

export function isSolidTerrainHex(terrain: string) {
  return (
    terrain === HexTerrain.grass ||
    terrain === HexTerrain.rock ||
    terrain === HexTerrain.sand ||
    terrain === HexTerrain.road ||
    terrain === HexTerrain.snow ||
    terrain === HexTerrain.lavaField ||
    terrain === HexTerrain.concrete ||
    terrain === HexTerrain.asphalt ||
    terrain === HexTerrain.dungeon ||
    terrain === HexTerrain.toxic ||
    terrain === HexTerrain.ancientTerrain ||
    terrain === HexTerrain.wood ||
    terrain === HexTerrain.wallWalk ||
    terrain === HexTerrain.swamp ||
    terrain === HexTerrain.generic
  )
}
export function isJungleTerrainHex(terrain: string) {
  return terrain === HexTerrain.brush || terrain === HexTerrain.palm
}
export function isEvergreenTree(terrain: string) {
  return terrain === HexTerrain.tree || terrain === HexTerrain.snowTree
}
export function isCastleTerrain(terrain: string) {
  return terrain === HexTerrain.castleWall || terrain === HexTerrain.castleBase
}

export function isBridgingObstaclePieceID(id: string) {
  // isObstaclePieceSupported: EXCEPTION MADE FOR OBSTACLES WITH FLUID BASES, THEY CAN BRIDGE (be placed without all hexes supported underneath)
  return (
    id === Pieces.glacier4 ||
    id === Pieces.glacier6 ||
    id === Pieces.glacier3 ||
    id === Pieces.outcrop3 ||
    id === Pieces.lavaRockOutcrop3 ||
    id === Pieces.toxicOutcrop3
  )
}
export const getBoardHexObstacleOriginsAndHexesAndEmpties = (
  boardHexes: BoardHexes,
): BoardHexes => {
  return Object.values(boardHexes).reduce((acc, hex) => {
    if (hex.isObstacleOrigin || hex.terrain === 'empty') {
      acc[hex.id] = hex
    }
    return acc
  }, {} as BoardHexes)
}
// The altitude a newly-placed land piece rises above whatever it is built on.
// Only fluid-on-fluid stacking uses the half increment; every other combination
// (solid on anything, or fluid on solid/table) keeps the original whole-level rise.
// How far a land tile's surface rises above its placement altitude. A fluid on
// fluid rises a half level (to X.5); a solid on a half-level fluid rises the other
// half, back to a whole level. Everything else (including solid on a whole-level
// fluid, as in maps saved before half levels existed) rises a whole level.
export function getLandAltitudeIncrement(
  pieceTerrain: string,
  isUnderFluid: boolean,
  placementAltitude: number,
) {
  if (!isUnderFluid) return HEXGRID_LEVEL_INCREMENT
  if (isFluidTerrainHex(pieceTerrain)) return HEXGRID_FLUID_LEVEL_INCREMENT
  if (
    isSolidTerrainHex(pieceTerrain) &&
    !isWholeLevelAltitude(placementAltitude)
  ) {
    return HEXGRID_FLUID_LEVEL_INCREMENT
  }
  return HEXGRID_LEVEL_INCREMENT
}
// Half-level altitudes (X.5) only ever come from fluid-on-fluid stacking. Since they are
// always built from exact sums of 0.5/1 starting at 0, this is safe from float drift.
export function isWholeLevelAltitude(altitude: number) {
  return Number.isInteger(altitude)
}
// Governs what a land pen-mode (solid or fluid) is allowed to target: solid land can go
// on solid/table/empty or on a fluid hex ONLY if that fluid sits on a half level (never
// on a whole-level fluid cap); fluid can stack on solid/table/empty or on ANY fluid hex.
export function canPlaceLandTileOnHex(
  pieceTerrain: string,
  hexTerrain: string | undefined,
  hexAltitude: number | undefined,
) {
  if (!hexTerrain || hexTerrain === HexTerrain.empty) return true
  if (isSolidTerrainHex(hexTerrain)) return true
  if (isFluidTerrainHex(hexTerrain)) {
    if (isFluidTerrainHex(pieceTerrain)) return true
    return hexAltitude !== undefined && !isWholeLevelAltitude(hexAltitude)
  }
  return false
}

/**
 * Ships are held by a horizontal edge interlock, not by what is underneath, so
 * they sit at a full level even over a half-level fluid cap (fluid stacked on
 * fluid): a fluid cap counts as a full level for their altitude. Pass the
 * placement (support) altitude; the ship's own hex is one level above it.
 */
export const getShipPlacementAltitude = (placementAltitude: number): number =>
  Math.ceil(placementAltitude)

export const isShipPieceID = (pieceID: string): boolean =>
  pieceID === Pieces.shipWall || pieceID === Pieces.shipBow

export const isLaurWallAddonPieceID = (pieceID: string): boolean => {
  return (
    pieceID === Pieces.laurWallRuin1 ||
    pieceID === Pieces.laurWallRuin2 ||
    pieceID === Pieces.laurWallRuin3 ||
    pieceID === Pieces.laurWallLong ||
    pieceID === Pieces.laurWallArch ||
    pieceID === Pieces.laurWallLongStackable ||
    pieceID === Pieces.laurWallShort ||
    pieceID === Pieces.laurWallShortStackable
  )
}

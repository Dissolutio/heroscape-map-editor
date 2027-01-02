import type { BoardPiece, BoardPieces, CubeCoordinate } from '../types'
import type { HexFeatureId } from './hexGrid/edgesAndNodes'
import { getPillarPortFeatures } from './laurPillarPorts'
import {
  type PortAddonEnd,
  type PortFamily,
  getPortAddon,
  getPortAddonEnds,
  getPortPillar,
  isPortAddonPieceID,
} from './portPieces'

/**
 * Support for every port add-on (Laur walls and ruins, the Deflector
 * Shield): each port it needs must be offered, at its altitude, by a pillar
 * of its own family in the right hex. The ports come from portPieces.ts.
 */
export type LaurAddonSupport = 'supported' | 'unsupported'
export type LaurAddonSupportBoard = { boardPieces: BoardPieces }

type PortProvider = {
  uid: string
  coords: CubeCoordinate
  family: PortFamily
}
export type PillarPortIndex = Map<number, Map<HexFeatureId, PortProvider[]>>

const sameCoords = (first: CubeCoordinate, second: CubeCoordinate) =>
  first.q === second.q && first.r === second.r && first.s === second.s

/**
 * Every pillar port on the board, by altitude and canonical feature. Build it
 * once per board and pass it to `getMissingLaurAddonPorts` when checking many
 * add-ons.
 */
export function buildPillarPortIndex(
  boardPieces: BoardPieces,
): PillarPortIndex {
  const portsByAltitude: PillarPortIndex = new Map()
  for (const piece of boardPieces) {
    const pillar = getPortPillar(piece.inventoryID)
    if (!pillar) continue
    const ports = getPillarPortFeatures(
      piece.inventoryID,
      piece.pieceCoords,
      piece.rotation,
    )
    if (!ports.length) continue
    const portsAtAltitude =
      portsByAltitude.get(piece.altitude) ??
      new Map<HexFeatureId, PortProvider[]>()
    for (const { featureId } of ports) {
      const providers = portsAtAltitude.get(featureId) ?? []
      providers.push({
        uid: piece.uid,
        coords: piece.pieceCoords,
        family: pillar.family,
      })
      portsAtAltitude.set(featureId, providers)
    }
    portsByAltitude.set(piece.altitude, portsAtAltitude)
  }
  return portsByAltitude
}

function missingPortsByIndex(
  addon: BoardPiece,
  portsByLocation: PillarPortIndex,
): PortAddonEnd[] | undefined {
  const family = getPortAddon(addon.inventoryID)?.family
  const requiredPorts = getPortAddonEnds(addon)
  if (!family || !requiredPorts) return undefined
  return requiredPorts.filter(
    ({ coords, featureId }) =>
      !portsByLocation
        .get(addon.altitude)
        ?.get(featureId)
        ?.some(
          (provider) =>
            provider.family === family && sameCoords(provider.coords, coords),
        ),
  )
}

export function getLaurAddonPillarUIDs(
  addonPiece: BoardPiece,
  pillarPortIndex: PillarPortIndex,
): string[] {
  const family = getPortAddon(addonPiece.inventoryID)?.family
  const requiredPorts = getPortAddonEnds(addonPiece)
  if (!family || !requiredPorts) return []

  const pillarUIDs = new Set<string>()
  for (const { coords, featureId } of requiredPorts) {
    for (const provider of pillarPortIndex
      .get(addonPiece.altitude)
      ?.get(featureId) ?? []) {
      if (provider.family === family && sameCoords(provider.coords, coords)) {
        pillarUIDs.add(provider.uid)
      }
    }
  }
  return [...pillarUIDs]
}

export function getMissingLaurAddonPorts(
  board: LaurAddonSupportBoard,
  addonPiece: BoardPiece,
  pillarPortIndex: PillarPortIndex = buildPillarPortIndex(board.boardPieces),
): PortAddonEnd[] | null {
  const missingPorts = missingPortsByIndex(addonPiece, pillarPortIndex)
  return missingPorts ?? null
}

export function isLaurAddonSupported(
  board: LaurAddonSupportBoard,
  addonPiece: BoardPiece,
): LaurAddonSupport {
  return getMissingLaurAddonPorts(board, addonPiece)?.length === 0
    ? 'supported'
    : 'unsupported'
}

export function getUnsupportedLaurAddonUIDs(
  board: LaurAddonSupportBoard,
): string[] {
  const portsByLocation = buildPillarPortIndex(board.boardPieces)
  return board.boardPieces
    .filter((piece) => isPortAddonPieceID(piece.inventoryID))
    .filter(
      (piece) => missingPortsByIndex(piece, portsByLocation)?.length !== 0,
    )
    .map(({ uid }) => uid)
}

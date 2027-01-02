import { getPossibleRotationsForPenMode } from '../controls/getPossibleRotationsForPenMode'
import type { BoardHex, BoardPieces, CubeCoordinate } from '../types'
import { HEX_DIRECTIONS, cubeToPixel, hexUtilsAdd } from '../utils/hex-utils'
import { HEXGRID_HEX_APOTHEM } from '../utils/constants'
import { LADDER_SECTOR_HYSTERESIS_FRACTION } from './dragRotation'
import {
  type HexFeatureId,
  edgeIdFromHex,
  nodeIdFromHexRotation,
} from './hexGrid/edgesAndNodes'
import { toIgnoredPieceUIDSet, type IgnoredPieceUIDs } from './ignoredPieceUIDs'
import {
  getPortAddonEnds,
  getPortAddon,
  getPillarPorts,
  isPortAddonPieceID,
  isPortPillarID,
  isSamePortFamily,
} from './portPieces'
import { piecesSoFar } from './pieces'

export type LaurAddonPoint = { x: number; z: number }

export type LaurAddonResolvedEdge = {
  rotation: number
  featureId: HexFeatureId
  kind: 'side' | 'vertex'
}

export type LaurAddonAim = {
  pieceID: string
  hexID: string
  candidates: number[]
  over: number
  rotation: number
}

export function getLaurAddonPortRotations(
  pieceID: string,
  pillarInventoryID: string,
  pillarRotation: number,
) {
  if (
    !isPortAddonPieceID(pieceID) ||
    !isSamePortFamily(pieceID, pillarInventoryID)
  ) {
    return []
  }
  const ports = getPillarPorts(pillarInventoryID, pillarRotation)
  return getPossibleRotationsForPenMode(pieceID).filter((rotation) =>
    ports.includes(rotation),
  )
}

const sameCoords = (first: CubeCoordinate, second: CubeCoordinate) =>
  first.q === second.q && first.r === second.r && first.s === second.s

function isPortOccupied(
  featureId: HexFeatureId,
  altitude: number,
  pieceID: string,
  boardPieces: BoardPieces,
  ignoredUIDs: ReadonlySet<string>,
) {
  const height = piecesSoFar[pieceID]?.height ?? 1
  return boardPieces.some((boardPiece) => {
    if (
      ignoredUIDs.has(boardPiece.uid) ||
      !isPortAddonPieceID(boardPiece.inventoryID)
    ) {
      return false
    }
    const otherHeight = piecesSoFar[boardPiece.inventoryID]?.height ?? 1
    if (
      boardPiece.altitude >= altitude + height ||
      altitude >= boardPiece.altitude + otherHeight
    ) {
      return false
    }
    return getPortAddonEnds(boardPiece)?.some(
      (end) => end.featureId === featureId,
    )
  })
}

/**
 * Port orientations that are unoccupied at this pillar and altitude. For
 * bridges, prefer ports that also reach a compatible, open second pillar.
 */
export function getLaurAddonOpenRotations(
  pieceID: string,
  pillar: Pick<
    BoardHex,
    'q' | 'r' | 's' | 'inventoryID' | 'pieceRotation' | 'boardPieceUID'
  >,
  hexAltitude: number,
  boardPieces: BoardPieces,
  ignoreUID?: IgnoredPieceUIDs,
) {
  // An add-on goes at its pillar's own altitude. The hovered hex can be the
  // pillar's cell, one level up.
  const altitude =
    boardPieces.find(
      ({ uid, inventoryID }) =>
        uid === pillar.boardPieceUID && isPortPillarID(inventoryID),
    )?.altitude ?? hexAltitude
  const ignoredUIDs = toIgnoredPieceUIDSet(ignoreUID)
  const open = getLaurAddonPortRotations(
    pieceID,
    pillar.inventoryID,
    pillar.pieceRotation,
  ).filter((rotation) => {
    const featureId = getLaurAddonFeatureId(pillar, rotation)
    return (
      featureId !== null &&
      !isPortOccupied(featureId, altitude, pieceID, boardPieces, ignoredUIDs)
    )
  })
  const addon = getPortAddon(pieceID)
  if (!open.length || addon?.span === 'anchor') return open

  const connected = open.filter((rotation) => {
    const ends = getPortAddonEnds({
      inventoryID: pieceID,
      pieceCoords: pillar,
      rotation,
    })
    const farEnd = ends?.[1]
    if (!farEnd) return false
    if (
      isPortOccupied(
        farEnd.featureId,
        altitude,
        pieceID,
        boardPieces,
        ignoredUIDs,
      )
    ) {
      return false
    }
    return boardPieces.some(
      (boardPiece) =>
        boardPiece.altitude === altitude &&
        sameCoords(boardPiece.pieceCoords, farEnd.coords) &&
        isSamePortFamily(pieceID, boardPiece.inventoryID) &&
        getPillarPorts(boardPiece.inventoryID, boardPiece.rotation).includes(
          farEnd.rotation,
        ),
    )
  })
  return connected.length ? connected : open
}

export function getLaurAddonAim(
  previous: LaurAddonAim | null,
  pieceID: string,
  pointerHex: BoardHex,
  hitPoint: LaurAddonPoint,
  candidates: readonly number[],
  currentRotation: number,
): LaurAddonAim | null {
  if (!candidates.length) return null
  const same =
    previous?.pieceID === pieceID && previous.hexID === pointerHex.id
      ? previous
      : null
  const distance = (rotation: number) => {
    const point = getLaurAddonFeaturePoint(pointerHex, rotation)
    return point
      ? Math.hypot(hitPoint.x - point.x, hitPoint.z - point.z)
      : Number.POSITIVE_INFINITY
  }
  const nearest = resolveLaurAddonEdge(
    pointerHex,
    hitPoint,
    currentRotation,
    candidates,
  )?.rotation
  if (nearest === undefined) return null
  const held = same?.over ?? currentRotation
  const hysteresis =
    HEXGRID_HEX_APOTHEM * LADDER_SECTOR_HYSTERESIS_FRACTION + 1e-5
  const over =
    candidates.includes(held) &&
    distance(held) <= distance(nearest) + hysteresis
      ? held
      : nearest
  const rotation =
    same?.over === over && candidates.includes(same.rotation)
      ? same.rotation
      : over
  return {
    pieceID,
    hexID: pointerHex.id,
    candidates: [...candidates],
    over,
    rotation,
  }
}

export function turnLaurAddonAim(
  aim: LaurAddonAim,
  step: -1 | 1,
): LaurAddonAim {
  const index = aim.candidates.indexOf(aim.rotation)
  const rotation =
    aim.candidates[
      (index + step + aim.candidates.length) % aim.candidates.length
    ]
  return { ...aim, rotation }
}

export function getLaurAddonAllowedRotations(
  pieceID: string,
  pointerHex?: Pick<BoardHex, 'inventoryID' | 'pieceRotation'>,
) {
  const possibleRotations = getPossibleRotationsForPenMode(pieceID)
  if (
    !pointerHex ||
    !isPortPillarID(pointerHex.inventoryID) ||
    !isSamePortFamily(pieceID, pointerHex.inventoryID)
  ) {
    return possibleRotations
  }
  const portRotations = getLaurAddonPortRotations(
    pieceID,
    pointerHex.inventoryID,
    pointerHex.pieceRotation,
  )
  return portRotations
}

export function getLaurAddonRotationChoices(
  pieceID: string,
  pointerHex: BoardHex | undefined,
  boardPieces: BoardPieces,
  currentRotation: number,
  ignoreUID?: IgnoredPieceUIDs,
) {
  if (
    !pointerHex ||
    !isPortPillarID(pointerHex.inventoryID) ||
    !isSamePortFamily(pieceID, pointerHex.inventoryID)
  ) {
    return getPossibleRotationsForPenMode(pieceID)
  }
  const open = getLaurAddonOpenRotations(
    pieceID,
    pointerHex,
    pointerHex.altitude,
    boardPieces,
    ignoreUID,
  )
  return open.length ? open : [currentRotation]
}

const normalizeRotation = (rotation: number) => {
  const halfSteps = rotation * 2
  if (!Number.isInteger(halfSteps)) return null
  return (((halfSteps % 12) + 12) % 12) / 2
}

export function getLaurAddonFeatureId(
  anchor: CubeCoordinate,
  rotation: number,
) {
  const normalized = normalizeRotation(rotation)
  if (normalized === null) return null

  if (Number.isInteger(normalized)) {
    return edgeIdFromHex(anchor, normalized)
  }

  return nodeIdFromHexRotation(anchor, normalized)
}

export function getLaurAddonFeaturePoint(
  anchor: CubeCoordinate,
  rotation: number,
) {
  const center = cubeToPixel(anchor)
  const normalized = normalizeRotation(rotation)
  if (normalized === null) return null

  if (Number.isInteger(normalized)) {
    const direction = cubeToPixel(HEX_DIRECTIONS[normalized])
    return {
      x: center.x + direction.x / 2,
      z: center.y + direction.y / 2,
    }
  }

  const direction = Math.floor(normalized)
  const nextDirection = (direction + 1) % 6
  const first = cubeToPixel(HEX_DIRECTIONS[direction])
  const second = cubeToPixel(HEX_DIRECTIONS[nextDirection])
  return {
    x: center.x + (first.x + second.x) / 3,
    z: center.y + (first.y + second.y) / 3,
  }
}

/**
 * Pick the closest allowed side or vertex to the pointer hit point. At the
 * exact center all sides are tied, so preserve the current pen rotation.
 */
export function resolveLaurAddonEdge(
  anchor: CubeCoordinate,
  hitPoint: LaurAddonPoint,
  penRotation: number,
  allowedRotations: readonly number[],
): LaurAddonResolvedEdge | null {
  const candidates = allowedRotations.flatMap((rotation) => {
    const normalized = normalizeRotation(rotation)
    const point = getLaurAddonFeaturePoint(anchor, rotation)
    const featureId = getLaurAddonFeatureId(anchor, rotation)
    if (normalized === null || !point || !featureId) return []
    return [
      {
        rotation: normalized,
        featureId,
        kind: Number.isInteger(normalized)
          ? ('side' as const)
          : ('vertex' as const),
        distanceSquared:
          (point.x - hitPoint.x) ** 2 + (point.z - hitPoint.z) ** 2,
      },
    ]
  })
  if (!candidates.length) return null

  const normalizedPenRotation = normalizeRotation(penRotation)
  const center = cubeToPixel(anchor)
  if (
    normalizedPenRotation !== null &&
    hitPoint.x === center.x &&
    hitPoint.z === center.y
  ) {
    const penCandidate = candidates.find(
      (candidate) => candidate.rotation === normalizedPenRotation,
    )
    if (penCandidate) return penCandidate
  }

  let best = candidates[0]
  for (const candidate of candidates.slice(1)) {
    const difference = candidate.distanceSquared - best.distanceSquared
    if (difference < -1e-12) {
      best = candidate
    } else if (
      Math.abs(difference) <= 1e-12 &&
      candidate.rotation === normalizedPenRotation
    ) {
      best = candidate
    }
  }
  return {
    rotation: best.rotation,
    featureId: best.featureId,
    kind: best.kind,
  }
}

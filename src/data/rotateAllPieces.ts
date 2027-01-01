import type { BoardPiece, CubeCoordinate, HexMap } from '../types'
import { hexUtilsOddRToCube } from '../utils/hex-utils'
import { MAX_RECTANGLE_MAP_DIMENSION } from '../utils/constants'
import {
  getMapTableFootprintCoords,
  getRectangleTableFit,
} from './fitMapToPieces'
import { getObjectiveMarkerFootprint } from './objectiveMarkers'
import { getPieceEdgeAnchor, getPieceEdgeId } from './hexGrid/pieceFeatures'
import { rotateCubeCoordinate, rotateGroupAroundPivot } from './rotateGroup'
import { isWithinInfiniteMapCoordinateLimit } from './tableHex'

export type RotateAllPiecesResult =
  | { ok: true; boardPieces: BoardPiece[]; hexMap: HexMap }
  | { ok: false; reason: 'empty' | 'too-large' | 'coordinate-limit' }

function rotateAroundPivot(
  coords: CubeCoordinate,
  pivot: CubeCoordinate,
  direction: 1 | -1,
): CubeCoordinate {
  const relative = {
    q: coords.q - pivot.q,
    r: coords.r - pivot.r,
    s: coords.s - pivot.s,
  }
  const rotated = rotateCubeCoordinate(relative, direction)
  return {
    q: pivot.q + rotated.q,
    r: pivot.r + rotated.r,
    s: pivot.s + rotated.s,
  }
}

function rotateMarker(
  marker: NonNullable<HexMap['objectiveMarkers']>[number],
  pivot: CubeCoordinate,
  direction: 1 | -1,
) {
  const { altitude, ...anchor } = marker.anchor
  const rotation = (marker.rotation + direction + 6) % 6
  return {
    ...marker,
    anchor: {
      ...rotateAroundPivot(anchor, pivot, direction),
      altitude,
    },
    rotation: rotation as typeof marker.rotation,
  }
}

function getHexagonCenter(hexMap: HexMap): CubeCoordinate {
  const radius = Math.max(1, hexMap.length, hexMap.width) - 1
  const offsetQ = radius % 2 === 0 ? radius / 2 : Math.floor(radius / 2 + 0.5)
  const q = (hexMap.originQ ?? 0) + offsetQ
  const r = (hexMap.originR ?? 0) + radius
  return { q, r, s: -q - r }
}

function getRectangleCenter(hexMap: HexMap): CubeCoordinate {
  return hexUtilsOddRToCube(
    (hexMap.originQ ?? 0) + Math.floor((hexMap.width - 1) / 2),
    (hexMap.originR ?? 0) + Math.floor((hexMap.length - 1) / 2),
  )
}

function getContentCoordinates(hexMap: HexMap, boardPieces: BoardPiece[]) {
  return [
    ...getMapTableFootprintCoords(hexMap, boardPieces),
    ...boardPieces.map((piece) => piece.pieceCoords),
  ]
}

export function getRotateAllPiecesPivot(
  hexMap: HexMap,
  boardPieces: readonly BoardPiece[],
): CubeCoordinate {
  const contentCoordinates = getContentCoordinates(hexMap, [...boardPieces])
  return hexMap.shape === 'hexagon'
    ? getHexagonCenter(hexMap)
    : hexMap.shape === 'infinite'
      ? getInfiniteMapCenter(contentCoordinates)
      : getRectangleCenter(hexMap)
}

function getInfiniteMapCenter(coords: readonly CubeCoordinate[]) {
  if (!coords.length) return { q: 0, r: 0, s: 0 }
  const average = coords.reduce(
    (sum, coord) => ({
      q: sum.q + coord.q / coords.length,
      r: sum.r + coord.r / coords.length,
      s: sum.s + coord.s / coords.length,
    }),
    { q: 0, r: 0, s: 0 },
  )
  let q = Math.round(average.q)
  let r = Math.round(average.r)
  let s = Math.round(average.s)
  const qDifference = Math.abs(q - average.q)
  const rDifference = Math.abs(r - average.r)
  const sDifference = Math.abs(s - average.s)
  if (qDifference > rDifference && qDifference > sDifference) {
    q = -r - s
  } else if (rDifference > sDifference) {
    r = -q - s
  } else {
    s = -q - r
  }
  return { q, r, s }
}

function getRectangleMargin(hexMap: HexMap, coords: CubeCoordinate[]) {
  if (!coords.length) return 0
  const originQ = hexMap.originQ ?? 0
  const originR = hexMap.originR ?? 0
  const extents = coords.reduce(
    (bounds, { q, r }) => {
      const col = q + Math.floor(r / 2)
      return {
        minR: Math.min(bounds.minR, r),
        maxR: Math.max(bounds.maxR, r),
        minCol: Math.min(bounds.minCol, col),
        maxCol: Math.max(bounds.maxCol, col),
      }
    },
    {
      minR: Number.POSITIVE_INFINITY,
      maxR: Number.NEGATIVE_INFINITY,
      minCol: Number.POSITIVE_INFINITY,
      maxCol: Number.NEGATIVE_INFINITY,
    },
  )
  return Math.max(
    0,
    Math.min(
      extents.minR - originR,
      originR + hexMap.length - 1 - extents.maxR,
      extents.minCol - originQ,
      originQ + hexMap.width - 1 - extents.maxCol,
    ),
  )
}

function getRotatedMapFootprints(
  hexMap: HexMap,
  boardPieces: BoardPiece[],
): CubeCoordinate[] {
  return [
    ...getContentCoordinates(hexMap, boardPieces),
    ...(hexMap.objectiveMarkers ?? []).flatMap((marker) =>
      getObjectiveMarkerFootprint(marker),
    ),
    ...boardPieces.flatMap((piece) => {
      const anchor = getPieceEdgeAnchor(piece)
      return anchor ? [anchor] : []
    }),
    ...(hexMap.objectiveMarkers ?? []).map(({ anchor }) => anchor),
  ]
}

export function rotateAllPieces(
  direction: 1 | -1,
  boardPieces: readonly BoardPiece[],
  hexMap: HexMap,
): RotateAllPiecesResult {
  const objectiveMarkers = hexMap.objectiveMarkers ?? []
  if (!boardPieces.length && !objectiveMarkers.length) {
    return { ok: false, reason: 'empty' }
  }

  const contentCoordinates = getContentCoordinates(hexMap, [...boardPieces])
  const pivot = getRotateAllPiecesPivot(hexMap, boardPieces)
  const moves = rotateGroupAroundPivot(boardPieces, pivot, direction)
  const movesByUID = new Map(moves.map((move) => [move.uid, move]))
  const rotatedBoardPieces = boardPieces.map((piece) => {
    const move = movesByUID.get(piece.uid)
    if (!move) throw new Error(`Missing rotation move for ${piece.uid}`)
    const rotatedPiece = {
      ...piece,
      pieceCoords: move.newPieceCoords,
      rotation: move.newRotation ?? piece.rotation,
    }
    // Laur Wall add-ons stand on an edge too, but have no edge id of their own.
    if (
      move.newEdgeId !== undefined &&
      move.newEdgeId !== getPieceEdgeId(rotatedPiece)
    ) {
      throw new Error(`Rotation changed the edge of piece ${piece.uid}`)
    }
    return rotatedPiece
  })
  const rotatedMarkers = objectiveMarkers.map((marker) =>
    rotateMarker(marker, pivot, direction),
  )
  const rotatedHexMap: HexMap = objectiveMarkers.length
    ? { ...hexMap, objectiveMarkers: rotatedMarkers }
    : hexMap

  if (hexMap.shape === 'infinite') {
    const footprints = getRotatedMapFootprints(
      rotatedHexMap,
      rotatedBoardPieces,
    )
    if (!footprints.every(isWithinInfiniteMapCoordinateLimit)) {
      return { ok: false, reason: 'coordinate-limit' }
    }
    return {
      ok: true,
      boardPieces: rotatedBoardPieces,
      hexMap: rotatedHexMap,
    }
  }

  if (hexMap.shape === 'hexagon') {
    return {
      ok: true,
      boardPieces: rotatedBoardPieces,
      hexMap: rotatedHexMap,
    }
  }

  const margin = getRectangleMargin(hexMap, contentCoordinates)
  const footprints = getRotatedMapFootprints(rotatedHexMap, rotatedBoardPieces)
  const fit = getRectangleTableFit(footprints, { margin })
  if (
    !fit ||
    fit.length > MAX_RECTANGLE_MAP_DIMENSION ||
    fit.width > MAX_RECTANGLE_MAP_DIMENSION
  ) {
    return { ok: false, reason: 'too-large' }
  }

  return {
    ok: true,
    boardPieces: rotatedBoardPieces,
    hexMap: {
      ...rotatedHexMap,
      length: fit.length,
      width: fit.width,
      originQ: fit.originQ,
      originR: fit.originR,
    },
  }
}

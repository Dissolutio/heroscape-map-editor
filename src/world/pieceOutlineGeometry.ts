import { Vector3 } from 'three'
import {
  nodesForEdge,
  nodeToWorldPoint,
  type HexEdgeId,
} from '../data/hexGrid/edgesAndNodes'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { BoardPiece } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { getBoardHex3DCoords, hexPoints3DFromCenter } from '../utils/map-utils'
import {
  getUnsupportedMarkerHexes,
  markerWorldPoint,
} from './unsupportedMarker'

const { topRight, bottomRight, bottom, bottomLeft, topLeft, top } =
  hexPoints3DFromCenter
const corners = [topRight, bottomRight, bottom, bottomLeft, topLeft, top]
type OutlineEdge = { start: Vector3; end: Vector3 }

export function getPieceOutlineEdges(
  piece: BoardPiece,
  surfaces: ReadonlyMap<string, number>,
  flat: boolean,
): OutlineEdge[] {
  const definition = piecesSoFar[piece.inventoryID]
  if (!definition) return []
  const cells = getPieceFootprintCells(piece)
  const edges = cells.filter(({ cell }) => cell.startsWith('edge:'))
  const marker = getUnsupportedMarkerHexes(piece, surfaces)[0]
  if (!marker) return []
  const height = flat
    ? getBoardHex3DCoords({
        ...marker,
        altitude: surfaces.get(piece.uid) ?? piece.altitude + 1,
      }).y + 0.045
    : markerWorldPoint(marker).y + 0.035
  if (
    edges.length &&
    cells.every(
      ({ cell, isBlocking }) => !cell.startsWith('hex:') || isBlocking,
    )
  ) {
    return [...new Set(edges.map(({ cell }) => cell))].map((cell) => {
      const [a, b] = nodesForEdge(cell as HexEdgeId).map((node) =>
        nodeToWorldPoint(node),
      )
      return {
        start: new Vector3(a.x, height, a.z),
        end: new Vector3(b.x, height, b.z),
      }
    })
  }
  const footprint = getPieceTemplateCoords({
    clickedHex: piece.pieceCoords,
    rotation: piece.rotation,
    template: definition.template,
    isVsTile: false,
  })
  const coords = footprint.length ? footprint : [piece.pieceCoords]
  const keys = new Set(coords.map(({ q, r }) => `${q},${r}`))
  return coords.flatMap((hex) => {
    const center = getBoardHex3DCoords({ ...hex, altitude: marker.altitude })
    return corners.flatMap((corner, side) => {
      const { q, r } = hexUtilsAdd(hex, HEX_DIRECTIONS[side])
      if (keys.has(`${q},${r}`)) return []
      const next = corners[(side + 1) % 6]
      return [
        {
          start: new Vector3(center.x + corner.x, height, center.z + corner.z),
          end: new Vector3(center.x + next.x, height, center.z + next.z),
        },
      ]
    })
  })
}

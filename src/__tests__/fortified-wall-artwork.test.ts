import { describe, expect, it } from 'vitest'
import {
  type HexEdgeId,
  nodeToWorldPoint,
  nodesForEdge,
} from '../data/hexGrid/edgesAndNodes'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import { getFortifiedWallSvgPolygonPoints } from '../pdf-svg-shared/hexPolygonPoints'
import { Pieces } from '../types'
import {
  HEXGRID_HEX_RADIUS,
  SVG_BORDER_WIDTH,
  SVG_HEX_RADIUS,
} from '../utils/constants'

describe('Fortified Wall artwork', () => {
  it('reaches both ends of the selection footprint at every rotation', () => {
    const { points } = getFortifiedWallSvgPolygonPoints(
      SVG_HEX_RADIUS,
      SVG_BORDER_WIDTH,
    )
    const vertices = points
      .split(' ')
      .map((point) => point.split(',').map(Number))
    for (let rotation = 0; rotation < 6; rotation++) {
      const piece = {
        inventoryID: Pieces.fortifiedWall,
        pieceCoords: { q: 0, r: 0, s: 0 },
        rotation,
        altitude: 0,
      }
      const counts = new Map<string, number>()
      for (const { cell } of getPieceFootprintCells(piece)) {
        if (!cell.startsWith('edge:')) continue
        for (const node of nodesForEdge(cell as HexEdgeId)) {
          counts.set(node, (counts.get(node) ?? 0) + 1)
        }
      }
      const ends = [...counts].filter(([, count]) => count === 1)
      expect(ends).toHaveLength(2)
      const angle = (rotation * Math.PI) / 3
      const scaled = vertices.map(([x, y]) => ({
        x:
          ((x * Math.cos(angle) - y * Math.sin(angle)) * HEXGRID_HEX_RADIUS) /
          SVG_HEX_RADIUS,
        z:
          ((x * Math.sin(angle) + y * Math.cos(angle)) * HEXGRID_HEX_RADIUS) /
          SVG_HEX_RADIUS,
      }))
      for (const [node] of ends) {
        const end = nodeToWorldPoint(
          node as Parameters<typeof nodeToWorldPoint>[0],
        )
        expect(
          scaled.some(({ x, z }) => Math.hypot(x - end.x, z - end.z) < 1e-5),
        ).toBe(true)
      }
    }
  })
})

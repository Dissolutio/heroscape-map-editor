import { useMemo } from 'react'
import { SETTINGS_DEFAULTS } from '../local-storage/settings'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { BoardHexes, BoardPiece } from '../types'
import { isFluidTerrainHex } from '../utils/board-utils'
import {
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { genBoardHexID, getBoardHex3DCoords } from '../utils/map-utils'
import LandHexInstanced from './models/LandHexInstanced'

const origin = { q: 0, r: 0, s: 0 }
const noop = () => undefined

/** The board that holds only this piece, and the middle of its tile. */
function landBoard(id: string) {
  const { terrain, template } = piecesSoFar[id]
  const bp: BoardPiece = {
    uid: `preview-${id}`,
    inventoryID: id,
    altitude: 0,
    rotation: 0,
    pieceCoords: origin,
  }
  const boardHexes: BoardHexes = {}
  const xs: number[] = []
  const zs: number[] = []
  for (const coords of getPieceTemplateCoords({
    clickedHex: origin,
    rotation: 0,
    template,
    isVsTile: false,
  })) {
    const position = { ...coords, altitude: 1 }
    const hexID = genBoardHexID(position)
    boardHexes[hexID] = {
      ...position,
      id: hexID,
      terrain,
      pieceID: id,
      boardPieceUID: bp.uid,
      inventoryID: id,
      pieceRotation: 0,
    }
    const { x, z } = getBoardHex3DCoords(position)
    xs.push(x)
    zs.push(z)
  }
  const height =
    HEXGRID_HEX_HEIGHT *
    (isFluidTerrainHex(terrain) ? HEXGRID_HEXCAP_FLUID_SCALE : 1)
  const middle = [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    height / 2,
    (Math.min(...zs) + Math.max(...zs)) / 2,
  ] as const
  // To the farthest corner from the middle, so also while it turns.
  const radius =
    HEXGRID_HEX_RADIUS +
    Math.max(...xs.map((x, i) => Math.hypot(x - middle[0], zs[i] - middle[2])))
  return { boardHexes, boardPieces: [bp], middle, radius, height }
}

/** The upright cylinder a preview tile turns in. */
export function landPreviewSize(id: string) {
  const { radius, height } = landBoard(id)
  return { radius, height }
}

/** A land tile as the Medium map draws it, its middle on the origin. */
export function LandPreviewModel({ id }: { id: string }) {
  const { boardHexes, boardPieces, middle } = useMemo(() => landBoard(id), [id])
  return (
    <group position={[-middle[0], -middle[1], -middle[2]]}>
      <LandHexInstanced
        boardHexes={boardHexes}
        boardPieces={boardPieces}
        viewingLevel={Number.POSITIVE_INFINITY}
        genericColors={SETTINGS_DEFAULTS}
        isPreview
        onPointerUpPaintPiece={noop}
      />
    </group>
  )
}

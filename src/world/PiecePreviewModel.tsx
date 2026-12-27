import type { ThreeEvent } from '@react-three/fiber'
import { piecesSoFar } from '../data/pieces'
import { type BoardHex, type BoardPiece, PiecePrefixes } from '../types'
import { LandPreviewModel } from './LandPreviewModel'
import { MapBoardPiece3D } from './MapBoardPiece3D'
import { MapHex3D } from './maphex/MapHex3D'

const origin = { q: 0, r: 0, s: 0 }
const noop = (_event: ThreeEvent<PointerEvent>) => undefined

/** One piece, drawn by the same components as on the map. */
export function PiecePreviewModel({ id }: { id: string }) {
  if (piecesSoFar[id]?.landPrefix) return <LandPreviewModel id={id} />
  if (
    [
      PiecePrefixes.castleBase,
      PiecePrefixes.castleWall,
      PiecePrefixes.castleArch,
    ].some((prefix) => id.startsWith(prefix))
  ) {
    const boardHex: BoardHex = {
      ...origin,
      id: `preview-${id}`,
      altitude: 1,
      terrain: piecesSoFar[id].terrain,
      pieceID: id,
      boardPieceUID: `preview-${id}`,
      inventoryID: id,
      pieceRotation: 0,
      isObstacleOrigin: true,
      obstacleHeight: piecesSoFar[id].height,
    }
    return (
      <MapHex3D
        boardHex={boardHex}
        forceVisible
        presentationOnly
        onPointerUpPaintPiece={noop}
      />
    )
  }
  const bp: BoardPiece = {
    uid: `preview-${id}`,
    inventoryID: id,
    altitude: 0,
    rotation: 0,
    pieceCoords: origin,
  }
  return (
    <MapBoardPiece3D
      bp={bp}
      forceVisible
      presentationOnly
      onPointerUpPaintPiece={noop}
    />
  )
}

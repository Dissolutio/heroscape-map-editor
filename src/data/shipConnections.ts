import { Pieces, type BoardPiece } from '../types'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'

type ShipPlacement = Pick<
  BoardPiece,
  'inventoryID' | 'pieceCoords' | 'rotation' | 'altitude'
>

/** The bow and wall can join end-to-end in this physically verified position. */
export function isConnectedShipPair(
  first: ShipPlacement,
  second: ShipPlacement,
) {
  const bow = first.inventoryID === Pieces.shipBow ? first : second
  const wall = first.inventoryID === Pieces.shipWall ? first : second
  if (
    bow.inventoryID !== Pieces.shipBow ||
    wall.inventoryID !== Pieces.shipWall
  )
    return false
  const rotation = ((bow.rotation % 6) + 6) % 6
  if (
    !Number.isInteger(rotation) ||
    ((wall.rotation % 6) + 6) % 6 !== rotation ||
    bow.altitude !== wall.altitude
  )
    return false
  const delta = hexUtilsRotateAroundOrigin_000(
    {
      q: wall.pieceCoords.q - bow.pieceCoords.q,
      r: wall.pieceCoords.r - bow.pieceCoords.r,
      s: wall.pieceCoords.s - bow.pieceCoords.s,
    },
    (6 - rotation) % 6,
  )
  return delta.q === 3 && delta.r === 0 && delta.s === -3
}

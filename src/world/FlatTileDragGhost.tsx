import { isVoidMatPieceID } from '../data/voidMat'
import { getFlatTileRecipe } from '../flat-tiles/converter'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import { FlatTileSymbol } from './FlatTileSymbol'
import { PieceGhost3D } from './PieceGhost3D'

export function FlatTileDragGhost({
  bp,
  boardHexes,
  underHexes,
  isShipDeckUnder,
}: {
  bp: BoardPiece
  boardHexes: BoardHexes
  underHexes?: (BoardHex | undefined)[]
  isShipDeckUnder?: boolean
}) {
  const recipe = getFlatTileRecipe(bp.inventoryID)
  if (
    !recipe ||
    recipe.coverage === 'none' ||
    isVoidMatPieceID(bp.inventoryID)
  ) {
    return (
      <PieceGhost3D
        bp={bp}
        kind="drag"
        underHexes={underHexes}
        isShipDeckUnder={isShipDeckUnder}
      />
    )
  }
  return <FlatTileSymbol bp={bp} boardHexes={boardHexes} />
}

import type { BoardHex } from '../../types'
import { HexTerrain } from '../../types'
import { isSolidTerrainHex } from '../../utils/board-utils'

export function shouldShowHeightRing(
  boardHex: Pick<BoardHex, 'altitude' | 'terrain' | 'isCap'>,
  viewingLevel: number,
  isLowGraphicsTier: boolean,
  isTakingPicture: boolean,
  isInfiniteMap = false,
  isShowGridLines = true,
): boolean {
  // An infinite map draws its own table grid. It also stores empty hexes under
  // the pieces it loaded with, which must not look different once uncovered.
  const isShowEmptyHexes =
    isShowGridLines &&
    !isTakingPicture &&
    !isInfiniteMap &&
    boardHex.terrain === HexTerrain.empty

  return (
    (boardHex.altitude < viewingLevel &&
      isSolidTerrainHex(boardHex.terrain) &&
      !boardHex.isCap &&
      isLowGraphicsTier) ||
    isShowEmptyHexes
  )
}

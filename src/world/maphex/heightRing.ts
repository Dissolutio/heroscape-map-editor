import type { BoardHex } from '../../types'
import { HexTerrain } from '../../types'
import { isSolidTerrainHex } from '../../utils/board-utils'

export function shouldShowHeightRing(
  boardHex: Pick<BoardHex, 'altitude' | 'terrain' | 'isCap'>,
  viewingLevel: number,
  isLowGraphicsTier: boolean,
  isTakingPicture: boolean,
): boolean {
  const isShowEmptyHexes =
    !isTakingPicture && boardHex.terrain === HexTerrain.empty

  return (
    (boardHex.altitude < viewingLevel &&
      isSolidTerrainHex(boardHex.terrain) &&
      !boardHex.isCap &&
      isLowGraphicsTier) ||
    isShowEmptyHexes
  )
}

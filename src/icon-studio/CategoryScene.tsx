import { useMemo } from 'react'
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import { SETTINGS_DEFAULTS } from '../local-storage/settings'
import type { BoardPiece } from '../types'
import { MapBoardPiece3D } from '../world/MapBoardPiece3D'
import { MapHex3D } from '../world/maphex/MapHex3D'
import { computeCoveredFortressTops } from '../world/models/fortressCover'
import LandHexInstanced from '../world/models/LandHexInstanced'
import ship from './category-maps/Ship.json'
import shipVoid from './category-maps/Ship_Void.json'
import fortress from './category-maps/Fortress.json'
import structures from './category-maps/Structures.json'
import laurWall from './category-maps/Laur_Wall.json'
import outcrops from './category-maps/Outcrops.json'
import trees from './category-maps/Trees___plants.json'

const maps: Record<string, { boardPieces: BoardPiece[] }> = {
  'category-ship': ship,
  'category-ship-void': shipVoid,
  'category-fortress': fortress,
  'category-structures': structures,
  'category-laur-wall': laurWall,
  'category-outcrops': outcrops,
  'category-trees-plants': trees,
}
const noop = () => undefined

export function CategoryScene({ id }: { id: string }) {
  const board = useMemo(
    () => rebuildBoardStateFromPieces(maps[id].boardPieces),
    [id],
  )
  const coveredTops = useMemo(
    () => computeCoveredFortressTops(board.boardHexes, Infinity),
    [board.boardHexes],
  )
  return (
    <>
      <LandHexInstanced
        boardHexes={board.boardHexes}
        boardPieces={board.boardPieces}
        viewingLevel={Infinity}
        genericColors={SETTINGS_DEFAULTS}
        isPreview
        onPointerUpPaintPiece={noop}
      />
      {board.boardPieces.map((piece) => (
        <MapBoardPiece3D
          key={piece.uid}
          bp={piece}
          sceneBoard={board}
          forceVisible
          presentationOnly
          onPointerUpPaintPiece={noop}
        />
      ))}
      {Object.values(board.boardHexes).map((hex) => (
        <MapHex3D
          key={hex.id}
          boardHex={hex}
          fortressTopCovered={coveredTops.has(hex.boardPieceUID ?? '')}
          forceVisible
          presentationOnly
          onPointerUpPaintPiece={noop}
        />
      ))}
    </>
  )
}

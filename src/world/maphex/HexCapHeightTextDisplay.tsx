import { Billboard, Text } from '@react-three/drei'
import { Color, type Vector3 } from 'three'
import { useBoardValue } from '../../hooks/useBoardValue'
import useBoundStore from '../../store/store'
import {
  type BoardHex,
  HexTerrain,
  Pieces,
  // HexTerrain,
} from '../../types'
import { isFluidTerrainHex } from '../../utils/board-utils'
import { HEXGRID_HEX_HEIGHT } from '../../utils/constants'
import { genBoardHexID, getBoardPiecesMaxLevel } from '../../utils/map-utils'

/* 
  MapHexIDDisplay
  This component is expensive to render if there are a lot of hexes
 */
export const HexCapHeightTextDisplay = ({
  position,
  boardHex,
}: {
  position: Vector3
  boardHex: BoardHex
}) => {
  // return null
  // Only what is read from the board, so other changes do not redraw this.
  const isUnderHexFluid = useBoardValue(
    (boardHexes) =>
      isFluidTerrainHex(
        boardHexes?.[
          genBoardHexID({ ...boardHex, altitude: boardHex.altitude - 1 })
        ]?.terrain,
      ),
    [boardHex],
  )
  // const boardPieces = useBoundStore((s) => s.boardPieces)
  // const viewingLevel = useBoundStore((s) => s.viewingLevel)
  // const maxLevel = getBoardPiecesMaxLevel(boardPieces)
  // const isViewingLevelBelowMax = viewingLevel < maxLevel
  /* 
  DEV VISUAL: toggling the below filters off, such that EVERY boardHex shows a billboardID, really helps to see how the 
  grid works (you can see vertical-clearance hexes, empty hexes)
  */
  const isDisplayCapHeights = useBoundStore((s) => s.isDisplayCapHeights)
  const isShowGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const isStartZoneHex = boardHex.terrain === HexTerrain.startZone
  const isGlyphHex =
    boardHex.terrain === HexTerrain.glyphPower ||
    boardHex.terrain === HexTerrain.glyphTreasure
  const isHeightlessStandableObstacle = isStartZoneHex || isGlyphHex
  const isHexFluid = isFluidTerrainHex(boardHex?.terrain)
  const hexHeightTextColor =
    boardHex?.terrain === HexTerrain.ice ||
    boardHex?.terrain === HexTerrain.snow ||
    // Light grey in every tier (and pale stone in the PBR textures).
    boardHex?.terrain === HexTerrain.dungeon ||
    boardHex?.terrain === HexTerrain.toxicWater
      ? 'black'
      : 'white'
  // TODO: make own component for cap heights
  if (!isDisplayCapHeights) return null
  if (!isShowGlyphs && isGlyphHex) return null

  // filters out all but caps, startzones, glyphs
  if (
    !(
      boardHex.isCap ||
      boardHex.terrain === HexTerrain.startZone ||
      boardHex.terrain === HexTerrain.glyphPower ||
      boardHex.terrain === HexTerrain.glyphTreasure
    )
  )
    return null
  // filters out all but caps and obstacle origins/auxiliaries
  // if (
  //   !boardHex.isCap &&
  //   !(boardHex.isObstacleOrigin || boardHex.isObstacleAuxiliary)
  // ) {
  //   return null // filters out vertical clearance
  // }

  // filters out empty hexes
  if (boardHex.terrain === HexTerrain.empty) return null

  const hexAltitudeForStandingOn =
    boardHex.altitude -
    (isUnderHexFluid && isHeightlessStandableObstacle
      ? 2
      : !isUnderHexFluid && isHeightlessStandableObstacle
        ? 1
        : isHexFluid
          ? 1
          : 0)
  return (
    <Billboard
      position={[
        position.x,
        // position.y + (boardHex?.obstacleHeight ?? 0) * HEXGRID_HEX_HEIGHT,
        position.y,
        position.z,
      ]}
    >
      <Text
        font="/fonts/Inter_18pt-Bold.ttf"
        // fontWeight={800}
        fontSize={0.8}
        color={hexHeightTextColor}
      >
        {/* {`${boardHex.terrain}:${boardHex.id}`} */}
        {/* {`${boardHex.id}`} */}
        {`${hexAltitudeForStandingOn === 1 ? '' : hexAltitudeForStandingOn}`}
        {/* {`${boardHex.q}:${boardHex.r}:${boardHex.s}`} */}
        {/* {`LeftMinX: ${boardHex.s - boardHex.q}`} */}
        {/* {`RightMaxX: ${boardHex.q - boardHex.s}`} */}
        {/* {`BottomMaxY: ${boardHex.r - boardHex.s - boardHex.q}`} */}
        {/* {`TopMinY: ${boardHex.q + boardHex.s - boardHex.r}`} */}
      </Text>
    </Billboard>
  )
}

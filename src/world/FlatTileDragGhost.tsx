import { useMemo } from 'react'
import { DoubleSide } from 'three'
import {
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import type { BoardHex, BoardHexes, BoardPiece } from '../types'
import useBoundStore from '../store/store'
import { FlatLabelMesh } from './FlatLabelMesh'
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
  const showColorBorders = useBoundStore(
    (state) => state.isShowBirdsEyeColorBorders,
  )
  const recipe = useMemo(
    () => getFlatTileRecipe(bp.inventoryID, showColorBorders),
    [bp.inventoryID, showColorBorders],
  )
  const transform = useMemo(
    () =>
      getFlatTileTransform({
        inventoryID: bp.inventoryID,
        rotation: bp.rotation,
        pieceCoords: bp.pieceCoords,
        altitude: bp.altitude,
        boardHexes,
      }),
    [bp.inventoryID, bp.rotation, bp.pieceCoords, bp.altitude, boardHexes],
  )
  const labels = useMemo(
    () =>
      getFlatTileArtworkLabels(bp.inventoryID, bp.rotation).map((label) => ({
        ...label,
        position: [
          label.position[0],
          label.position[1] + 0.035,
          label.position[2],
        ] as [number, number, number],
      })),
    [bp.inventoryID, bp.rotation],
  )
  const [rotatedDecorations, fixedDecorations] = useMemo(() => {
    const decorations = recipe?.decorations ?? []
    return [
      decorations.filter((decoration) => decoration.rotatesWithPiece !== false),
      decorations.filter((decoration) => decoration.rotatesWithPiece === false),
    ] as const
  }, [recipe])
  const dragSymbol = useMemo(
    () =>
      recipe && {
        uid: bp.uid,
        inventoryID: bp.inventoryID,
        rotation: bp.rotation,
        fillColor: recipe.fillColor,
        borderColor: recipe.borderColor,
        decorations: recipe.decorations.map(({ color }) => color),
        labels: labels.map(({ text }) => text),
      },
    [bp.uid, bp.inventoryID, bp.rotation, labels, recipe],
  )

  if (!recipe || recipe.coverage === 'none') {
    return (
      <PieceGhost3D
        bp={bp}
        kind="drag"
        underHexes={underHexes}
        isShipDeckUnder={isShipDeckUnder}
      />
    )
  }

  return (
    <group
      position={transform.position}
      userData={{
        flatTileDragSymbol: dragSymbol,
      }}
    >
      <group rotation={[0, transform.rotationY, 0]}>
        {recipe.fillGeometry && (
          <mesh
            geometry={recipe.fillGeometry}
            position={[0, 0.006, 0]}
            raycast={() => null}
            dispose={null}
          >
            <meshBasicMaterial
              color={recipe.fillColor}
              side={DoubleSide}
              toneMapped={false}
            />
          </mesh>
        )}
        {recipe.borderGeometry && (
          <mesh
            geometry={recipe.borderGeometry}
            position={[0, 0.008, 0]}
            raycast={() => null}
            dispose={null}
          >
            <meshBasicMaterial
              color={recipe.borderColor}
              side={DoubleSide}
              toneMapped={false}
            />
          </mesh>
        )}
        {rotatedDecorations.map((decoration, index) => (
          <mesh
            key={index}
            geometry={decoration.geometry}
            position={[0, 0.01, 0]}
            raycast={() => null}
            dispose={null}
          >
            <meshBasicMaterial
              color={decoration.color}
              side={DoubleSide}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
      {fixedDecorations.map((decoration, index) => (
        <mesh
          key={index}
          geometry={decoration.geometry}
          position={[0, 0.01, 0]}
          raycast={() => null}
          dispose={null}
        >
          <meshBasicMaterial
            color={decoration.color}
            side={DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}
      <FlatLabelMesh labels={labels} />
    </group>
  )
}

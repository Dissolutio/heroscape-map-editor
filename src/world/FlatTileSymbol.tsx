import { useMemo } from 'react'
import { DoubleSide } from 'three'
import { hasHoledHexBases } from '../data/seatedObstacles'
import {
  getFlatTileArtworkLabels,
  getFlatTileRecipe,
  getFlatTileTransform,
} from '../flat-tiles/converter'
import type { BoardHexes, BoardPiece } from '../types'
import useBoundStore from '../store/store'
import { FlatLabelMesh } from './FlatLabelMesh'

/**
 * A piece's flat tile as a ghost: the drag and the pen hover draw it in the
 * Flat tiles look, in place of the 3D model. Draws nothing for a piece with
 * no flat geometry.
 */
export function FlatTileSymbol({
  bp,
  boardHexes,
  opacity = 1,
}: {
  bp: BoardPiece
  boardHexes: BoardHexes
  opacity?: number
}) {
  const showColorBorders = useBoundStore(
    (state) => state.isShowBirdsEyeColorBorders,
  )
  const isShowHoleDots = useBoundStore((state) =>
    hasHoledHexBases(bp.inventoryID, state.hexMap.setsUsed),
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

  if (!recipe || recipe.coverage === 'none') return null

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
              transparent={opacity < 1}
              opacity={opacity}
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
              transparent={opacity < 1}
              opacity={opacity}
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
              transparent={opacity < 1}
              opacity={opacity}
            />
          </mesh>
        ))}
        {isShowHoleDots &&
          recipe.holeDots.map((geometry, index) => (
            <mesh
              key={index}
              geometry={geometry}
              position={[0, 0.01, 0]}
              raycast={() => null}
              dispose={null}
            >
              <meshBasicMaterial
                color={recipe.borderColor}
                side={DoubleSide}
                toneMapped={false}
                transparent={opacity < 1}
                opacity={opacity}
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
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      ))}
      <FlatLabelMesh labels={labels} />
    </group>
  )
}

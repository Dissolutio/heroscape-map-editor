import { useCallback } from 'react'
import { useSnackbar } from 'notistack'
import { buildupJsonFileMap } from '../data/buildupMap'
import { convertMapShape, type MapShape } from '../data/convertMapShape'
import useBoundStore from '../store/store'

export function useConvertMapShape() {
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const hexMap = useBoundStore((state) => state.hexMap)
  const savedSelections = useBoundStore((state) => state.savedSelections)
  const loadMap = useBoundStore((state) => state.loadMap)
  const { enqueueSnackbar } = useSnackbar()

  return useCallback(
    (requestedShape?: MapShape) => {
      const targetShape =
        requestedShape ??
        (hexMap.shape === 'infinite'
          ? 'rectangle'
          : hexMap.shape === 'hexagon'
            ? 'rectangle'
            : 'hexagon')
      const result = convertMapShape(hexMap, boardPieces, targetShape, {
        includeOffset: true,
      })
      if (!result.ok) {
        enqueueSnackbar({
          message:
            result.error === 'too-large'
              ? 'These pieces cannot fit within the maximum map size.'
              : 'The map margin must be a non-negative whole number.',
          variant: 'error',
        })
        return
      }

      const convertedMap = buildupJsonFileMap(
        result.boardPieces,
        result.hexMap,
        undefined,
        savedSelections,
        { preserveOrigin: true },
      )
      if (
        convertedMap.droppedPieces.length > 0 ||
        (convertedMap.droppedObjectiveMarkers?.length ?? 0) > 0
      ) {
        enqueueSnackbar({
          message: 'The map could not be converted without dropping content.',
          variant: 'error',
        })
        return
      }

      const previousState = useBoundStore.getState()
      const previousPieces = previousState.boardPieces
      const previousMap = previousState.hexMap
      loadMap(convertedMap)
      const state = useBoundStore.getState()
      const transform = {
        kind: 'translate' as const,
        offset: result.offset ?? { q: 0, r: 0 },
      }
      state.trackSymmetryGuideTransition(
        previousPieces,
        previousMap,
        state.boardPieces,
        state.hexMap,
        transform,
      )
      state.applySymmetryGuideTransform(transform)
      enqueueSnackbar({
        message:
          targetShape === 'infinite'
            ? 'Converted to an infinite map'
            : targetShape === 'rectangle'
              ? `Converted to a rectangle map (${result.hexMap.length} × ${result.hexMap.width})`
              : `Converted to a hexagon map (size ${result.hexMap.length})`,
        variant: 'success',
      })
    },
    [boardPieces, enqueueSnackbar, hexMap, loadMap, savedSelections],
  )
}

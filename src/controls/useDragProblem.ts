import { getMostImportantPlacementPreviewProblem } from '../data/placementPreview'
import useBoundStore from '../store/store'

/** What is wrong with the spot a piece is being dragged over, if anything. */
export function useDragProblem() {
  const dragPreview = useBoundStore((state) => state.dragPreview)
  const cameraMode = useBoundStore((state) => state.cameraMode)
  const diagnostics =
    dragPreview?.members?.map(
      ({ status, reason, unsupported, unsupportedReason }) => ({
        status,
        reason,
        unsupported,
        unsupportedReason,
      }),
    ) ??
    (dragPreview?.status
      ? [
          {
            status: dragPreview.status,
            reason: dragPreview.reason,
            unsupported: false,
            unsupportedReason: undefined,
          },
        ]
      : [])
  return (
    getMostImportantPlacementPreviewProblem(
      diagnostics,
      cameraMode === 'birdsEye' ? 'exact' : 'smart',
    )?.problem ?? null
  )
}

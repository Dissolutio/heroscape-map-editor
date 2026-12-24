export type ViewMode = '3d' | '2d' | 'pdf'

export function getViewMode(
  cameraMode: 'free' | 'birdsEye',
  isPdfOpen: boolean,
): ViewMode {
  if (isPdfOpen) return 'pdf'
  return cameraMode === 'birdsEye' ? '2d' : '3d'
}

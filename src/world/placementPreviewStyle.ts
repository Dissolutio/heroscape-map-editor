import type { PlacementStatus } from '../data/placement'
export const PLACEMENT_UNSUPPORTED_COLOR = '#d97706'

const styles = {
  ok: { color: '--placement-ok', fallback: '#16a34a', pattern: 'solid' },
  conflict: { color: '--destructive', fallback: '#f44336', pattern: 'solid' },
  blocked: { color: '--destructive', fallback: '#f44336', pattern: 'dashed' },
  unsupported: { color: '--warning', fallback: '#ffa726', pattern: 'dashed' },
} as const

export function getPlacementPreviewStyle(
  status: PlacementStatus,
  unsupported = false,
) {
  return styles[status === 'ok' && unsupported ? 'unsupported' : status]
}

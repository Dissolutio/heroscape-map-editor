import { PIECE_PREVIEW_OPACITY } from '../utils/constants'

export function getLandPieceGhostMaterialConfig(color: string) {
  return {
    materialType: 'basic' as const,
    color,
    transparent: true,
    opacity: PIECE_PREVIEW_OPACITY,
  }
}

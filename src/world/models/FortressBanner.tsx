import type { ThreeEvent } from '@react-three/fiber'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { HexTerrain } from '../../types'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import { hexTerrainColor } from '../maphex/hexColors'
import { getFortressModelUrl, vsFitTarget } from './fortressModels'
import { VsModel } from './VsFortressMeshes'

export function FortressBanner({ pid }: { pid: string }) {
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (event.button !== 0) return
    toggleSelectedPieceID(
      pid,
      event.shiftKey || event.ctrlKey || event.metaKey,
      { x: event.point.x, z: event.point.z },
    )
  }
  return (
    <VsModel
      url={getFortressModelUrl('fortressBanner')}
      name="VsFortressBanner"
      target={vsFitTarget('fortressBanner')}
      color={hexTerrainColor[HexTerrain.battlement]}
      isHighlighted={false}
      pid={pid}
      onPointerUp={onPointerUp}
      onPointerEnter={(event) => onPointerEnterPID(event, pid)}
      onPointerOut={(event) => onPointerOut(event)}
    />
  )
}

export function FortressBannerPreview({ opacity }: { opacity?: number }) {
  return (
    <VsModel
      url={getFortressModelUrl('fortressBanner')}
      name="VsFortressBanner"
      target={vsFitTarget('fortressBanner')}
      color={hexTerrainColor[HexTerrain.battlement]}
      isHighlighted={false}
      opacity={opacity ?? PIECE_PREVIEW_OPACITY}
    />
  )
}

import type { ThreeEvent } from '@react-three/fiber'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { HexTerrain } from '../../types'
import {
  HEXGRID_HEX_APOTHEM,
  PIECE_PREVIEW_OPACITY,
} from '../../utils/constants'
import { hexTerrainColor } from '../maphex/hexColors'
import { getFortressModelUrl, vsFitTarget } from './fortressModels'
import { VsModel } from './VsFortressMeshes'

/**
 * The banner's GLB is still on VirtualScape's edge, toward (+X, -Z). Turn and
 * slide it onto the +X edge at x = 0, as the converter does for the battlement
 * (ON_EDGE in scripts/virtualscape/convert-fortress.mjs).
 */
export const FORTRESS_BANNER_ON_EDGE = {
  position: [-HEXGRID_HEX_APOTHEM, 0, 0] as [number, number, number],
  rotation: [0, -Math.PI / 3, 0] as [number, number, number],
}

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
    <group {...FORTRESS_BANNER_ON_EDGE}>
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
    </group>
  )
}

export function FortressBannerPreview({ opacity }: { opacity?: number }) {
  return (
    <group {...FORTRESS_BANNER_ON_EDGE}>
      <VsModel
        url={getFortressModelUrl('fortressBanner')}
        name="VsFortressBanner"
        target={vsFitTarget('fortressBanner')}
        color={hexTerrainColor[HexTerrain.battlement]}
        isHighlighted={false}
        opacity={opacity ?? PIECE_PREVIEW_OPACITY}
      />
    </group>
  )
}

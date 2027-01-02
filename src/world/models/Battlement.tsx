import type { ThreeEvent } from '@react-three/fiber'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { type BoardHex, HexTerrain, Pieces } from '../../types'
import { getBattlementAim } from '../../data/fortressBannerAim'
import { isDragging } from '../drag/dragController'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import { hexTerrainColor } from '../maphex/hexColors'
import { getFortressModelUrl, vsFitTarget } from './fortressModels'
import { VsModel } from './VsFortressMeshes'

/**
 * With the banner pen, pointing anywhere at a battlement is pointing at its
 * edge: moves the event there, and returns the hex that holds the battlement.
 */
function aimBannerPenAtBattlement(
  event: ThreeEvent<PointerEvent>,
  pid: string,
) {
  const { boardHexes, boardPieces, penMode } = useBoundStore.getState()
  if (penMode !== Pieces.fortressBanner || isDragging()) return
  const battlement = boardPieces.find(({ uid }) => uid === pid)
  const aim = battlement && getBattlementAim(battlement, boardHexes)
  if (!aim) return
  event.point.setX(aim.point.x).setZ(aim.point.z)
  return aim.hex
}

export function Battlement({
  pid,
  onPointerUpPaintPiece,
}: {
  pid: string
  onPointerUpPaintPiece: (e: ThreeEvent<PointerEvent>, hex: BoardHex) => void
}) {
  const { onPointerEnter, onPointerEnterPID, onPointerOut } =
    usePieceHoverState()
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const isHighlighted = false
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation() // prevent pass through
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (event.button !== 0) {
      return
    }
    const hex = aimBannerPenAtBattlement(event, pid)
    if (hex) {
      onPointerUpPaintPiece(event, hex)
      return
    }
    toggleSelectedPieceID(
      pid,
      event.shiftKey || event.ctrlKey || event.metaKey,
      { x: event.point.x, z: event.point.z },
    )
  }
  return (
    <VsModel
      url={getFortressModelUrl('fortressBattlement')}
      name="VsFortressBattlement"
      target={vsFitTarget('fortressBattlement')}
      color={hexTerrainColor[HexTerrain.battlement]}
      isHighlighted={isHighlighted}
      pid={pid}
      onPointerUp={onPointerUp}
      onPointerEnter={(e) => {
        const hex = aimBannerPenAtBattlement(e, pid)
        if (hex) onPointerEnter(e, hex)
        else onPointerEnterPID(e, pid)
      }}
      onPointerOut={(e) => onPointerOut(e)}
    />
  )
}
export function BattlementPreview({ opacity }: { opacity?: number }) {
  const opacityLevel = opacity ?? PIECE_PREVIEW_OPACITY
  return (
    <VsModel
      url={getFortressModelUrl('fortressBattlement')}
      name="VsFortressBattlement"
      target={vsFitTarget('fortressBattlement')}
      color={hexTerrainColor[HexTerrain.battlement]}
      isHighlighted={false}
      opacity={opacityLevel}
    />
  )
}

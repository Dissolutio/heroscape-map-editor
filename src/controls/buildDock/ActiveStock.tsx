import { TouchHelp } from '@/components/ui/touch-help'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { penModeLabel, pickerGlyphs } from '../../data/buildPickerFamilies'
import RotationSelect from '../RotationSelect'
import { DockTile, type useTapMemory } from './DockTile'
import type { DockStock } from './useDockStock'

/** The Active Piece, with its rotation control while painting. */
export function ActiveStock({
  activeID,
  painting,
  stock,
  taps,
  compact,
  cameraControlsRef,
}: {
  activeID: string
  painting: boolean
  stock: DockStock
  taps: ReturnType<typeof useTapMemory>
  compact: boolean
  cameraControlsRef: RefObject<CameraControls>
}) {
  return (
    <div className="active-stock" data-paint={painting}>
      {activeID && (
        <TouchHelp
          label={penModeLabel(activeID)}
          text={pickerGlyphs.get(activeID)?.description}
          className="active-stock-help"
        >
          <DockTile
            id={activeID}
            activeID={activeID}
            painting={painting}
            stock={stock}
            taps={taps}
            top
          />
        </TouchHelp>
      )}
      {painting && (
        <RotationSelect
          cameraControlsRef={cameraControlsRef}
          compact={compact}
        />
      )}
    </div>
  )
}

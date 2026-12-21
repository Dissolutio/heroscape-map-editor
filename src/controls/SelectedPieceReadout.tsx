import { Card } from '@/components/ui/misc'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import { SelectedPieceControls } from './SelectedPieceControls'
import { useMuiMediaQuery } from '../layout/useMuiMediaQuery'
import SaveSelectionButton from './SaveSelectionButton'

const EMPTY_OBJECTIVE_MARKERS: ObjectiveMarker[] = []

const SelectedPieceReadout = ({
  cameraControlsRef,
}: {
  cameraControlsRef: RefObject<CameraControls>
}) => {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const selectedObjectiveMarkerUID = useBoundStore(
    (s) => s.selectedObjectiveMarkerUID,
  )
  const objectiveMarkers = useBoundStore(
    (s) => s.hexMap.objectiveMarkers ?? EMPTY_OBJECTIVE_MARKERS,
  )
  const { isSmallScreenWidth } = useMuiMediaQuery()
  const selectedObjectiveMarker = objectiveMarkers.find(
    (marker) => marker.uid === selectedObjectiveMarkerUID,
  )

  if (selectedObjectiveMarker) {
    return (
      <div
        data-testid="selected-objective-marker-readout"
        style={{
          position: 'absolute',
          bottom: 52,
          right: 0,
          zIndex: 5,
          padding: isSmallScreenWidth ? 4 : 10,
          margin: isSmallScreenWidth ? 4 : 10,
          width: 'min(320px, calc(100% - 24px))',
          maxHeight: 'calc(100% - 72px)',
          overflowY: 'auto',
        }}
      >
        <ObjectiveMarkerControls marker={selectedObjectiveMarker} />
        <SaveSelectionButton />
      </div>
    )
  }

  if (!selectedPieceIDs.length) {
    return null
  }
  const firstBp = boardPieces.find((bp) => selectedPieceIDs.includes(bp.uid))
  if (!firstBp) return null

  const cardWidth = isSmallScreenWidth ? 160 : 185

  return (
    <div
      className="selected-piece-readout"
      style={{
        position: 'absolute',
        bottom: 52,
        right: 0,
        maxHeight: 'calc(100% - 72px)',
        overflowY: 'auto',
        padding: isSmallScreenWidth ? 4 : 10,
        margin: isSmallScreenWidth ? 4 : 10,
      }}
    >
      <Card className="p-0" style={{ width: cardWidth }}>
        <div className="p-2">
          <SelectedPieceControls cameraControlsRef={cameraControlsRef} />
          <SaveSelectionButton />
        </div>
      </Card>
    </div>
  )
}

export default SelectedPieceReadout

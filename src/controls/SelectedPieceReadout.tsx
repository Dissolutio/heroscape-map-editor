import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/misc'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { useState } from 'react'
import { MdExpandLess, MdExpandMore } from 'react-icons/md'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import { SelectedPieceControls } from './SelectedPieceControls'
import { useMuiMediaQuery } from '../layout/useMuiMediaQuery'
import SaveSelectionButton from './SaveSelectionButton'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { PHONE_DOCK_QUERY } from './buildDock/layout'
import { HexDirectionPad } from './HexDirectionPad'
import { useSelectedPieceMove } from './useSelectedPieceMove'
import { usePieceLevel } from './usePieceLevel'
import { FollowCameraTurn } from './FollowCameraTurn'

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
  const { isSmallScreenWidth, isShortScreen } = useMuiMediaQuery()
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const isPhoneDock = useMediaQuery(PHONE_DOCK_QUERY)
  const [expandedSelectionKey, setExpandedSelectionKey] = useState<
    string | null
  >(null)
  const selectionKey = selectedObjectiveMarkerUID
    ? `marker:${selectedObjectiveMarkerUID}`
    : `pieces:${selectedPieceIDs.join(',')}`
  const mobileExpanded = expandedSelectionKey === selectionKey
  const toggleMobileExpanded = () =>
    setExpandedSelectionKey((current) =>
      current === selectionKey ? null : selectionKey,
    )
  const selectedObjectiveMarker = objectiveMarkers.find(
    (marker) => marker.uid === selectedObjectiveMarkerUID,
  )
  const selectedMove = useSelectedPieceMove(cameraControlsRef)
  const firstBp = boardPieces.find((bp) => selectedPieceIDs.includes(bp.uid))
  const level = usePieceLevel(firstBp)

  if (selectedObjectiveMarker) {
    if (isPhoneDock) return null
    if (isSmallScreenWidth || isShortScreen) {
      const markerValue = selectedObjectiveMarker.content.value
      const markerLabel =
        selectedObjectiveMarker.name ?? `Objective marker ${markerValue}`
      return (
        <div
          data-testid="selected-objective-marker-readout"
          className="selected-piece-mobile-readout"
        >
          {mobileExpanded && (
            <div
              id="selected-objective-marker-details"
              className="selected-piece-mobile-details"
            >
              <ObjectiveMarkerControls marker={selectedObjectiveMarker} />
              <FollowCameraTurn cameraControlsRef={cameraControlsRef}>
                <HexDirectionPad
                  label="Move selected objective marker"
                  onMove={selectedMove.move}
                  onPreviewMove={selectedMove.preview}
                  onClearPreview={selectedMove.clearPreview}
                  disabledDirections={selectedMove.disabledDirections}
                  onHoldStart={selectedMove.startHold}
                  onHoldEnd={selectedMove.endHold}
                />
              </FollowCameraTurn>
              <SaveSelectionButton />
            </div>
          )}
          <Button
            variant="plain"
            className="selected-piece-mobile-chip"
            aria-label="Selected piece details"
            aria-expanded={mobileExpanded}
            aria-controls="selected-objective-marker-details"
            onClick={toggleMobileExpanded}
          >
            <span className="min-w-0 truncate">
              {markerLabel} · {selectedObjectiveMarker.size}-hex
            </span>
            {mobileExpanded ? <MdExpandLess /> : <MdExpandMore />}
          </Button>
        </div>
      )
    }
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
  if (isTouchFirst) return null
  if (!firstBp) return null

  if (isSmallScreenWidth || isShortScreen) {
    const pieceTitle =
      selectedPieceIDs.length > 1
        ? `${selectedPieceIDs.length} pieces selected`
        : (piecesSoFar[firstBp.inventoryID]?.title ?? firstBp.inventoryID)
    return (
      <div
        data-testid="selected-piece-readout"
        className="selected-piece-mobile-readout"
      >
        {mobileExpanded && (
          <div
            id="selected-piece-details"
            className="selected-piece-mobile-details"
          >
            <Card className="p-0">
              <div className="p-2">
                <SelectedPieceControls cameraControlsRef={cameraControlsRef} />
                <SaveSelectionButton />
              </div>
            </Card>
          </div>
        )}
        <Button
          variant="plain"
          className="selected-piece-mobile-chip"
          aria-label="Selected piece details"
          aria-expanded={mobileExpanded}
          aria-controls="selected-piece-details"
          onClick={toggleMobileExpanded}
        >
          <span className="min-w-0 truncate">
            {pieceTitle} · Alt {level}
          </span>
          {mobileExpanded ? <MdExpandLess /> : <MdExpandMore />}
        </Button>
      </div>
    )
  }

  const cardWidth = isSmallScreenWidth ? 160 : 185

  return (
    <div
      className="selected-piece-readout"
      style={{
        position: 'absolute',
        bottom: 52,
        right: 'var(--camera-controls-clearance, 0px)',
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

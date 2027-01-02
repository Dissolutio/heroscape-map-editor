import { Billboard, Text } from '@react-three/drei'
import { useMemo } from 'react'
import { mapTableHexes } from '../data/fitMapToPieces'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import { getMarkerTargetAltitude } from '../data/overlayLevels'
import { getPlacementPolicy } from '../data/placement'
import {
  OBJECTIVE_MARKER_PEN_MODE,
  getObjectiveMarkerDraftContent,
  getObjectiveMarkerFootprint,
} from '../data/objectiveMarkers'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_RADIUS } from '../utils/constants'
import { PlacementFootprint } from './PlacementFootprint'
import {
  getObjectiveMarker3DPosition,
  getObjectiveMarker3DTextTransform,
  getObjectiveMarkerTextFontSize,
} from './models/objectiveMarker3D'
import { ObjectiveMarkerToken } from './models/ObjectiveMarkers3D'

const EMPTY_OBJECTIVE_MARKERS: ObjectiveMarker[] = []

export default function ObjectiveMarkerPlacementPreview() {
  const penMode = useBoundStore((state) => state.penMode)
  const hoveredHex = useBoundStore((state) => state.hoveredHex)
  const cameraMode = useBoundStore((state) => state.cameraMode)
  const birdsEyeLook = useBoundStore((state) => state.birdsEyeLook)
  const viewingLevel = useBoundStore((state) => state.viewingLevel)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const followLand = useBoundStore((state) => state.isOverlayPiecesFollowLand)
  const hexMap = useBoundStore((state) => state.hexMap)
  const markers = useBoundStore(
    (state) => state.hexMap.objectiveMarkers ?? EMPTY_OBJECTIVE_MARKERS,
  )
  const draft = useBoundStore((state) => state.objectiveMarkerDraft)
  const penModeRotation = useBoundStore((state) => state.penModeRotation)
  const dragPreview = useBoundStore((state) => state.objectiveMarkerDragPreview)
  const isShowObjectiveMarkers = useBoundStore(
    (state) => state.isShowObjectiveMarkers,
  )
  const isTakingPicture = useBoundStore((state) => state.isTakingPicture)
  const faceCamera = useBoundStore(
    (state) => state.isObjectiveMarkerNumbersFaceCamera,
  )
  const mapHexIDs = useMemo(() => mapTableHexes(hexMap), [hexMap])
  const content = getObjectiveMarkerDraftContent(markers, draft)

  const marker =
    dragPreview?.marker ??
    (penMode === OBJECTIVE_MARKER_PEN_MODE && hoveredHex
      ? {
          uid: '__objective-marker-preview__',
          anchor: {
            q: hoveredHex.q,
            r: hoveredHex.r,
            s: hoveredHex.s,
            altitude: getMarkerTargetAltitude(
              getPlacementPolicy(cameraMode, viewingLevel),
              hoveredHex.altitude,
              hoveredHex,
              boardHexes,
            ),
          },
          size: draft.size,
          style: draft.style,
          content,
          name: draft.name,
          rotation: (penModeRotation % 6) as 0 | 1 | 2 | 3 | 4 | 5,
        }
      : null)
  const placement = useMemo(() => {
    if (!marker) return null
    if (dragPreview) {
      return {
        status: dragPreview.status,
        footprint: getObjectiveMarkerFootprint(marker),
      }
    }
    return getObjectiveMarkerPlacementStatus({
      marker,
      boardHexes,
      mapHexIDs,
      hexMap,
      markers,
      boardPieces,
      followLand,
    })
  }, [
    boardHexes,
    boardPieces,
    dragPreview,
    followLand,
    mapHexIDs,
    marker,
    markers,
  ])
  const markerPosition = marker
    ? getObjectiveMarker3DPosition(marker, boardHexes, boardPieces)
    : null
  const textTransform =
    marker && markerPosition
      ? getObjectiveMarker3DTextTransform(marker, markerPosition, faceCamera)
      : null
  if (isTakingPicture || !isShowObjectiveMarkers || !marker || !placement)
    return null
  const hovered =
    hoveredHex ??
    ({
      q: marker.anchor.q,
      r: marker.anchor.r,
      s: marker.anchor.s,
      altitude: marker.anchor.altitude,
    } as const)
  const text =
    marker.content.kind === 'number'
      ? String(marker.content.value)
      : marker.content.value
  const foreground = marker.style === 'black' ? '#ffffff' : '#111111'
  const label = (
    <Text
      userData={{
        objectiveMarkerTextUID: '__objective-marker-preview__',
        isBillboard: textTransform?.isBillboard ?? false,
      }}
      font="/fonts/Inter_18pt-Bold.ttf"
      fontSize={getObjectiveMarkerTextFontSize(marker)}
      maxWidth={HEXGRID_HEX_RADIUS * 2.2}
      anchorX="center"
      anchorY={textTransform?.isBillboard ? 'bottom' : 'middle'}
      textAlign="center"
      color={foreground}
      raycast={() => null}
      castShadow={false}
    >
      {text}
    </Text>
  )
  const showFlatDragSymbol =
    !!dragPreview && cameraMode === 'birdsEye' && birdsEyeLook === 'flatTiles'
  return (
    <>
      <PlacementFootprint
        status={placement.status}
        footprintHexes={placement.footprint}
        hoveredHex={hovered}
      />
      {showFlatDragSymbol && markerPosition ? (
        <ObjectiveMarkerToken
          marker={marker}
          position={markerPosition}
          faceCamera={faceCamera}
          isConflicted={false}
          presentationOnly
          isDragPreview
        />
      ) : (
        textTransform && (
          <group position={textTransform.groupPosition}>
            {textTransform.isBillboard ? (
              <Billboard position={textTransform.textPosition}>
                {label}
              </Billboard>
            ) : (
              <group rotation={textTransform.groupRotation}>
                <group
                  position={textTransform.textPosition}
                  rotation={textTransform.textRotation}
                >
                  {label}
                </group>
              </group>
            )}
          </group>
        )
      )}
    </>
  )
}

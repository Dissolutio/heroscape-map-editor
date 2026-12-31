import { Button, IconButton } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/misc'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import type { CameraControls } from '@react-three/drei'
import { type RefObject, useEffect, useMemo } from 'react'
import { enqueueSnackbar } from 'notistack'
import { buildupJsonFileMap } from '../data/buildupMap'
import {
  getRotateAllPiecesPivot,
  rotateAllPieces,
} from '../data/rotateAllPieces'
import { shiftAllPieces } from '../data/shiftAllPieces'
import {
  canShrinkMapWithoutDroppingPieces,
  getResizeMapOffset,
  resizeMap,
} from '../data/resizeMap'
import { trimAndNormalizeMap } from '../data/convertMapShape'
import useBoundStore from '../store/store'
import {
  MAX_HEXAGON_MAP_DIMENSION,
  MAX_RECTANGLE_MAP_DIMENSION,
} from '../utils/constants'
import {
  formatMapPhysicalDimension,
  formatMapPhysicalInches,
  getMapPhysicalSize,
} from '../utils/mapPhysicalSize'
import type { BoardPieces, HexMap } from '../types'
import { HEX_DIRECTIONS } from '../utils/hex-utils'
import type { SymmetryGuideTransform } from '../data/symmetryGuide'
import { HexDirectionPad } from './HexDirectionPad'
import { MdRotateLeft, MdRotateRight } from 'react-icons/md'
import { FollowCameraTurn } from './FollowCameraTurn'
import { PHONE_LANDSCAPE_QUERY } from './buildDock/layout'

type MapSizeControl = {
  label: string
  value: number
  measurement: string
  valueTestId: string
  addLabel: string
  removeLabel: string
  addTitle: string
  removeTitle: string
  removeBlocked: boolean
  removeBlockedTitle: string
  removeBlockedReason: string
  hidePhoneMeasurement?: boolean
  addDisabled: boolean
  removeDisabled: boolean
  onAdd: () => void
  onRemove: () => void
}

/** One size: its name, minus and plus around the number, and the real size. */
function MapSizeRow(control: MapSizeControl) {
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  return (
    <div className="map-tools-size-row">
      <span>{control.label}</span>
      <div className="map-tools-stepper">
        <SimpleTooltip
          title={control.removeBlocked ? control.removeBlockedTitle : ''}
          disabled={!control.removeBlocked}
        >
          <span>
            <IconButton
              aria-label={control.removeLabel}
              disabled={control.removeDisabled}
              onClick={control.onRemove}
              title={control.removeTitle}
            >
              <span aria-hidden="true">−</span>
            </IconButton>
          </span>
        </SimpleTooltip>
        <span data-testid={control.valueTestId}>{control.value}</span>
        <IconButton
          aria-label={control.addLabel}
          disabled={control.addDisabled}
          onClick={control.onAdd}
          title={control.addTitle}
        >
          <span aria-hidden="true">+</span>
        </IconButton>
      </div>
      <span
        className="map-tools-measurement"
        data-blocked={isTouchFirst && control.removeBlocked}
      >
        {isTouchFirst && control.removeBlocked
          ? control.removeBlockedReason
          : control.measurement}
      </span>
    </div>
  )
}

function MapSizeStepper({
  label,
  value,
  measurement,
  valueTestId,
  addLabel,
  removeLabel,
  addTitle,
  removeTitle,
  removeBlocked,
  removeBlockedTitle,
  removeBlockedReason,
  hidePhoneMeasurement = false,
  addDisabled,
  removeDisabled,
  onAdd,
  onRemove,
}: MapSizeControl) {
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)

  return (
    <div
      className={`resize-map-size-stepper ${
        hidePhoneMeasurement
          ? 'resize-map-size-stepper--hide-phone-measurement'
          : ''
      }`}
    >
      <p className="resize-map-size-label m-0 text-sm">{label}</p>
      <div className="resize-map-size-controls flex items-center justify-center">
        <SimpleTooltip
          title={removeBlocked ? removeBlockedTitle : ''}
          disabled={!removeBlocked}
        >
          <span>
            <IconButton
              aria-label={removeLabel}
              disabled={removeDisabled}
              onClick={onRemove}
              size="sm"
              title={removeTitle}
            >
              <span aria-hidden="true">−</span>
            </IconButton>
          </span>
        </SimpleTooltip>
        <p
          data-testid={valueTestId}
          className="m-0 min-w-6 text-center text-sm"
        >
          {value}
        </p>
        <IconButton
          aria-label={addLabel}
          disabled={addDisabled}
          onClick={onAdd}
          size="sm"
          title={addTitle}
        >
          <span aria-hidden="true">+</span>
        </IconButton>
      </div>
      <p className="resize-map-size-measurement m-0 text-right text-sm [overflow-wrap:anywhere]">
        {measurement}
      </p>
      {isTouchFirst && removeBlocked && (
        <p className="resize-map-size-warning col-span-3 m-0 text-muted-foreground text-xs">
          {removeBlockedReason}
        </p>
      )}
    </div>
  )
}

export const ResizeShiftPanel = ({
  onMapLoad,
  cameraControlsRef,
}: {
  onMapLoad: (frameMap?: boolean) => void
  /** The shift arrows turn with this camera. */
  cameraControlsRef?: RefObject<CameraControls>
}) => {
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  // A phone held sideways has its own arrangement, in landscape.css
  const isLandscape = useMediaQuery(PHONE_LANDSCAPE_QUERY)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  // const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const loadMap = useBoundStore((s) => s.loadMap)
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const clearPreview = () => setPiecePreviews(null)

  useEffect(() => () => setPiecePreviews(null), [setPiecePreviews])

  const loadEditedMap = (
    boardPieces: BoardPieces,
    hexMap: HexMap,
    savedSelections?: ReturnType<
      typeof useBoundStore.getState
    >['savedSelections'],
    frameMap = false,
    symmetryTransform?: SymmetryGuideTransform,
  ) => {
    const previousState = useBoundStore.getState()
    const previousPieces = previousState.boardPieces
    const previousMap = previousState.hexMap
    const map = buildupJsonFileMap(boardPieces, hexMap, [], savedSelections)
    onMapLoad(frameMap)
    loadMap(map)
    if (symmetryTransform) {
      const state = useBoundStore.getState()
      state.trackSymmetryGuideTransition(
        previousPieces,
        previousMap,
        state.boardPieces,
        state.hexMap,
        symmetryTransform,
      )
      state.applySymmetryGuideTransform(symmetryTransform)
    }
  }

  const previewAllPiecesMove = (direction: number) => {
    const shifted = shiftAllPieces(
      direction,
      boardPieces,
      boardHexes,
      hexMap.objectiveMarkers,
      hexMap,
    )
    // No preview for a move that would be refused.
    setPiecePreviews(shifted.ok ? shifted.boardPieces : null)
  }

  const physicalSize = getMapPhysicalSize(hexMap)
  const movePieces = (direction: number) => {
    const shifted = shiftAllPieces(
      direction,
      boardPieces,
      boardHexes,
      hexMap.objectiveMarkers,
      hexMap,
    )
    if (!shifted.ok) {
      enqueueSnackbar({
        message: 'Shift refused. A piece or marker would go off the map.',
        variant: 'warning',
        autoHideDuration: 2600,
        preventDuplicate: true,
      })
      setPiecePreviews(null)
      return
    }
    const newHexMap = shifted.objectiveMarkers.length
      ? { ...hexMap, objectiveMarkers: shifted.objectiveMarkers }
      : hexMap
    loadEditedMap(shifted.boardPieces, newHexMap, undefined, false, {
      kind: 'translate',
      offset: HEX_DIRECTIONS[direction],
    })
    // Refresh the preview from the new positions so hovering while clicking
    // always shows the next step (or none, if the next step is refused).
    const next = shiftAllPieces(
      direction,
      shifted.boardPieces,
      boardHexes,
      shifted.objectiveMarkers,
      hexMap,
    )
    setPiecePreviews(next.ok ? next.boardPieces : null)
  }
  const resizeAndLoad = (dimension: 'length' | 'width', delta: 1 | -1) => {
    const resized = resizeMap(hexMap, boardPieces, dimension, delta)
    loadEditedMap(resized.boardPieces, resized.hexMap, undefined, false, {
      kind: 'translate',
      offset: getResizeMapOffset(hexMap, delta),
    })
  }
  const turnMap = (direction: 1 | -1) => {
    const pivot = getRotateAllPiecesPivot(hexMap, boardPieces)
    const turned = rotateAllPieces(direction, boardPieces, hexMap)
    if (!turned.ok) {
      if (turned.reason === 'too-large') {
        enqueueSnackbar({
          message:
            'This rectangle is too large to turn. An infinite map can always be turned.',
          variant: 'warning',
          preventDuplicate: true,
        })
      } else if (turned.reason === 'coordinate-limit') {
        enqueueSnackbar({
          message: 'This map is too close to the coordinate limit to turn.',
          variant: 'warning',
          preventDuplicate: true,
        })
      }
      return
    }
    const state = useBoundStore.getState()
    const selectedObjectiveMarkerUID = state.selectedObjectiveMarkerUID
    loadEditedMap(
      turned.boardPieces,
      turned.hexMap,
      state.savedSelections,
      true,
      { kind: 'rotate', pivot, direction },
    )
    if (
      selectedObjectiveMarkerUID &&
      turned.hexMap.objectiveMarkers?.some(
        (marker) => marker.uid === selectedObjectiveMarkerUID,
      )
    ) {
      useBoundStore
        .getState()
        .setSelectedObjectiveMarkerUID(selectedObjectiveMarkerUID)
    }
  }
  // Memoized: the fit walks every piece, and this tab re-renders often.
  const trimResult = useMemo(
    () => trimAndNormalizeMap(hexMap, boardPieces, true),
    [hexMap, boardPieces],
  )
  const trimDisabled = trimResult.ok && trimResult.note !== undefined
  const trimTooltip =
    trimResult.ok && trimResult.note === 'empty'
      ? "There's nothing on the map to trim."
      : trimResult.ok && trimResult.note === 'too-wide'
        ? 'Trimming would make the map wider than the maximum.'
        : trimResult.ok && trimResult.note === 'too-long'
          ? 'Trimming would make the map longer than its current size.'
          : trimResult.ok && trimResult.note === 'already-trimmed'
            ? 'Already trimmed: every row and column has something in it.'
            : 'This will remove all extra hexes from the edges of a map, potentially reducing its size.'
  const trimMapAction = () => {
    if (trimDisabled || !trimResult.ok) return
    const offset = trimResult.offset ?? { q: 0, r: 0 }
    loadEditedMap(trimResult.boardPieces, trimResult.hexMap, undefined, false, {
      kind: 'translate',
      offset,
    })
    useBoundStore.getState().recordActionLog({
      type: 'trim',
      length: trimResult.hexMap.length,
      width: trimResult.hexMap.width,
    })
  }
  const lengthShrinkBlockedByPieces =
    hexMap.length > 1 &&
    !canShrinkMapWithoutDroppingPieces(hexMap, boardPieces, 'length')
  const widthShrinkBlockedByPieces =
    hexMap.width > 1 &&
    !canShrinkMapWithoutDroppingPieces(hexMap, boardPieces, 'width')
  const lengthShrinkTitle = lengthShrinkBlockedByPieces
    ? hexMap.shape === 'hexagon'
      ? 'Cannot remove the outer ring because pieces occupy hexes that would be removed'
      : 'Cannot remove the south row because pieces occupy hexes in it'
    : hexMap.shape === 'hexagon'
      ? 'Remove one outer ring of hexes'
      : 'Remove one row of hexes from the south side'
  const widthShrinkTitle = widthShrinkBlockedByPieces
    ? hexMap.shape === 'hexagon'
      ? 'Cannot remove the outer ring because pieces occupy hexes that would be removed'
      : 'Cannot remove the east column because pieces occupy hexes in it'
    : hexMap.shape === 'hexagon'
      ? 'Remove one outer ring of hexes'
      : 'Remove one column of hexes from the east side'
  const lengthShrinkReason =
    hexMap.shape === 'hexagon'
      ? 'Outer ring has pieces.'
      : 'South row has pieces.'
  const widthShrinkReason =
    hexMap.shape === 'hexagon'
      ? 'Outer ring has pieces.'
      : 'East column has pieces.'
  const trimDisabledReason =
    trimResult.ok && trimResult.note === 'empty'
      ? 'Nothing to trim.'
      : trimResult.ok && trimResult.note === 'too-wide'
        ? 'Trim would exceed max width.'
        : trimResult.ok && trimResult.note === 'too-long'
          ? 'Trim would exceed max length.'
          : 'Already trimmed.'
  const sizeControls: (MapSizeControl & { key: string })[] =
    hexMap.shape === 'infinite'
      ? []
      : hexMap.shape === 'hexagon'
        ? [
            {
              key: 'size',
              label: 'Size',
              value: hexMap.length,
              measurement: `${formatMapPhysicalInches(
                physicalSize.lengthIn,
              )} × ${formatMapPhysicalInches(
                physicalSize.widthIn,
              )} in (${Math.round(physicalSize.lengthCm)} × ${Math.round(
                physicalSize.widthCm,
              )} cm)`,
              hidePhoneMeasurement: true,
              valueTestId: 'map-size-length-value',
              addLabel: 'Add an outer ring',
              removeLabel: 'Remove the outer ring',
              addTitle: 'Add one outer ring of hexes',
              removeTitle: lengthShrinkTitle,
              removeBlocked: lengthShrinkBlockedByPieces,
              removeBlockedTitle: lengthShrinkTitle,
              removeBlockedReason: lengthShrinkReason,
              addDisabled: hexMap.length >= MAX_HEXAGON_MAP_DIMENSION,
              removeDisabled: hexMap.length <= 1 || lengthShrinkBlockedByPieces,
              onAdd: () => resizeAndLoad('length', 1),
              onRemove: () => resizeAndLoad('length', -1),
            },
          ]
        : [
            {
              key: 'length',
              label: 'Length',
              value: hexMap.length,
              measurement: formatMapPhysicalDimension(
                physicalSize.lengthIn,
                physicalSize.lengthCm,
              ),
              hidePhoneMeasurement: true,
              valueTestId: 'map-size-length-value',
              addLabel: 'Add a row on the south side',
              removeLabel: 'Remove the south row',
              addTitle: 'Add one row of hexes to the south side',
              removeTitle: lengthShrinkTitle,
              removeBlocked: lengthShrinkBlockedByPieces,
              removeBlockedTitle: lengthShrinkTitle,
              removeBlockedReason: lengthShrinkReason,
              addDisabled: hexMap.length >= MAX_RECTANGLE_MAP_DIMENSION,
              removeDisabled: hexMap.length <= 1 || lengthShrinkBlockedByPieces,
              onAdd: () => resizeAndLoad('length', 1),
              onRemove: () => resizeAndLoad('length', -1),
            },
            {
              key: 'width',
              label: 'Width',
              value: hexMap.width,
              measurement: formatMapPhysicalDimension(
                physicalSize.widthIn,
                physicalSize.widthCm,
              ),
              hidePhoneMeasurement: true,
              valueTestId: 'map-size-width-value',
              addLabel: 'Add a column on the east side',
              removeLabel: 'Remove the east column',
              addTitle: 'Add one column of hexes to the east side',
              removeTitle: widthShrinkTitle,
              removeBlocked: widthShrinkBlockedByPieces,
              removeBlockedTitle: widthShrinkTitle,
              removeBlockedReason: widthShrinkReason,
              addDisabled: hexMap.width >= MAX_RECTANGLE_MAP_DIMENSION,
              removeDisabled: hexMap.width <= 1 || widthShrinkBlockedByPieces,
              onAdd: () => resizeAndLoad('width', 1),
              onRemove: () => resizeAndLoad('width', -1),
            },
          ]
  const turnDisabled =
    boardPieces.length === 0 && (hexMap.objectiveMarkers?.length ?? 0) === 0
  const turnButtons = (
    [
      [-1, 'Turn map left', MdRotateLeft],
      [1, 'Turn map right', MdRotateRight],
    ] as const
  ).map(([direction, label, Icon]) => (
    <Button
      key={label}
      aria-label={label}
      className="h-11 min-h-11 min-w-11 p-0"
      disabled={turnDisabled}
      onClick={() => turnMap(direction)}
      title={label}
      variant={isLandscape ? 'ghost' : 'outline'}
    >
      <Icon aria-hidden="true" className={isLandscape ? undefined : 'size-6'} />
    </Button>
  ))
  const shiftArrows = (
    <FollowCameraTurn cameraControlsRef={cameraControlsRef}>
      <HexDirectionPad
        label="Move all pieces"
        onMove={movePieces}
        onPreviewMove={previewAllPiecesMove}
        onClearPreview={clearPreview}
        isRing
      />
    </FollowCameraTurn>
  )
  const trimButton = (
    <SimpleTooltip title={trimTooltip} disabled={!trimDisabled}>
      <span>
        <Button
          aria-label="Trim map"
          disabled={trimDisabled}
          onClick={trimMapAction}
          size="sm"
          title={trimTooltip}
          variant={isLandscape ? 'ghost' : 'outline'}
        >
          Trim map
        </Button>
      </span>
    </SimpleTooltip>
  )

  if (!isLandscape) {
    return (
      <div className="map-tools">
        {hexMap.shape !== 'infinite' && (
          <section className="map-tools-size" aria-labelledby="map-tools-size">
            <h3 id="map-tools-size">Map size</h3>
            {sizeControls.map(({ key, ...control }) => (
              <MapSizeRow key={key} {...control} />
            ))}
            <p className="map-tools-physical">
              {formatMapPhysicalInches(physicalSize.lengthIn)} ×{' '}
              {formatMapPhysicalInches(physicalSize.widthIn)} in (
              {Math.round(physicalSize.lengthCm)} ×{' '}
              {Math.round(physicalSize.widthCm)} cm)
            </p>
            <div className="map-tools-trim">
              {trimButton}
              <span>
                {isTouchFirst && trimDisabled
                  ? trimDisabledReason
                  : hexMap.shape === 'rectangle' &&
                    `${formatMapPhysicalDimension(physicalSize.diagonalIn, physicalSize.diagonalCm)} corner to corner`}
              </span>
            </div>
          </section>
        )}
        <section aria-labelledby="map-tools-turn">
          <h3 id="map-tools-turn">Turn map</h3>
          <div className="map-tools-turn">{turnButtons}</div>
        </section>
        <section aria-labelledby="map-tools-shift">
          <h3 id="map-tools-shift">Shift all pieces</h3>
          {shiftArrows}
        </section>
      </div>
    )
  }

  return (
    <section
      id="resize-shift-panel"
      aria-label="Resize / Shift"
      className="resize-shift-panel overflow-y-auto rounded-lg border bg-card p-1 text-card-foreground shadow-lg"
    >
      <Card
        className="rounded-sm border-0"
        hidden={hexMap.shape === 'infinite'}
      >
        <CardContent className="resize-shift-size-content">
          <div className="mb-1.5 flex justify-between">
            <p className="m-0 text-muted-foreground text-sm">Map size</p>
            <p className="m-0 text-muted-foreground text-sm">
              {hexMap.shape === 'hexagon' ? 'Hexagon' : 'Rectangle'}
            </p>
          </div>
          <div className="resize-shift-size-grid grid grid-cols-[52px_82px_minmax(0,1fr)] items-center gap-x-1 gap-y-0.5">
            {sizeControls.map(({ key, ...control }) => (
              <MapSizeStepper key={key} {...control} />
            ))}
            {hexMap.shape === 'rectangle' && (
              <div className="resize-map-size-stepper resize-map-size-diagonal">
                <p className="resize-map-size-label m-0 text-sm">Diagonal</p>
                <div />
                <p className="resize-map-size-measurement m-0 text-right text-sm [overflow-wrap:anywhere]">
                  {formatMapPhysicalDimension(
                    physicalSize.diagonalIn,
                    physicalSize.diagonalCm,
                  )}
                </p>
              </div>
            )}
          </div>
          <div className="resize-shift-phone-physical-size m-0">
            {formatMapPhysicalInches(physicalSize.lengthIn)} ×{' '}
            {formatMapPhysicalInches(physicalSize.widthIn)} in (
            {Math.round(physicalSize.lengthCm)} ×{' '}
            {Math.round(physicalSize.widthCm)} cm)
          </div>
          <div className="resize-shift-trim">
            {trimButton}
            {isTouchFirst && trimDisabled && (
              <p className="resize-shift-trim-reason m-0 text-muted-foreground text-xs">
                {trimDisabledReason}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-sm border-0">
        <CardContent>
          <div className="resize-shift-heading mb-1.5 flex flex-wrap items-center justify-between gap-1">
            <p className="m-0 text-muted-foreground text-sm">
              Shift all pieces
            </p>
            <div className="resize-shift-turn flex gap-1">{turnButtons}</div>
          </div>
          <div className="resize-shift-direction-pad">{shiftArrows}</div>
        </CardContent>
      </Card>
    </section>
  )
}

import { AutocompleteField } from '@/components/ui/autocomplete'
import { Button, IconButton } from '@/components/ui/button'
import { Checkbox, ControlLabel } from '@/components/ui/checkbox'
import { TextField } from '@/components/ui/input'
import { Card } from '@/components/ui/misc'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useMemo, useState } from 'react'
import { MdRotateRight } from 'react-icons/md'
import { mapTableHexes } from '../data/fitMapToPieces'
import {
  getObjectiveMarkerNameSuggestions,
  loadObjectiveMarkerUnitNames,
} from '../data/objectiveMarkerNameSuggestions'
import { getObjectiveMarkerPlacementStatus } from '../data/objectiveMarkerPlacement'
import {
  MAX_OBJECTIVE_MARKER_NAME_LENGTH,
  type ObjectiveMarker,
  type ObjectiveMarkerContent,
  type ObjectiveMarkerDraft,
  getObjectiveMarkerDraftContent,
  getObjectiveMarkerContentError,
  getNextObjectiveMarkerRotation,
  normalizeObjectiveMarkerName,
} from '../data/objectiveMarkers'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import {
  getObjectiveMarkerExportColors,
  getObjectiveMarkerExportGeometry,
} from '../pdf-svg-shared/objectiveMarkerExport'
import useBoundStore from '../store/store'
import { useHotkeyConfig } from './useHotkeyConfig'

const EMPTY_MARKERS: ObjectiveMarker[] = []

export default function ObjectiveMarkerControls({
  marker,
  compact = false,
  onDone,
}: {
  marker?: ObjectiveMarker
  compact?: boolean
  onDone?: () => void
}) {
  const isEditing = marker !== undefined
  const hexMap = useBoundStore((state) => state.hexMap)
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const followLand = useBoundStore((state) => state.isOverlayPiecesFollowLand)
  const markers = useBoundStore(
    (state) => state.hexMap.objectiveMarkers ?? EMPTY_MARKERS,
  )
  const draft = useBoundStore((state) => state.objectiveMarkerDraft)
  const updateDraft = useBoundStore((state) => state.updateObjectiveMarkerDraft)
  const updateMarker = useBoundStore((state) => state.updateObjectiveMarker)
  const removeMarker = useBoundStore((state) => state.removeObjectiveMarker)
  const pickMarkerAsPen = useBoundStore(
    (state) => state.pickObjectiveMarkerAsPen,
  )
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const tableHexIDs = useMemo(() => mapTableHexes(hexMap), [hexMap])
  const [contentInput, setContentInput] = useState({
    source: '',
    value: '',
    error: '',
  })
  const [placementErrorState, setPlacementErrorState] = useState({
    source: '',
    value: '',
  })
  const [nameInput, setNameInput] = useState(() => ({
    source: marker?.uid ?? 'draft',
    value: marker?.name ?? draft.name ?? '',
  }))
  const [unitNameData, setUnitNameData] = useState({
    official: [] as string[],
    vc: [] as string[],
  })
  const unitNames = useMemo(
    () =>
      includeVCContent
        ? [...unitNameData.official, ...unitNameData.vc]
        : unitNameData.official,
    [includeVCContent, unitNameData],
  )
  const current: ObjectiveMarkerDraft | ObjectiveMarker = marker ?? draft
  const nameIdentity = marker?.uid ?? 'draft'
  const content = marker
    ? current.content
    : getObjectiveMarkerDraftContent(markers, draft)
  const nameSource = `${nameIdentity}:${current.name ?? ''}`
  const contentSource = `${nameSource}:${content.kind}:${content.value}`
  const contentValue =
    contentInput.source === contentSource
      ? contentInput.value
      : String(content.value)
  const contentError =
    contentInput.source === contentSource ? contentInput.error : ''
  const placementError =
    placementErrorState.source === nameSource ? placementErrorState.value : ''
  const nameValue =
    nameInput.source === nameSource ? nameInput.value : (current.name ?? '')

  const saveName = (value: string) => {
    const name = normalizeObjectiveMarkerName(value)
    const normalizedValue = name ?? ''
    const nextNameSource = `${nameIdentity}:${normalizedValue}`
    setNameInput((previous) =>
      previous.source === nextNameSource && previous.value === normalizedValue
        ? previous
        : { source: nextNameSource, value: normalizedValue },
    )
    if (name === current.name) return
    if (marker) updateMarker(marker.uid, { name })
    else updateDraft({ name })
  }

  const loadUnitNames = () => {
    void loadObjectiveMarkerUnitNames()
      .then(setUnitNameData)
      .catch(() => setUnitNameData({ official: [], vc: [] }))
  }

  const updatePlacementField = (
    updates: Pick<Partial<ObjectiveMarker>, 'size' | 'rotation'>,
  ) => {
    if (!marker) {
      updateDraft(updates as Partial<ObjectiveMarkerDraft>)
      return
    }
    const candidate = { ...marker, ...updates }
    const placement = getObjectiveMarkerPlacementStatus({
      marker: candidate,
      boardHexes,
      mapHexIDs: tableHexIDs,
      hexMap,
      markers,
      boardPieces,
      followLand,
    })
    if (placement.status === 'blocked') {
      setPlacementErrorState({
        source: nameSource,
        value: 'Every marker hex must remain on a supported space.',
      })
      return
    }
    setPlacementErrorState({ source: nameSource, value: '' })
    updateMarker(marker.uid, updates)
  }

  const saveContent = (nextContent: ObjectiveMarkerContent) => {
    const error = getObjectiveMarkerContentError(nextContent)
    if (error) {
      setContentInput({
        source: contentSource,
        value: String(nextContent.value),
        error,
      })
      return
    }
    setContentInput({
      source: contentSource,
      value: String(nextContent.value),
      error: '',
    })
    setPlacementErrorState({ source: nameSource, value: '' })
    if (marker) updateMarker(marker.uid, { content: nextContent })
    else updateDraft({ content: nextContent })
  }

  const handleContentChange = (value: string) => {
    setContentInput({ source: contentSource, value, error: '' })
    if (content.kind === 'number') {
      if (!/^\d+$/u.test(value)) {
        setContentInput({
          source: contentSource,
          value,
          error: 'Enter a whole number from 1 to 99.',
        })
        return
      }
      saveContent({ kind: 'number', value: Number(value) })
      return
    }
    saveContent({ kind: 'text', value })
  }

  const changeContentKind = (kind: ObjectiveMarkerContent['kind']) => {
    if (kind === content.kind) return
    const nextContent: ObjectiveMarkerContent =
      kind === 'number'
        ? { kind: 'number', value: 1 }
        : { kind: 'text', value: String(content.value) }
    setContentInput({
      source: contentSource,
      value: String(nextContent.value),
      error: '',
    })
    saveContent(nextContent)
  }

  const updateSimpleField = (
    updates: Pick<Partial<ObjectiveMarker>, 'style'>,
  ) => {
    setPlacementErrorState({ source: nameSource, value: '' })
    if (marker) updateMarker(marker.uid, updates)
    else updateDraft(updates as Partial<ObjectiveMarkerDraft>)
  }

  const nameSuggestions = getObjectiveMarkerNameSuggestions(
    unitNames,
    nameValue,
  )
  const previewMarker: ObjectiveMarker = marker ?? {
    uid: '__objective-marker-editor-preview__',
    anchor: { q: 0, r: 0, s: 0, altitude: 0 },
    size: current.size,
    rotation: 0,
    style: current.style,
    content,
  }

  return (
    <Card
      className={`mb-2 rounded-sm border-0${compact ? ' phone-marker-editor-fields' : ''}`}
    >
      <div className={compact ? 'phone-marker-editor-grid' : 'p-2'}>
        {compact && <ObjectiveMarkerPreview marker={previewMarker} />}
        {compact && (
          <Button
            variant="outline"
            aria-label="Done editing objective marker"
            className="phone-marker-editor-done"
            onClick={onDone}
          >
            Done
          </Button>
        )}
        {!compact && (
          <p className="m-0 mb-1.5 font-bold text-[13px]">
            {isEditing ? 'Selected Objective Marker' : 'Objective Marker'}
          </p>
        )}
        {marker && !compact && (
          <div className="mb-2 text-[11px]">
            <p className="m-0">
              Type: Objective marker · Size: {marker.size}{' '}
              {marker.size === 1 ? 'hex' : 'hexes'}
            </p>
            <p className="m-0">
              Content:{' '}
              {content.kind === 'number'
                ? `Number ${content.value}`
                : `Text ${content.value}`}
            </p>
            {marker.name && <p className="m-0">Name: {marker.name}</p>}
            <p className="m-0">
              Style: {marker.style === 'black' ? 'Black' : 'White'}
            </p>
            <p className="m-0 mt-1">
              Drag the marker to move it. Selecting a marker switches to Select
              mode.
            </p>
          </div>
        )}
        <div className="mb-2 objective-marker-size">
          <p className="m-0 mb-0.5 text-[11px]">Size</p>
          <ToggleGroup
            value={String(current.size)}
            size="sm"
            aria-label="Marker size"
            onValueChange={(value) =>
              updatePlacementField({ size: Number(value) as 1 | 2 })
            }
          >
            <ToggleGroupItem
              value="1"
              aria-label="1-hex marker"
              title={
                showHotkeyHints
                  ? `Hotkey: ${hotkeyLookup.togglePieceSize1}`
                  : undefined
              }
            >
              1 hex
            </ToggleGroupItem>
            <ToggleGroupItem
              value="2"
              aria-label="2-hex marker"
              title={
                showHotkeyHints
                  ? `Hotkey: ${hotkeyLookup.togglePieceSize2}`
                  : undefined
              }
            >
              2 hexes
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="mb-2 objective-marker-style">
          <p className="m-0 mb-0.5 text-[11px]">
            {compact ? 'Color' : 'Style'}
          </p>
          <ToggleGroup
            value={current.style}
            size="sm"
            aria-label={compact ? 'Marker color' : 'Marker style'}
            onValueChange={(value: 'black' | 'white') =>
              updateSimpleField({ style: value })
            }
          >
            <ToggleGroupItem
              value="black"
              title={
                showHotkeyHints
                  ? `Hotkey: ${hotkeyLookup.togglePenModeObjectiveMarker}`
                  : undefined
              }
            >
              Black
            </ToggleGroupItem>
            <ToggleGroupItem
              value="white"
              title={
                showHotkeyHints
                  ? `Hotkey: ${hotkeyLookup.togglePenModeObjectiveMarkerWhite}`
                  : undefined
              }
            >
              White
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="mb-2 flex w-full flex-col objective-marker-content">
          <p className="m-0 mb-0.5 text-[11px]">Content</p>
          <ToggleGroup
            value={content.kind}
            size="sm"
            aria-label="Marker content kind"
            onValueChange={(value: ObjectiveMarkerContent['kind']) =>
              changeContentKind(value)
            }
            className="mb-1.5"
          >
            <ToggleGroupItem value="number">Number</ToggleGroupItem>
            <ToggleGroupItem value="text">Text</ToggleGroupItem>
          </ToggleGroup>
          <TextField
            size="sm"
            label={
              content.kind === 'number' ? 'Number (1–99)' : 'Text (1–3 chars)'
            }
            type={content.kind}
            aria-label={
              content.kind === 'number' ? 'Marker number' : 'Marker text'
            }
            inputMode={content.kind === 'number' ? 'numeric' : 'text'}
            maxLength={content.kind === 'text' ? 3 : undefined}
            {...(content.kind === 'number' ? { min: 1, max: 99, step: 1 } : {})}
            value={contentValue}
            onChange={(event) => handleContentChange(event.target.value)}
            error={Boolean(contentError)}
            helperText={contentError || undefined}
          />
        </div>
        {!isEditing && content.kind === 'number' && (
          <div className="objective-marker-pin">
            <SimpleTooltip title="Keep this number for every marker you place, instead of counting up.">
              <ControlLabel
                control={
                  <Checkbox
                    size="sm"
                    checked={draft.pinNumber}
                    aria-label="Pin value"
                    onChange={(event) =>
                      updateDraft({ pinNumber: event.target.checked })
                    }
                  />
                }
                label={
                  <span className="inline-flex items-center gap-1">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      focusable="false"
                    >
                      <path
                        d="M16 3 21 8l-3 1-4 4v5l-2 2-2-2v-5L6 9 3 8l5-5 1 3 4 4 4-4z"
                        fill="currentColor"
                      />
                    </svg>
                    Pin value
                  </span>
                }
              />
            </SimpleTooltip>
          </div>
        )}
        <AutocompleteField
          className="objective-marker-name"
          key={nameSource}
          size="sm"
          label="Name"
          aria-label="Objective marker name"
          items={unitNames}
          filteredItems={nameSuggestions}
          value={nameValue}
          maxLength={MAX_OBJECTIVE_MARKER_NAME_LENGTH}
          onFocus={loadUnitNames}
          onBlur={() => saveName(nameValue)}
          onValueChange={(value, reason) => {
            if (reason === 'item-press') {
              setNameInput({ source: nameSource, value })
              saveName(value)
              return
            }
            if (reason === 'input-change' || reason === 'input-clear') {
              setNameInput({ source: nameSource, value })
            }
          }}
          endAdornment={
            nameValue ? (
              <IconButton
                aria-label="Clear objective marker name"
                size="sm"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setNameInput({ source: nameSource, value: '' })
                  if (marker) updateMarker(marker.uid, { name: undefined })
                  else updateDraft({ name: undefined })
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 18 }}>
                  ×
                </span>
              </IconButton>
            ) : undefined
          }
        />
        {isEditing && (!compact || marker.size === 2) && (
          <div className="my-2 objective-marker-rotation">
            <p className="m-0 mb-0.5 text-[11px]">Rotation</p>
            {compact ? (
              <Button
                variant="outline"
                aria-label="Rotate marker one step"
                onClick={() =>
                  updatePlacementField({
                    rotation: getNextObjectiveMarkerRotation(marker.rotation),
                  })
                }
              >
                <MdRotateRight aria-hidden="true" />
                {marker.rotation}
              </Button>
            ) : (
              <ToggleGroup
                value={String(marker.rotation)}
                size="sm"
                aria-label="Marker rotation"
                onValueChange={(value) =>
                  updatePlacementField({
                    rotation: Number(value) as 0 | 1 | 2 | 3 | 4 | 5,
                  })
                }
              >
                {[0, 1, 2, 3, 4, 5].map((rotation) => (
                  <ToggleGroupItem
                    key={rotation}
                    value={String(rotation)}
                    aria-label={`Rotate marker ${rotation} steps`}
                  >
                    {rotation}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </div>
        )}
        {placementError && (
          <p className="m-0 mb-1.5 text-[10px] text-destructive objective-marker-placement-error">
            {placementError}
          </p>
        )}
        {marker && !compact && (
          <div className="flex gap-1">
            <Button
              size="sm"
              onClick={() => pickMarkerAsPen(marker.uid)}
              aria-label="Use as pen"
            >
              Use as pen
            </Button>
            <Button
              size="sm"
              variant="destructive-ghost"
              onClick={() => removeMarker(marker.uid)}
              aria-label="Delete objective marker"
            >
              Delete Marker
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}

function ObjectiveMarkerPreview({ marker }: { marker: ObjectiveMarker }) {
  const geometry = getObjectiveMarkerExportGeometry(marker)
  const colors = getObjectiveMarkerExportColors(marker)
  const points = (values: { x: number; y: number }[]) =>
    values.map(({ x, y }) => `${x},${y}`).join(' ')
  const value =
    marker.content.kind === 'number'
      ? String(marker.content.value)
      : marker.content.value

  return (
    <svg
      className="phone-marker-editor-preview"
      role="img"
      aria-label={`${marker.style} ${marker.size}-hex marker, ${value}`}
      viewBox="-100 -60 200 120"
    >
      <g transform={`rotate(${geometry.rotationDegrees})`}>
        <polygon points={points(geometry.outerPoints)} fill={colors.face} />
        <polygon
          points={points(geometry.svgBorderPoints)}
          fill={colors.foreground}
        />
        <text
          x={geometry.textPosition.x}
          y={geometry.textPosition.y + geometry.textFontSize * 0.35}
          fill={colors.foreground}
          fontSize={geometry.textFontSize}
          fontFamily="Inter, Arial, Helvetica, sans-serif"
          fontWeight="bold"
          textAnchor="middle"
        >
          {value}
        </text>
      </g>
    </svg>
  )
}

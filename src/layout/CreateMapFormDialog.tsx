import { Button } from '@/components/ui/button'
import {
  Checkbox,
  ChoiceGroup,
  ControlLabel,
  Radio,
} from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { TouchHelp } from '@/components/ui/touch-help'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useSnackbar } from 'notistack'
import * as React from 'react'
import { useLocation } from 'wouter'
import { ROUTES } from '../ROUTES'
import useBoundStore from '../store/store'
import {
  DEFAULT_NEW_HEXAGON_MAP_SIZE,
  DEFAULT_NEW_RECTANGLE_MAP_LENGTH,
  DEFAULT_NEW_RECTANGLE_MAP_WIDTH,
  MAX_HEXAGON_MAP_DIMENSION,
  MAX_RECTANGLE_MAP_DIMENSION,
} from '../utils/constants'
import { genRandomMapName } from '../utils/genRandomMapName'
import {
  makeHexagonScenario,
  makeInfiniteScenario,
  makeRectangleScenario,
} from '../utils/map-gen'
import {
  getDefaultSymmetryGuideSettings,
  SYMMETRY_LAYOUTS,
  type SymmetryLayout,
} from '../data/symmetryGuide'
import type { MapPhysicalSizeInput } from '../utils/mapPhysicalSize'
import { DIALOGS } from './dialogNames'
import { InfiniteMapDiagram } from './InfiniteMapDiagram'
import { MapSizeDisplay } from './MapSizeDisplay'
import { FormSection } from './FormSection'
import { SymmetryDiagram } from './SymmetryDiagram'
import { TerrainConstraintsSection } from './TerrainConstraintsSection'
import { useTerrainSetConstraintDraft } from './useTerrainSetConstraintDraft'
import {
  MAP_AUTHOR_FIELD_NAME,
  MAP_NOTES_FIELD_NAME,
  MapAuthorNotesFields,
} from './MapAuthorNotesFields'
import { MapNameField } from './MapNameField'

const INFINITE_MAP_HELP = 'The grid expands as needed while you build.'

// One line lower, so it never runs into its neighbors on a phone
const LOWERED_MEDIUM_LABEL = <span className="relative top-5">Medium</span>

const hexagonMarks = [
  {
    value: 8,
    label: 'Small',
  },
  {
    value: 10,
    label: LOWERED_MEDIUM_LABEL,
  },
  {
    value: 14,
    label: 'Large',
  },
]
const rectangleMarks = [
  {
    value: 12,
    label: 'Small',
  },
  {
    value: 20,
    label: LOWERED_MEDIUM_LABEL,
  },
  {
    value: 25,
    label: 'Large',
  },
]

export default function CreateMapFormDialog() {
  const [, navigate] = useLocation()
  const fullScreen = useMediaQuery('(max-width:900px)')
  // Too narrow for the three shapes and the help icon on one line
  const isPhoneWidth = useMediaQuery('(max-width:480px)')
  // new map form state
  const [mapName, setMapName] = React.useState(() => genRandomMapName())
  const [mapShape, setMapShape] = React.useState<
    'infinite' | 'rectangle' | 'hexagon'
  >('infinite')
  const [mapWidth, setMapWidth] = React.useState(
    DEFAULT_NEW_RECTANGLE_MAP_WIDTH,
  )
  const [mapLength, setMapLength] = React.useState(
    DEFAULT_NEW_RECTANGLE_MAP_LENGTH,
  )
  const [mapSize, setMapSize] = React.useState(DEFAULT_NEW_HEXAGON_MAP_SIZE)
  const [symmetryLayout, setSymmetryLayout] = React.useState<
    'off' | SymmetryLayout
  >('off')
  const rememberedMapAuthor = useBoundStore(
    (state) => state.rememberedMapAuthor,
  )
  const setRememberedMapAuthor = useBoundStore(
    (state) => state.setRememberedMapAuthor,
  )
  const [mapAuthor, setMapAuthor] = React.useState(rememberedMapAuthor)
  const [mapNotes, setMapNotes] = React.useState('')
  const [rememberAuthor, setRememberAuthor] = React.useState(
    rememberedMapAuthor.length > 0,
  )
  const loadMap = useBoundStore((state) => state.loadMap)
  const prepareNewMapPenMode = useBoundStore(
    (state) => state.prepareNewMapPenMode,
  )
  // const { clear: clearUndoHistory } = useBoundStore.temporal.getState()
  const toggleIsNewMapDialogOpen = useBoundStore(
    (state) => state.toggleIsNewMapDialogOpen,
  )
  const isNewMapDialogOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.newMap
  const initialSetsUsed = React.useMemo<string[]>(() => [], [])
  const terrainDraft = useTerrainSetConstraintDraft({
    open: isNewMapDialogOpen,
    initialSetsUsed,
  })
  const changeMapNotes = useBoundStore((state) => state.changeMapNotes)
  const addMapPortraitBase64 = useBoundStore(
    (state) => state.addMapPortraitBase64,
  )
  const handleClose = () => toggleIsNewMapDialogOpen(false)
  const { enqueueSnackbar } = useSnackbar()
  React.useEffect(() => {
    if (!isNewMapDialogOpen) return
    const author = useBoundStore.getState().rememberedMapAuthor
    setMapAuthor(author)
    setMapNotes('')
    setRememberAuthor(author.length > 0)
    setSymmetryLayout('off')
  }, [isNewMapDialogOpen])
  const handleAuthorChange = (author: string) => {
    setMapAuthor(author)
    if (rememberAuthor) setRememberedMapAuthor(author)
  }
  const handleRememberAuthorChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const checked = event.target.checked
    setRememberAuthor(checked)
    setRememberedMapAuthor(checked ? mapAuthor : '')
  }
  const handleChangeMapShape = (event: React.ChangeEvent<HTMLInputElement>) => {
    const shape = event.target.value
    if (shape === 'infinite' || shape === 'rectangle' || shape === 'hexagon') {
      setMapShape(shape)
    }
  }
  const physicalSizeMap = React.useMemo<MapPhysicalSizeInput>(
    () => ({
      shape: mapShape,
      width: mapShape === 'hexagon' ? mapSize : mapWidth,
      length: mapShape === 'hexagon' ? mapSize : mapLength,
    }),
    [mapShape, mapLength, mapSize, mapWidth],
  )
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const formData = new FormData(event.currentTarget)
    // biome-ignore lint/suspicious/noExplicitAny: <form data not well understood>
    const formJson = Object.fromEntries((formData as any).entries())
    const newMapAuthor = formJson[MAP_AUTHOR_FIELD_NAME]
    const newMapNotes = formJson[MAP_NOTES_FIELD_NAME]
    const blankMap =
      mapShape === 'infinite'
        ? makeInfiniteScenario({
            mapName,
            author: newMapAuthor,
            mapNotes: newMapNotes,
          })
        : mapShape === 'rectangle'
          ? makeRectangleScenario({
              mapName,
              width: mapWidth,
              length: mapLength,
              author: newMapAuthor,
              mapNotes: newMapNotes,
            })
          : makeHexagonScenario({
              mapName,
              size: mapSize,
              author: newMapAuthor,
              mapNotes: newMapNotes,
            })
    const editedMapState = {
      ...blankMap,
      hexMap: {
        ...blankMap.hexMap,
        setsUsed: terrainDraft.draft.setsUsed,
      },
    }
    terrainDraft.commitSettings()
    loadMap(editedMapState)
    useBoundStore
      .getState()
      .setSymmetryGuide(
        getDefaultSymmetryGuideSettings(
          editedMapState.hexMap,
          symmetryLayout === 'off' ? 'halfTurn' : symmetryLayout,
          symmetryLayout !== 'off',
        ),
      )
    prepareNewMapPenMode()
    changeMapNotes(newMapNotes)
    addMapPortraitBase64('')
    // clearUndoHistory is commented above, imported
    // clearUndoHistory()
    navigate(ROUTES.heroscapeHome, { replace: true })
    enqueueSnackbar({
      message: `Created new map: ${editedMapState.hexMap.name}`,
      autoHideDuration: 5000,
    })
  }

  return (
    <Dialog
      open={isNewMapDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent
        fullScreen={fullScreen}
        fullWidth={!fullScreen}
        render={
          <form
            onSubmit={(event: React.FormEvent<HTMLFormElement>) => {
              event.preventDefault()
              handleSubmit(event)
              handleClose()
            }}
          />
        }
      >
        <DialogHeader>
          <DialogTitle>New Map</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <FormSection title="Name">
            <MapNameField value={mapName} onChange={setMapName} />
          </FormSection>
          <FormSection title="Size and shape">
            <ChoiceGroup
              label="Map Shape"
              labelId="map-shape-label"
              row={!isPhoneWidth}
            >
              {(['infinite', 'rectangle', 'hexagon'] as const).map((shape) => {
                const control = (
                  <ControlLabel
                    key={shape}
                    control={
                      <Radio
                        name="map-shape-radio-buttons-group"
                        value={shape}
                        checked={mapShape === shape}
                        onChange={handleChangeMapShape}
                      />
                    }
                    label={
                      shape === 'infinite'
                        ? 'Infinite'
                        : shape === 'rectangle'
                          ? 'Rectangle'
                          : 'Hexagon'
                    }
                    className="text-base"
                  />
                )
                return shape === 'infinite' ? (
                  <TouchHelp
                    key={shape}
                    label="Infinite"
                    text={INFINITE_MAP_HELP}
                    className={
                      isPhoneWidth
                        ? undefined
                        : 'w-auto grid-cols-[auto_2.75rem]'
                    }
                  >
                    <SimpleTooltip title={INFINITE_MAP_HELP} describeChild>
                      {control}
                    </SimpleTooltip>
                  </TouchHelp>
                ) : (
                  <React.Fragment key={shape}>{control}</React.Fragment>
                )
              })}
            </ChoiceGroup>
            <div className="flex flex-col gap-4">
              {mapShape === 'infinite' ? (
                <div className="flex w-full justify-center">
                  <InfiniteMapDiagram ariaLabel="Infinite map showing a small built area on an expanding grid" />
                </div>
              ) : (
                <>
                  <div className="w-full">
                    {mapShape === 'rectangle' ? (
                      <>
                        <div className="my-4">
                          <div>Map length: </div>
                          <Slider
                            aria-label="Map length"
                            className="pb-12"
                            min={1}
                            max={MAX_RECTANGLE_MAP_DIMENSION}
                            value={mapLength}
                            onValueChange={setMapLength}
                            step={1}
                            showValue
                            marks={rectangleMarks}
                          />
                        </div>
                        <div className="my-4">
                          <div>Map width: </div>
                          <Slider
                            aria-label="Map width"
                            className="pb-12"
                            min={1}
                            max={MAX_RECTANGLE_MAP_DIMENSION}
                            value={mapWidth}
                            onValueChange={setMapWidth}
                            step={1}
                            showValue
                            marks={rectangleMarks}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="my-4">
                        <div>Hexes per side: </div>
                        <Slider
                          aria-label="Hexes per side"
                          className="pb-12"
                          min={1}
                          max={MAX_HEXAGON_MAP_DIMENSION}
                          value={mapSize}
                          onValueChange={setMapSize}
                          step={1}
                          showValue
                          marks={hexagonMarks}
                        />
                      </div>
                    )}
                  </div>
                  <MapSizeDisplay hexMap={physicalSizeMap} showDiagram />
                </>
              )}
            </div>
          </FormSection>
          <FormSection title="Symmetry">
            <div
              role="radiogroup"
              aria-label="Symmetry"
              className="grid grid-cols-2 gap-2 md:grid-cols-3"
            >
              {[
                ['off', 'Off', 'Free building'],
                ['halfTurn', 'Half turn', '2 players'],
                ['leftRight', 'Left and right', 'Mirror, 2 players'],
                ['topBottom', 'Top and bottom', 'Mirror, 2 players'],
                ['bothMirrors', 'Both mirrors', '2 or 4 players'],
                ['thirdTurns', 'Third turns', '3 players'],
                ['sixthTurns', 'Sixth turns', '6 players'],
              ].map(([value, label, description]) => (
                <div
                  key={value}
                  className="relative flex flex-col items-center rounded border border-border pb-2 has-checked:border-primary has-checked:bg-accent/60"
                >
                  <ControlLabel
                    control={
                      <Radio
                        name="symmetry-layout"
                        size="sm"
                        value={value}
                        checked={symmetryLayout === value}
                        onChange={() => {
                          if (
                            value === 'off' ||
                            SYMMETRY_LAYOUTS.includes(value as SymmetryLayout)
                          ) {
                            setSymmetryLayout(value as 'off' | SymmetryLayout)
                          }
                        }}
                      />
                    }
                    label={
                      <span className="flex flex-col">
                        <span>{label}</span>
                        <span className="text-xs text-muted-foreground">
                          {description}
                        </span>
                      </span>
                    }
                    className="w-full items-start p-2 after:absolute after:inset-0"
                  />
                  <SymmetryDiagram layout={value as 'off' | SymmetryLayout} />
                </div>
              ))}
            </div>
          </FormSection>
          <FormSection title="Author and notes">
            <MapAuthorNotesFields
              authorName={mapAuthor}
              onAuthorNameChange={handleAuthorChange}
              mapNotes={mapNotes}
              onMapNotesChange={setMapNotes}
              authorControl={
                <ControlLabel
                  control={
                    <Checkbox
                      checked={rememberAuthor}
                      onChange={handleRememberAuthorChange}
                    />
                  }
                  label="Remember my name for new maps"
                  className="text-base"
                />
              }
            />
          </FormSection>
          <TerrainConstraintsSection
            draft={terrainDraft.draft}
            onSetsUsedChange={terrainDraft.setSetsUsed}
            onSourceChange={terrainDraft.setSource}
            onIncludeVCContentChange={terrainDraft.setIncludeVCContent}
            onInventoryFileChange={terrainDraft.setInventoryFile}
          />
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="submit">Create</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

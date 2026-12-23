import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/input'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useMediaQuery } from '../hooks/useMediaQuery'
import * as React from 'react'
import { useSnackbar } from 'notistack'
import { getContentBounds } from '../data/contentBounds'
import useBoundStore from '../store/store'
import { clearMapShareUrlParams } from '../utils/mapShareUrl'
import {
  MAP_AUTHOR_FIELD_NAME,
  MAP_NOTES_FIELD_NAME,
  MapAuthorNotesFields,
} from './MapAuthorNotesFields'
import { InputSetsUsedCard } from './InputSetsUsedCard'
import { DIALOGS } from './dialogNames'
import { MapSizeDisplay } from './MapSizeDisplay'
import { useConvertMapShape } from '../hooks/useConvertMapShape'

import SetsToBuildMapDialog from '../inventory/SetsToBuildMapDialog'
import { useTerrainSetConstraintDraft } from './useTerrainSetConstraintDraft'

export default function EditMapFormDialog() {
  const [showSets, setShowSets] = React.useState(false)
  const fullScreen = useMediaQuery('(max-width:900px)')
  const mapName = useBoundStore((state) => state.hexMap.name)
  const changeSetsUsed = useBoundStore((state) => state.changeSetsUsed)
  const syncTerrainConstraintPenMode = useBoundStore(
    (state) => state.syncTerrainConstraintPenMode,
  )

  const changeMapName = useBoundStore((state) => state.changeMapName)
  const authorName = useBoundStore((state) => state.hexMap.author)
  const changeAuthorName = useBoundStore((state) => state.changeAuthorName)
  const hexMap = useBoundStore((state) => state.hexMap)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const changeMapNotes = useBoundStore((state) => state.changeMapNotes)
  const mapNotes = hexMap?.mapNotes ?? ''
  const mapPortraitBase64 = hexMap?.mapPortraitBase64 ?? ''
  const openCropMapPortraitDialog = useBoundStore(
    (state) => state.openCropMapPortraitDialog,
  )
  const toggleIsEditMapDialogOpen = useBoundStore(
    (state) => state.toggleIsEditMapDialogOpen,
  )
  const currentDialog = useBoundStore((state) => state.currentDialog)
  const cropDialogReturnToEditMap = useBoundStore(
    (state) => state.cropDialogReturnToEditMap,
  )
  const isEditMapDialogOpen = currentDialog === DIALOGS.editMap
  const terrainDraft = useTerrainSetConstraintDraft({
    open:
      isEditMapDialogOpen ||
      (currentDialog === DIALOGS.cropMapPortrait && cropDialogReturnToEditMap),
    initialSetsUsed: hexMap.setsUsed ?? [],
  })
  const handleClose = () => toggleIsEditMapDialogOpen(false)
  const { enqueueSnackbar } = useSnackbar()
  const convertMap = useConvertMapShape()
  const contentBounds = React.useMemo(
    () => getContentBounds(boardPieces, hexMap.objectiveMarkers),
    [boardPieces, hexMap.objectiveMarkers],
  )
  const builtArea = contentBounds.empty
    ? undefined
    : {
        width: contentBounds.rectangle.width,
        length: contentBounds.rectangle.length,
      }
  const [newName, setNewName] = React.useState(mapName)
  const [newAuthor, setNewAuthor] = React.useState(authorName)
  const [newNotes, setNewNotes] = React.useState(mapNotes)
  const handleSubmitEditMapForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    // biome-ignore lint/suspicious/noExplicitAny: <form data not well understood>
    const formJson = Object.fromEntries((formData as any).entries())
    const newMapName = formJson.newMapName
    const newAuthorName = formJson[MAP_AUTHOR_FIELD_NAME]
    const newMapNotes = formJson[MAP_NOTES_FIELD_NAME]
    terrainDraft.commitSettings()
    changeMapName(newMapName)
    changeAuthorName(newAuthorName)
    changeMapNotes(newMapNotes)
    changeSetsUsed(terrainDraft.draft.setsUsed)
    syncTerrainConstraintPenMode()
    clearMapShareUrlParams()
    enqueueSnackbar({
      message: 'Updated Map',
      variant: 'success',
    })
    handleClose()
  }

  const previousDialog = React.useRef(currentDialog)
  React.useEffect(() => {
    if (
      isEditMapDialogOpen &&
      previousDialog.current !== DIALOGS.cropMapPortrait
    ) {
      setNewName(mapName)
      setNewAuthor(authorName)
      setNewNotes(mapNotes)
    }
    previousDialog.current = currentDialog
  }, [currentDialog, isEditMapDialogOpen, mapName, authorName, mapNotes])

  return (
    <Dialog
      open={isEditMapDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent
        fullScreen={fullScreen}
        fullWidth={!fullScreen}
        render={<form onSubmit={handleSubmitEditMapForm} />}
      >
        <DialogHeader>
          <DialogTitle>Edit Map</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="px-1 py-4">
            <TextField
              id="newMapName"
              name="newMapName"
              // biome-ignore lint/a11y/noAutofocus: the dialog opens to edit the name
              autoFocus
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              label="Map Title"
              type="text"
            />
          </div>
          <div className="px-1 pb-2">
            <MapSizeDisplay
              hexMap={hexMap}
              hint={
                hexMap.shape === 'infinite'
                  ? undefined
                  : 'Change the map size in Resize / Shift.'
              }
              showDiagram
              builtArea={builtArea}
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span>
                Shape:{' '}
                {hexMap.shape === 'infinite'
                  ? 'Infinite'
                  : hexMap.shape === 'hexagon'
                    ? 'Hexagon'
                    : 'Rectangle'}
              </span>
              {hexMap.shape === 'infinite' ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => convertMap('rectangle')}
                  >
                    Convert to rectangle map
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => convertMap('hexagon')}
                  >
                    Convert to hexagon map
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap justify-end gap-2">
                  <SimpleTooltip
                    describeChild
                    title="Changes only the empty table under your map. Pieces stay where they are."
                  >
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        convertMap(
                          hexMap.shape === 'hexagon' ? 'rectangle' : 'hexagon',
                        )
                      }
                    >
                      {hexMap.shape === 'hexagon'
                        ? 'Convert to rectangle map'
                        : 'Convert to hexagon map'}
                    </Button>
                  </SimpleTooltip>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => convertMap('infinite')}
                  >
                    Convert to infinite
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* TERRAIN SETS */}
          <InputSetsUsedCard
            draft={terrainDraft.draft}
            onSetsUsedChange={terrainDraft.setSetsUsed}
            onSourceChange={terrainDraft.setSource}
            onIncludeVCContentChange={terrainDraft.setIncludeVCContent}
            onInventoryFileChange={terrainDraft.setInventoryFile}
          />
          <Button type="button" onClick={() => setShowSets(true)}>
            Sets to build this map
          </Button>
          {showSets && (
            <SetsToBuildMapDialog onClose={() => setShowSets(false)} />
          )}

          <MapAuthorNotesFields
            authorName={newAuthor}
            onAuthorNameChange={setNewAuthor}
            mapNotes={newNotes}
            onMapNotesChange={setNewNotes}
          />
          <div className="flex items-center gap-4 py-2">
            {mapPortraitBase64 ? (
              <img
                src={mapPortraitBase64}
                alt="Current map portrait"
                style={{ maxWidth: 160, maxHeight: 100, objectFit: 'contain' }}
              />
            ) : (
              <div className="text-muted-foreground">No map picture</div>
            )}
            <Button onClick={() => openCropMapPortraitDialog(true)}>
              Crop or replace picture
            </Button>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="submit">Submit</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

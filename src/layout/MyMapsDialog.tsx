import { Button, IconButton } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/input'
import { useSnackbar } from 'notistack'
import * as React from 'react'
import {
  MdContentCopy,
  MdDeleteOutline,
  MdDriveFileRenameOutline,
  MdWarningAmber,
} from 'react-icons/md'
import { useLocation } from 'wouter'
import { ROUTES } from '../ROUTES'
import { buildupJsonFileMap } from '../data/buildupMap'
import { useMediaQuery } from '../hooks/useMediaQuery'
import type { MapStorageResult } from '../local-storage/mapStorage'
import {
  type MyMapSummary,
  copyMyMap,
  deleteMyMap,
  listMyMaps,
  readMyMap,
  renameMyMap,
} from '../local-storage/myMaps'
import useBoundStore, { flushMapAutosave } from '../store/store'
import {
  MAP_STORAGE_RISK_TEXT,
  currentMapStorageRisk,
} from '../utils/mapStorageRisk'
import { warnAboutLoadedMap } from '../utils/warnAboutLoadedMap'
import { DIALOGS } from './dialogNames'

/** Short, to fit one line on a phone: the time this year, else the year. */
const formatDate = (time: number) => {
  const date = new Date(time)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === new Date().getFullYear()
      ? { hour: 'numeric', minute: '2-digit' }
      : { year: 'numeric' }),
  })
}

export default function MyMapsDialog() {
  const isOpen = useBoundStore((s) => s.currentDialog) === DIALOGS.myMaps
  const toggleCurrentDialog = useBoundStore((s) => s.toggleCurrentDialog)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) toggleCurrentDialog('')
      }}
    >
      {isOpen && <MyMapsContent onClose={() => toggleCurrentDialog('')} />}
    </Dialog>
  )
}

function MyMapsContent({ onClose }: { onClose: () => void }) {
  const fullScreen = useMediaQuery('(max-width:599px)')
  const openMapID = useBoundStore((s) => s.hexMap.id)
  const loadMap = useBoundStore((s) => s.loadMap)
  const changeMapName = useBoundStore((s) => s.changeMapName)
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const [, navigate] = useLocation()
  const [maps, setMaps] = React.useState<MyMapSummary[]>([])
  const [error, setError] = React.useState('')
  const risk = currentMapStorageRisk()

  const refresh = React.useCallback(() => setMaps(listMyMaps()), [])
  React.useEffect(() => {
    flushMapAutosave()
    refresh()
  }, [refresh])

  const finish = (result: MapStorageResult, failure: string) => {
    setError(
      result.ok
        ? ''
        : result.quota
          ? `${failure} Storage is full. Delete maps you no longer need.`
          : failure,
    )
    refresh()
  }

  const openMap = (id: string) => {
    flushMapAutosave()
    const stored = readMyMap(id)
    if (!stored) {
      setError('This map could not be opened.')
      refresh()
      return
    }
    const map = buildupJsonFileMap(
      stored.map.boardPieces,
      stored.map.hexMap,
      stored.droppedPieces,
      stored.map.savedSelections,
    )
    // The other map stays in the list, so Undo doesn't have to lead back to it.
    const temporal = useBoundStore.temporal.getState()
    temporal.pause()
    loadMap(map)
    temporal.clear()
    temporal.resume()
    navigate(ROUTES.heroscapeHome, { replace: true })
    onClose()
    enqueueSnackbar({
      message: `Opened map: ${map.hexMap.name}`,
      variant: 'success',
    })
    warnAboutLoadedMap(enqueueSnackbar, map, closeSnackbar)
  }

  const rename = (id: string, name: string) => {
    if (id === openMapID) {
      changeMapName(name)
      flushMapAutosave()
      refresh()
      return
    }
    finish(renameMyMap(id, name), 'The map could not be renamed.')
  }

  return (
    <DialogContent fullScreen={fullScreen} fullWidth showCloseButton>
      <DialogHeader>
        <DialogTitle>My maps</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <DialogDescription className="mb-3">
          Maps you make or change are kept here, in this browser on this device.
          {!risk && ' Download a map file for a backup.'}
        </DialogDescription>
        {risk && (
          <div
            role="note"
            className="mb-3 flex items-start gap-2 rounded-md border border-warning p-3 text-sm"
          >
            <MdWarningAmber
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-warning"
            />
            <div className="flex-1">
              {MAP_STORAGE_RISK_TEXT[risk]} Download the ones you want to keep.
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="mb-3 text-destructive text-sm">
            {error}
          </p>
        )}
        {maps.length === 0 ? (
          <p className="py-6 text-center text-muted-foreground">
            No maps yet. Place a piece and your map will be kept here.
          </p>
        ) : (
          <ul
            aria-label="My maps"
            className="m-0 list-none divide-y divide-border p-0"
          >
            {maps.map((map) => (
              <MapRow
                key={map.id}
                map={map}
                isOpenMap={map.id === openMapID}
                onOpen={() => openMap(map.id)}
                onRename={(name) => rename(map.id, name)}
                onCopy={() =>
                  finish(copyMyMap(map.id), 'The map could not be copied.')
                }
                onDelete={() => {
                  deleteMyMap(map.id)
                  setError('')
                  refresh()
                }}
              />
            ))}
          </ul>
        )}
      </DialogBody>
    </DialogContent>
  )
}

function MapRow({
  map,
  isOpenMap,
  onOpen,
  onRename,
  onCopy,
  onDelete,
}: {
  map: MyMapSummary
  isOpenMap: boolean
  onOpen: () => void
  onRename: (name: string) => void
  onCopy: () => void
  onDelete: () => void
}) {
  const [mode, setMode] = React.useState<'view' | 'rename' | 'delete'>('view')
  const [name, setName] = React.useState(map.name)

  if (mode === 'rename') {
    return (
      <li className="py-2">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = name.trim()
            if (trimmed && trimmed !== map.name) onRename(trimmed)
            setMode('view')
          }}
        >
          <div className="min-w-48 flex-1">
            <TextField
              autoFocus
              label="Map name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <Button onClick={() => setMode('view')}>Cancel</Button>
          <Button type="submit" variant="default" disabled={!name.trim()}>
            Save
          </Button>
        </form>
      </li>
    )
  }

  if (mode === 'delete') {
    return (
      <li className="flex flex-wrap items-center gap-2 py-2">
        <span className="min-w-48 flex-1 break-words">
          Delete {map.name}? This can't be undone.
        </span>
        <span className="ml-auto flex gap-2">
          <Button onClick={() => setMode('view')}>Cancel</Button>
          <Button variant="destructive" onClick={onDelete}>
            Delete
          </Button>
        </span>
      </li>
    )
  }

  const pieces = `${map.pieceCount} ${map.pieceCount === 1 ? 'piece' : 'pieces'}`
  return (
    <li className="flex items-center gap-1 py-1">
      <button
        type="button"
        disabled={isOpenMap}
        onClick={onOpen}
        aria-label={isOpenMap ? `${map.name}, open now` : `Open ${map.name}`}
        className="min-h-12 min-w-0 flex-1 cursor-pointer rounded-md border-0 bg-transparent px-2 py-1 text-left text-foreground enabled:hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:cursor-default"
      >
        <span className="block truncate font-medium">{map.name}</span>
        <span className="block text-muted-foreground text-sm">
          {isOpenMap ? (
            <span className="font-medium text-primary">Open now</span>
          ) : (
            formatDate(map.savedAt)
          )}
          {` · ${pieces}`}
        </span>
      </button>
      <IconButton
        aria-label={`Rename ${map.name}`}
        title="Rename"
        onClick={() => {
          setName(map.name)
          setMode('rename')
        }}
      >
        <MdDriveFileRenameOutline />
      </IconButton>
      <IconButton
        aria-label={`Copy ${map.name}`}
        title="Make a copy"
        onClick={onCopy}
      >
        <MdContentCopy />
      </IconButton>
      <IconButton
        aria-label={`Delete ${map.name}`}
        title={isOpenMap ? 'Open another map to delete this one' : 'Delete'}
        disabled={isOpenMap}
        onClick={() => setMode('delete')}
      >
        <MdDeleteOutline />
      </IconButton>
    </li>
  )
}

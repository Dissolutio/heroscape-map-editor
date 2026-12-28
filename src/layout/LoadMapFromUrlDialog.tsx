import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/input'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { useSnackbar } from 'notistack'
import * as React from 'react'
import { useLocation } from 'wouter'
import { ROUTES } from '../ROUTES'
import { buildupJsonFileMap } from '../data/buildupMap'
import { parseMapDataArrayFromCrushed } from '../data/jsonCrush'
import { withOwnMapID } from '../local-storage/myMaps'
import useBoundStore, { flushMapAutosave } from '../store/store'
import { genRandomMapName } from '../utils/genRandomMapName'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'
import {
  getViewModeFromQueryParam,
  parseMapShareUrlParams,
} from '../utils/mapShareUrl'
import { warnAboutLoadedMap } from '../utils/warnAboutLoadedMap'
import { DIALOGS } from './dialogNames'

export default function LoadMapFromUrlDialog() {
  const fullScreen = useMediaQuery('(max-width:900px)')
  const touch = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const [, navigate] = useLocation()
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const [pastedUrl, setPastedUrl] = React.useState('')
  const [errorMessage, setErrorMessage] = React.useState('')

  const loadMap = useBoundStore((state) => state.loadMap)
  const toggleIs2DOpen = useBoundStore((state) => state.toggleIs2DOpen)
  const toggleIsPdfOpen = useBoundStore((state) => state.toggleIsPdfOpen)
  const setCameraMode = useBoundStore((state) => state.setCameraMode)
  const toggleCurrentDialog = useBoundStore(
    (state) => state.toggleCurrentDialog,
  )
  const isDialogOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.loadFromUrl

  const handleClose = () => {
    toggleCurrentDialog('')
    setPastedUrl('')
    setErrorMessage('')
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const { m, v } = parseMapShareUrlParams(pastedUrl)
    if (!m) {
      setErrorMessage(
        'Could not find map data ("m" parameter) in that URL. Paste a full Hexoscape share link.',
      )
      return
    }
    try {
      const { hexMap, boardPiecesEncodedArr } = parseMapDataArrayFromCrushed(m)
      const normalizedPieces = normalizeBoardPiecesWithDropped(
        boardPiecesEncodedArr,
      )
      const jsonMap = buildupJsonFileMap(
        normalizedPieces.boardPieces,
        hexMap,
        normalizedPieces.droppedPieces,
      )
      if (!jsonMap.hexMap.name) {
        jsonMap.hexMap.name = genRandomMapName()
      }
      flushMapAutosave()
      loadMap(withOwnMapID(jsonMap, 'link'), { holdAutosave: true })
      const viewMode = getViewModeFromQueryParam(v)
      toggleIsPdfOpen(viewMode === 'pdf')
      toggleIs2DOpen(false)
      if (viewMode === '2d') setCameraMode('birdsEye')
      navigate(ROUTES.heroscapeHome, { replace: true })
      enqueueSnackbar({
        message: `Loaded map from URL: ${jsonMap.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, jsonMap, closeSnackbar)
      handleClose()
      // biome-ignore lint/suspicious/noExplicitAny: <error could be anything>
    } catch (error: any) {
      setErrorMessage(error?.message ?? String(error))
    }
  }

  return (
    <Dialog
      open={isDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent
        fullScreen={fullScreen}
        fullWidth={!fullScreen}
        render={<form onSubmit={handleSubmit} />}
      >
        <DialogHeader>
          <DialogTitle>Load Map from URL</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription className="mb-4 text-base">
            Paste a Hexoscape share link — from the website or the desktop app —
            to load that map.
          </DialogDescription>
          <TextField
            // biome-ignore lint/a11y/noAutofocus: the dialog exists to take this input
            autoFocus={!touch}
            required
            multiline
            rows={3}
            label="Hexoscape Map URL"
            value={pastedUrl}
            onChange={(event) => {
              setPastedUrl(event.target.value)
              setErrorMessage('')
            }}
            error={!!errorMessage}
            helperText={errorMessage || ' '}
          />
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="default">
            Load Map
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { type ChangeEvent, useRef, useEffect } from 'react'
import { type SnackbarAction, type SnackbarKey, useSnackbar } from 'notistack'
import { useLocation } from 'wouter'
import { ROUTES } from '../ROUTES'
import { buildupJsonFileMap, loadVirtualscapeFile } from '../data/buildupMap'
import useBoundStore from '../store/store'
import type { MapFileState } from '../types'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'
import { warnAboutLoadedMap } from '../utils/warnAboutLoadedMap'
import { Button } from '@/components/ui/button'

export const uploadElementID = 'upload'
export const jsonUploadElementID = 'jsonupload'
export const virtualScapeUploadElementID = 'vsupload'
export const pdfUploadElementID = 'pdfupload'

export const LoadFileHiddenInputs = () => {
  const loadMap = useBoundStore((state) => state.loadMap)
  const [, navigate] = useLocation()
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const pdfImport = useRef(0)
  const closeSnackbarIDAction: SnackbarAction = (snackbarId: SnackbarKey) => (
    <>
      <Button
        variant="plain"
        onClick={() => {
          closeSnackbar(snackbarId)
        }}
      >
        Dismiss
      </Button>
    </>
  )
  const readGzipFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event?.target?.files?.[0]
    if (!file) {
      return
    }
    ++pdfImport.current
    try {
      const data = await readGzipMapFile(file)
      const normalizedPieces = normalizeBoardPiecesWithDropped(data.boardPieces)
      const jsonMap = buildupJsonFileMap(
        normalizedPieces.boardPieces,
        data.hexMap,
        normalizedPieces.droppedPieces,
        data.savedSelections,
      )
      if (!jsonMap.hexMap.name) {
        jsonMap.hexMap.name = file.name
      }
      loadMap(jsonMap)
      enqueueSnackbar({
        message: `Loaded map: ${jsonMap.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, jsonMap)
      navigate(ROUTES.heroscapeHome)
      // clear() // clear undo history, initial load should not be undoable
    } catch (error: unknown) {
      const errorMessage =
        typeof error === 'object' && error !== null && 'message' in error
          ? (error as { message?: string }).message
          : String(error)
      enqueueSnackbar({
        message: `Error loading json map: ${errorMessage}`,
        variant: 'error',
        action: closeSnackbarIDAction,
      })
      console.error(error)
    }
    event.target.value = '' // Reset the input value, otherwise choosing same file again will do nothing
  }

  const readJsonFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event?.target?.files?.[0]
    if (!file) {
      return
    }
    ++pdfImport.current
    try {
      const data = await new Response(file).json()
      const normalizedPieces = normalizeBoardPiecesWithDropped(data.boardPieces)
      const jsonMap = buildupJsonFileMap(
        normalizedPieces.boardPieces,
        data.hexMap,
        normalizedPieces.droppedPieces,
        data.savedSelections,
      )
      if (!jsonMap.hexMap.name) {
        jsonMap.hexMap.name = file.name
      }
      loadMap(jsonMap)
      enqueueSnackbar({
        message: `Loaded map: ${jsonMap.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, jsonMap)
      navigate(ROUTES.heroscapeHome)
      // clear() // clear undo history, initial load should not be undoable
    } catch (error: unknown) {
      const errorMessage =
        typeof error === 'object' && error !== null && 'message' in error
          ? (error as { message?: string }).message
          : String(error)
      enqueueSnackbar({
        message: `Error loading json map: ${errorMessage}`,
        variant: 'error',
        action: closeSnackbarIDAction,
      })
      console.error(error)
    }
    event.target.value = '' // Reset the input value, otherwise choosing same file again will do nothing
  }
  const readVSFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event?.target?.files?.[0]
    if (!file) {
      return
    }

    ++pdfImport.current
    try {
      const importResult = await loadVirtualscapeFile(file)
      if (!importResult.ok) {
        const { virtualscapeMap: vsMap } = importResult
        const action: SnackbarAction = (snackbarId) => (
          <>
            <Button
              type="button"
              onClick={() => {
                closeSnackbar(snackbarId)
              }}
            >
              Dismiss
            </Button>
          </>
        )

        enqueueSnackbar({
          message: `Sorry, this virtualscape map file is versioned ${vsMap.version}, and cannot be loaded into Hexoscape. You can try loading the map into the latest version of Virtualscape, and re-exporting it (which will update the file format)`,
          variant: 'error',
          autoHideDuration: null,
          hideIconVariant: true,
          action,
        })
        return
      }
      const { loadedMap } = importResult
      loadMap(loadedMap)
      enqueueSnackbar({
        message: `Loaded map: ${loadedMap.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, loadedMap)
      navigate(ROUTES.heroscapeHome)
    } catch (error: unknown) {
      const errorMessage =
        typeof error === 'object' && error !== null && 'message' in error
          ? (error as { message?: string }).message
          : String(error)
      enqueueSnackbar({
        message: `Error loading virtualscape map: ${errorMessage}`,
        variant: 'error',
        action: closeSnackbarIDAction,
      })
      console.error(error)
    }
    event.target.value = '' // Reset the input value, otherwise choosing same file again will do nothing
  }

  const importPdfFile = async (file: File) => {
    const attempt = ++pdfImport.current
    try {
      const { loadVirtualscapePdf } = await import(
        '../pdf-import/loadVirtualscapePdf'
      )
      const { loadedMap, ambiguous, unexplained, droppedStartOverlays } =
        await loadVirtualscapePdf(file)
      if (attempt !== pdfImport.current) return
      loadMap(loadedMap)
      enqueueSnackbar({
        message: `Loaded map: ${loadedMap.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, loadedMap)
      if (ambiguous || unexplained || droppedStartOverlays) {
        const details = [
          ambiguous
            ? `${ambiguous} piece placements were inferred from the print.`
            : '',
          unexplained
            ? `${unexplained} drawing shapes could not be identified.`
            : '',
          droppedStartOverlays
            ? `${droppedStartOverlays} overlapping Start-page overlays were dropped.`
            : '',
        ]
          .filter(Boolean)
          .join(' ')
        enqueueSnackbar({
          message: `Review the recovered PDF map. ${details}`,
          variant: 'warning',
          action: closeSnackbarIDAction,
        })
      }
      navigate(ROUTES.heroscapeHome)
    } catch (error) {
      if (attempt !== pdfImport.current) return
      enqueueSnackbar({
        message: `Could not load PDF map. ${error instanceof Error ? error.message : String(error)}`,
        variant: 'error',
        action: closeSnackbarIDAction,
      })
    }
  }

  const readPdfFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void importPdfFile(file)
  }

  useEffect(() => {
    const isPdf = (file: File) =>
      /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
    const dragOver = (event: DragEvent) => {
      if (
        !event.dataTransfer ||
        !Array.from(event.dataTransfer.items).some(
          (item) =>
            item.kind === 'file' &&
            (item.type === 'application/pdf' || !item.type),
        )
      )
        return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
    const drop = (event: DragEvent) => {
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (!files.some(isPdf)) return
      event.preventDefault()
      if (files.length !== 1) {
        enqueueSnackbar({
          message: 'Drop one PDF map at a time.',
          variant: 'warning',
        })
        return
      }
      void importPdfFile(files[0])
    }
    window.addEventListener('dragover', dragOver)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', dragOver)
      window.removeEventListener('drop', drop)
    }
  })

  return (
    <>
      <input
        id={uploadElementID}
        type="file"
        style={hiddenStyle}
        accept=".gz"
        onChange={readGzipFile}
      />
      <input
        id={jsonUploadElementID}
        type="file"
        style={hiddenStyle}
        accept=".json"
        onChange={readJsonFile}
      />
      <input
        id={virtualScapeUploadElementID}
        type="file"
        style={hiddenStyle}
        accept=".hsc"
        onChange={readVSFile}
      />
      <input
        id={pdfUploadElementID}
        type="file"
        style={hiddenStyle}
        accept=".pdf,application/pdf"
        onChange={readPdfFile}
      />
    </>
  )
}

const hiddenStyle = {
  clip: 'rect(0 0 0 0)',
  clipPath: 'inset(50%)',
  height: '1',
  overflow: 'hidden',
  position: 'absolute' as const,
  bottom: '0',
  left: '0',
  whiteSpace: 'nowrap',
  width: '1',
}

function readGzipMapFile(file: File): Promise<MapFileState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = async () => {
      const arrayBuffer = reader.result
      try {
        const compressedBlob = new Blob([arrayBuffer ?? ''])
        const decompressedStream = compressedBlob
          .stream()
          .pipeThrough(new DecompressionStream('gzip'))
        const decompressedData = await new Response(decompressedStream).text()
        const data = JSON.parse(decompressedData)
        resolve(data)
      } catch (error) {
        console.error(error)
      }
    }
    reader.onerror = () => {
      reject(reader.error)
    }
    reader.readAsArrayBuffer(file)
  })
}

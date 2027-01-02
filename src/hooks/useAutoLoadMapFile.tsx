import { Button, IconButton } from '@/components/ui/button'
import { type SnackbarKey, useSnackbar } from 'notistack'
import { useEffect, useRef } from 'react'
import { MdClose } from 'react-icons/md'
import { useLocation, useSearch } from 'wouter'
import { ROUTES } from '../ROUTES'
import { buildupJsonFileMap } from '../data/buildupMap'
import { parseMapDataArrayFromCrushed } from '../data/jsonCrush'
import { readMapFromLocalStorage } from '../local-storage/get-local-item'
import { LS_KEYS } from '../local-storage/keys'
import { keepInMyMaps } from '../local-storage/mapAutosave'
import { findMyMapFromLink, withOwnMapID } from '../local-storage/myMaps'
import { safeRemove } from '../local-storage/safeStorage'
import useBoundStore from '../store/store'
import { genRandomMapName } from '../utils/genRandomMapName'
import { normalizeBoardPiecesWithDropped } from '../utils/map-utils'
import { notifyMustRead } from '../utils/notifyMustRead'
import {
  getMapShareUrlParams,
  getViewModeFromQueryParam,
  isKeepShareUrl,
} from '../utils/mapShareUrl'
import { warnAboutLoadedMap } from '../utils/warnAboutLoadedMap'

const useAutoLoadMapFile = () => {
  const loadMap = useBoundStore((s) => s.loadMap)
  const toggleIsPdfOpen = useBoundStore((s) => s.toggleIsPdfOpen)
  const setCameraMode = useBoundStore((s) => s.setCameraMode)
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const searchString = useSearch()
  const initialized = useRef(false)

  const [, navigate] = useLocation()

  const applyViewModeFromQuery = (viewModeParam: string | null) => {
    const viewMode = getViewModeFromQueryParam(viewModeParam)
    if (viewMode === 'pdf') {
      toggleIsPdfOpen(true)
      return
    }

    if (viewMode === '2d') {
      setCameraMode('birdsEye')
      return
    }

    toggleIsPdfOpen(false)
  }

  // USE EFFECT: automatically load up map from URL, OR from file
  // biome-ignore lint/correctness/useExhaustiveDependencies: only run on-load
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    // Map might be loaded from local storage already
    const { m: urlMapString, v: viewModeParam } =
      getMapShareUrlParams(searchString)
    applyViewModeFromQuery(viewModeParam)
    safeRemove('hotkeyConfig')
    safeRemove('terrainConstraintState')
    safeRemove('lastMapCache')
    const localMap = readMapFromLocalStorage(LS_KEYS.lastMap)
    const localMapState = localMap
      ? buildupJsonFileMap(
          localMap.map.boardPieces,
          localMap.map.hexMap,
          localMap.droppedPieces,
          localMap.map.savedSelections,
        )
      : undefined
    const loadMapWithoutUndo = (
      mapState: ReturnType<typeof buildupJsonFileMap>,
      holdAutosave = true,
    ) => {
      const temporal = useBoundStore.temporal.getState()
      temporal.pause()
      loadMap(mapState, { holdAutosave })
      temporal.clear()
      temporal.resume()
    }
    // If url map, load it and offer to load last local storage
    if (urlMapString) {
      try {
        const { hexMap, boardPiecesEncodedArr } =
          parseMapDataArrayFromCrushed(urlMapString)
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
        if (isKeepShareUrl(searchString)) {
          // Scanned from a QR code: no need to ask, it goes into My maps.
          const kept = findMyMapFromLink(jsonMap)
          const map = kept
            ? buildupJsonFileMap(
                kept.map.boardPieces,
                kept.map.hexMap,
                kept.droppedPieces,
                kept.map.savedSelections,
              )
            : withOwnMapID(jsonMap, 'link')
          loadMapWithoutUndo(map, false)
          const result = kept ? { ok: true } : keepInMyMaps(map)
          // A reload opens the map as it is by then, not the link again
          navigate(ROUTES.heroscapeHome, { replace: true })
          if (result.ok) {
            enqueueSnackbar({
              message: kept
                ? `Already in My maps: ${map.hexMap.name}`
                : `Saved in My maps: ${map.hexMap.name}`,
              variant: 'success',
            })
          } else {
            notifyMustRead(
              enqueueSnackbar,
              'This map could not be saved in My maps. Download it to keep a copy.',
              'warning',
              'map-save-error',
            )
          }
          warnAboutLoadedMap(enqueueSnackbar, map, closeSnackbar)
          return
        }
        // Skip the snackbar notification for DEV env
        if (!import.meta.env.DEV) {
          const action = (snackbarId: SnackbarKey) => (
            <>
              {localMapState ? (
                <Button
                  variant="info"
                  onClick={() => {
                    // load last map instead, close original snackbar, open a new one, remove map from URL bar
                    loadMapWithoutUndo(localMapState, false)
                    warnAboutLoadedMap(
                      enqueueSnackbar,
                      localMapState,
                      closeSnackbar,
                    )
                    closeSnackbar(snackbarId)
                    enqueueSnackbar({
                      message: `Loaded last map instead: ${localMapState.hexMap.name}`,
                      variant: 'success',
                    })
                    navigate(ROUTES.heroscapeHome, { replace: true })
                  }}
                >
                  Load last map instead
                </Button>
              ) : null}
              <IconButton
                className="text-warning"
                title="Dismiss notification"
                aria-label="Dismiss notification"
                onClick={() => {
                  closeSnackbar(snackbarId)
                }}
              >
                <MdClose />
              </IconButton>
            </>
          )

          enqueueSnackbar({
            message: `Loaded map from URL: ${jsonMap.hexMap.name}.`,
            variant: 'success',
            action,
            autoHideDuration: null,
          })
        }
        loadMapWithoutUndo(withOwnMapID(jsonMap, 'link'))
        warnAboutLoadedMap(enqueueSnackbar, jsonMap, closeSnackbar)
        return

        // biome-ignore lint/suspicious/noExplicitAny: <error could be anything>
      } catch (error: any) {
        notifyMustRead(
          enqueueSnackbar,
          `Error loading map from URL: ${error?.message ?? error}`,
          'error',
          'map-load-error',
        )
        console.error('🚀 ~ React.useEffect ~ error:', error)
        return
      }
    } else if (localMapState) {
      loadMapWithoutUndo(localMapState)
      enqueueSnackbar({
        message: `Loaded last map: ${localMapState.hexMap.name}`,
        variant: 'success',
      })
      warnAboutLoadedMap(enqueueSnackbar, localMapState, closeSnackbar)
    } else {
      // No url and no prev state? auto load a file

      // AUTO VSCAPE
      // const fileName = '/ladders.hsc'
      // fetch(fileName)
      //   .then((response) => {
      //     return response.arrayBuffer()
      //   })
      //   .then((arrayBuffer) => {
      //     const vsFileData = processVirtualScapeArrayBuffer(arrayBuffer)
      //     // buildupVSFileMap should return errorArr for enqueueSnackbar
      //     const vsMap = buildupVSFileMap(
      //       vsFileData.tiles,
      //       vsFileData?.name ?? fileName,
      //     )
      //     loadMap(vsMap)
      //     enqueueSnackbar(
      //       `Automatically loaded Virtualscape map named: "${vsMap.hexMap.name}" from file: "${fileName}"`,
      //     )
      //   })
      // AUTO JSON
      const fileName = '/json-maps/AoA_1_The_Shattered_Table.json'
      fetch(fileName).then(async (response) => {
        const data = await response.json()

        const normalizedPieces = normalizeBoardPiecesWithDropped(
          data.boardPieces,
        )
        const jsonMap = buildupJsonFileMap(
          normalizedPieces.boardPieces,
          data.hexMap,
          normalizedPieces.droppedPieces,
        )
        if (!jsonMap.hexMap.name) {
          jsonMap.hexMap.name = fileName
        }
        loadMapWithoutUndo(withOwnMapID(jsonMap, 'file'))
        warnAboutLoadedMap(enqueueSnackbar, jsonMap, closeSnackbar)
        enqueueSnackbar({
          message: 'WELCOME!',
          variant: 'success',
          autoHideDuration: 5000,
        })
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

export default useAutoLoadMapFile

import { MdFolderZip } from 'react-icons/md'
import { useSnackbar } from 'notistack'
import useBoundStore from '../store/store'
import type { MapFileState } from '../types'
import { getMapFilename } from '../utils/mapFilename'
import { saveFile } from '../utils/saveFile'
import { compressMapData } from '../utils/compressMapData'
import { ControlTabsListItemButton } from '../controls/ControlTabsListItemButton'
import { writeVirtualscapeMap } from '../data/writeVirtualscapeMapFile'

const DownloadMapFileButtons = () => {
  const hexMap = useBoundStore((state) => state.hexMap)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const { enqueueSnackbar } = useSnackbar()
  const fileName = getMapFilename(hexMap.name, hexMap.author)
  const handleClickExportGzip = async () => {
    const hexMapToUse = { ...hexMap, mapPortraitBase64: '' }
    const data: MapFileState = {
      hexMap: hexMapToUse,
      boardPieces,
      savedSelections: useBoundStore.getState().savedSelections,
    }
    const jsonDataString = JSON.stringify(data)
    const blob = await compressMapData(jsonDataString)
    if (!blob) {
      if (!(await handleClickExportJson(true))) return
      enqueueSnackbar(
        "This browser can't compress files, so the map was saved as .json.",
        { variant: 'warning' },
      )
      return
    }

    await saveFile(`${fileName}.gz`, blob)
  }
  // lean file version means no map portrait is saved
  const handleClickExportJson = async (isLeanFileVersion: boolean) => {
    const filename = `${fileName}.json`
    const hexMapToUse = isLeanFileVersion
      ? { ...hexMap, mapPortraitBase64: '' }
      : hexMap
    const data: MapFileState = {
      hexMap: hexMapToUse,
      boardPieces,
      savedSelections: useBoundStore.getState().savedSelections,
    }
    return saveFile(
      filename,
      new Blob([JSON.stringify(data)], { type: 'application/json' }),
    )
  }
  const handleClickExportVirtualscape = async () => {
    const { buffer, skipped } = writeVirtualscapeMap(hexMap, boardPieces)
    const isSaved = await saveFile(
      `${fileName}.hsc`,
      new Blob([buffer], { type: 'application/octet-stream' }),
    )
    if (isSaved && skipped.length) {
      enqueueSnackbar(
        `Left out ${skipped.length} pieces Virtualscape doesn't have: ${skipped
          .map(({ title }) => title)
          .join(', ')}`,
        { variant: 'warning' },
      )
    }
  }
  return (
    <>
      <ControlTabsListItemButton
        title="Download the map in Virtualscape format"
        primary="Download Virtualscape file (.hsc)"
        onClick={handleClickExportVirtualscape}
        icon={<MdFolderZip />}
      />
      <ControlTabsListItemButton
        title="Download the map file without the map portrait image, and compressed with GZip (extremely small file size)"
        primary="Download file (.gz)"
        onClick={handleClickExportGzip}
        icon={<MdFolderZip />}
      />
      <ControlTabsListItemButton
        title="Download the map file without the map portrait image (much smaller filesize)"
        primary="Download file (.json)"
        onClick={() => handleClickExportJson(true)}
        icon={<MdFolderZip />}
      />
      <ControlTabsListItemButton
        title="Download the map file with the map portrait image (much larger filesize)"
        primary="Download file (.json) (with map picture included)"
        onClick={() => handleClickExportJson(false)}
        icon={<MdFolderZip />}
      />
    </>
  )
}
export default DownloadMapFileButtons

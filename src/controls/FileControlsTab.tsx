import { Button } from '@/components/ui/button'
import { Collapse } from '@/components/ui/misc'
import { useClickAway } from '../hooks/useClickAway'
import { type SnackbarAction, type SnackbarKey, useSnackbar } from 'notistack'
import React from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { lazyWithRetry } from '../utils/lazyWithRetry'
import { FaDiscord, FaSlack } from 'react-icons/fa'
import { FcAddImage, FcDownload, FcLink, FcUpload } from 'react-icons/fc'
import { MdExpandLess, MdExpandMore, MdFolderZip } from 'react-icons/md'
import {
  buildShareUrlWithFallback,
  type ShareUrlRemoved,
} from '../data/shareUrl'
import { getObjectiveMarkerExportWarning } from '../data/objectiveMarkerExportWarning'
import { piecesSoFar } from '../data/pieces'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import { getExportViewport } from '../pdf-svg-shared/exportViewport'
import { withoutUndrawnExportPieces } from '../pdf-svg-shared/undrawnExportPieces'
import DownloadMapFileButtons from '../layout/DownloadMapFileButtons'
import { LoadMapButtons } from '../layout/LoadMapButtons'
import { DIALOGS } from '../layout/dialogNames'
import { isDesktop } from '../platform'
import useBoundStore from '../store/store'
import {
  downloadBlob,
  downloadSvgString,
  serializeSvgWithEmbeddedFont,
} from '../svg-map/exportSvg'
import {
  combineSvgExportPages,
  renderSvgExportPage,
  zipSvgExportPages,
} from '../svg-map/renderSvgExport'
import { getCycleableLevels, getOverlayLevel } from '../utils/map-utils'
import { ControlTabsListItemButton } from './ControlTabsListItemButton'

const PdfDownload = lazyWithRetry(() =>
  import('../pdf-map/ReactPdfDownloadLink').then((module) => ({
    default: module.ReactPdfDownloadLink,
  })),
)

export const FileControlsTab = ({
  is2DOpen,
  onAction,
}: {
  is2DOpen: boolean
  onAction: () => void
}) => {
  const isPhone = useMediaQuery('(max-width:599px)')
  const hexMap = useBoundStore((s) => s.hexMap)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const exportPaddingHexes = useBoundStore((s) => s.exportPaddingHexes)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const isShow2DExportLevelLogo = useBoundStore(
    (s) => s.isShow2DExportLevelLogo,
  )
  const isShow2DExportLevelLogoLiveText = useBoundStore(
    (s) => s.isShow2DExportLevelLogoLiveText,
  )
  const mapPortraitBase64 = hexMap?.mapPortraitBase64 ?? ''
  const toggleIsNewMapDialogOpen = useBoundStore(
    (state) => state.toggleIsNewMapDialogOpen,
  )
  const openCropMapPortraitDialog = useBoundStore(
    (state) => state.openCropMapPortraitDialog,
  )
  const { enqueueSnackbar, closeSnackbar } = useSnackbar()
  const checkExportExtent = () => {
    const { boardPieces: exportPieces } = withoutUndrawnExportPieces(
      boardHexes,
      boardPieces,
    )
    const viewport = getExportViewport(
      exportPieces,
      hexMap.objectiveMarkers ?? [],
      exportPaddingHexes,
    )
    if ('error' in viewport) {
      enqueueSnackbar(viewport.error, { variant: 'error' })
      return false
    }
    return true
  }
  const warnAboutMarkerOverlaps = (format: 'PDF' | 'SVG') => {
    const warning = getObjectiveMarkerExportWarning(
      hexMap.objectiveMarkers ?? [],
      boardPieces,
      format,
    )
    if (warning) enqueueSnackbar(warning, { variant: 'warning' })
  }
  const [isUploadOpen, setIsUploadOpen] = React.useState(false)
  const [isDownloadOpen, setIsDownloadOpen] = React.useState(false)
  const [isDownloadPhotoOpen, setIsDownloadPhotoOpen] = React.useState(false)
  const [isShareOpen, setIsShareOpen] = React.useState(false)
  const isNewMapDialogOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.newMap
  // const toggleIsPieceInventoryDialogOpen = useBoundStore(
  //   (state) => state.toggleIsPieceInventoryDialogOpen,
  // )
  const handleClickUploadMap = (
    e: React.MouseEvent<HTMLElement> | undefined,
  ) => {
    e?.stopPropagation()
    setIsUploadOpen(!isUploadOpen)
  }
  const handleClickDownload = (
    e: React.MouseEvent<HTMLElement> | undefined,
  ) => {
    e?.stopPropagation()
    setIsDownloadOpen(!isDownloadOpen)
  }
  const handleDownloadCurrent2DSvg = async () => {
    if (!checkExportExtent()) return
    const svgElement = document.getElementById('2d-svg-view')
    // we place the overlay level as one whole level above the last piece
    const overlayPageIndex = viewingLevel - overlayLevel
    const isOverlayLevel =
      Number.isInteger(overlayPageIndex) &&
      overlayPageIndex >= 0 &&
      overlayPageIndex < overlayPages.length
    const isLegendLevel =
      useBoundStore.getState().isShowPdfPieceLegend &&
      viewingLevel === overlayLevel + overlayPages.length
    if (svgElement instanceof SVGSVGElement) {
      const svgContent = await serializeSvgWithEmbeddedFont(
        svgElement,
        isShow2DExportLevelLogo && !isLegendLevel && !isOverlayLevel
          ? viewingLevel
          : undefined,
        { levelLogoAsLiveText: isShow2DExportLevelLogoLiveText },
      )
      downloadSvgString(
        isLegendLevel
          ? `${hexMap.name}-legend.svg`
          : `${hexMap.name}-level-${isOverlayLevel ? `overlay${overlayPageIndex ? `-${overlayPageIndex + 1}` : ''}` : viewingLevel}.svg`,
        svgContent,
      )
      if (!isLegendLevel) warnAboutMarkerOverlaps('SVG')
    }
  }
  const [isExportingSvg, setIsExportingSvg] = React.useState(false)
  const overlayLevel = getOverlayLevel(boardPieces, boardHexes)
  const overlayPages = getOverlayPageLayers(
    boardPieces,
    hexMap.objectiveMarkers ?? [],
  )
  const hasOverlayContent =
    boardPieces.some(
      (piece) => piecesSoFar[piece.inventoryID]?.isOverlayPiece,
    ) || (hexMap.objectiveMarkers?.length ?? 0) > 0
  const levelsToExport = getCycleableLevels(boardPieces, boardHexes).filter(
    (level) => level >= 1 && level < overlayLevel,
  )
  const sanitizedMapName = [...hexMap.name.trim()]
    .map((character) => {
      const code = character.charCodeAt(0)
      return /[\\/:*?"<>|]/.test(character) || code < 32 ? '-' : character
    })
    .join('')
  const mapFolderName =
    sanitizedMapName && sanitizedMapName !== '.' && sanitizedMapName !== '..'
      ? sanitizedMapName
      : 'Map'
  const renderWholeMapPages = async () => {
    const pages = []
    for (const [index, level] of levelsToExport.entries()) {
      pages.push({
        id: `level-${String(level).replace('.', '-')}`,
        filename: `${String(index + 1).padStart(2, '0')}-level-${level}.svg`,
        content: await renderSvgExportPage({
          viewingLevel: level,
          logoLevel: isShow2DExportLevelLogo ? level : undefined,
          levelLogoAsLiveText: isShow2DExportLevelLogoLiveText,
        }),
      })
    }
    if (hasOverlayContent) {
      for (const [index] of overlayPages.entries()) {
        const pageNumber = index + 1
        pages.push({
          id: index === 0 ? 'overlay' : `overlay-${pageNumber}`,
          filename:
            index === 0 ? '99-overlay.svg' : `99-overlay-${pageNumber}.svg`,
          content: await renderSvgExportPage({
            viewingLevel: overlayLevel + index,
          }),
        })
      }
    }
    if (boardPieces.length) {
      pages.push({
        id: 'legend',
        filename: 'legend.svg',
        content: await renderSvgExportPage({ legendOnly: true }),
      })
    }
    if (!pages.length) {
      pages.push({
        id: 'level-0',
        filename: '01-level-0.svg',
        content: await renderSvgExportPage({ viewingLevel: 0 }),
      })
    }
    return pages
  }
  const handleDownloadLegend = async () => {
    if (!checkExportExtent()) return
    if (!hexMap || !boardPieces.length) return
    setIsExportingSvg(true)
    try {
      const svgContent = await renderSvgExportPage({ legendOnly: true })
      downloadSvgString(`${mapFolderName}-legend.svg`, svgContent)
    } catch (err) {
      console.error('Failed to download SVG legend', err)
      enqueueSnackbar({
        message: 'Failed to download SVG legend',
        variant: 'error',
      })
    } finally {
      setIsExportingSvg(false)
    }
  }
  const handleDownloadWholeMapZip = async () => {
    if (!checkExportExtent()) return
    if (!hexMap) return
    setIsExportingSvg(true)
    try {
      const pages = await renderWholeMapPages()
      const zipBytes = zipSvgExportPages(
        pages.map(({ filename, content }) => ({
          path: `${mapFolderName}/${filename}`,
          content,
        })),
      )
      downloadBlob(
        `${mapFolderName}.zip`,
        new Blob([zipBytes as BlobPart], { type: 'application/zip' }),
      )
      warnAboutMarkerOverlaps('SVG')
    } catch (err) {
      console.error('Failed to download whole map SVG ZIP', err)
      enqueueSnackbar({
        message: 'Failed to download whole map SVG ZIP',
        variant: 'error',
      })
    } finally {
      setIsExportingSvg(false)
    }
  }
  const handleDownloadWholeMapSvg = async () => {
    if (!checkExportExtent()) return
    if (!hexMap) return
    setIsExportingSvg(true)
    try {
      const pages = await renderWholeMapPages()
      const svgContent = combineSvgExportPages(pages)
      downloadSvgString(`${mapFolderName}.svg`, svgContent)
      warnAboutMarkerOverlaps('SVG')
    } catch (err) {
      console.error('Failed to download whole map SVG', err)
      enqueueSnackbar({
        message: 'Failed to download whole map SVG',
        variant: 'error',
      })
    } finally {
      setIsExportingSvg(false)
    }
  }
  const handleDownloadPng = async () => {
    try {
      const image = new Image()
      image.src = mapPortraitBase64
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not create a download canvas')
      context.drawImage(image, 0, 0)
      const link = document.createElement('a')
      link.download = `${hexMap.name}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (error) {
      console.error('Failed to download map portrait as PNG', error)
      enqueueSnackbar({
        message: 'Could not download the map portrait as PNG.',
        variant: 'error',
      })
    }
  }
  const handleDownloadJpg = async () => {
    try {
      const image = new Image()
      image.src = mapPortraitBase64
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not create a download canvas')
      context.fillStyle = 'white'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0)
      const link = document.createElement('a')
      link.download = `${hexMap.name}.jpg`
      link.href = canvas.toDataURL('image/jpeg', 0.92)
      link.click()
    } catch (error) {
      console.error('Failed to download map portrait as JPG', error)
      enqueueSnackbar({
        message: 'Could not download the map portrait as JPG.',
        variant: 'error',
      })
    }
  }
  // const handleClickUploadPersonalInventoryTsv = (e: React.MouseEvent<HTMLElement> | undefined) => {
  //   e?.stopPropagation()
  //   const element = document.getElementById(personalInventoryTsvUploadElementID)
  //   if (element) {
  //     element.click()
  //   }
  // }
  const buildShareUrl = (viewMode?: 'a' | 'b') => {
    const result = buildShareUrlWithFallback({
      hexMap: hexMap,
      boardPieces: boardPieces,
      baseUrl: window.location.origin + window.location.pathname,
      view: viewMode,
    })
    if ('error' in result) {
      enqueueSnackbar({
        message:
          'Map is too large to be stored in a URL. You can try downloading your map as a file and sharing the file.',
        variant: 'error',
      })
      return null
    }
    return result
  }
  const enqueueShareSuccess = (
    successMessage: string,
    removed: ShareUrlRemoved[],
  ) => {
    if (!removed.length) {
      enqueueSnackbar({ message: successMessage, variant: 'success' })
      return
    }

    const labelsByRemoved: Record<ShareUrlRemoved, string> = {
      startZones: 'start zones',
      objectiveMarkers: 'objective markers',
      glyphs: 'glyphs',
    }
    const labels = removed.map((item) => labelsByRemoved[item])
    const omitted =
      labels.length === 1
        ? labels[0]
        : labels.length === 2
          ? `${labels[0]} and ${labels[1]}`
          : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
    const action: SnackbarAction = (snackbarId: SnackbarKey) => (
      <Button variant="plain" onClick={() => closeSnackbar(snackbarId)}>
        Dismiss
      </Button>
    )
    enqueueSnackbar({
      message: [
        `Your map was too big for a link, so this link leaves out ${omitted}.`,
        'Download the map file to share everything.',
      ].join(' '),
      variant: 'warning',
      persist: true,
      action,
    })
  }
  const handleShareError = (err: unknown) => {
    console.log('Attempted clipboard write, failed:', err)
    const action: SnackbarAction = (snackbarId: SnackbarKey) => (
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
    enqueueSnackbar({
      message: 'Failed to copy to clipboard',
      variant: 'error',
      action: action,
    })
  }
  const onClickCopy = async () => {
    const share = buildShareUrl()
    if (!share) return
    try {
      await navigator.clipboard.writeText(share.url)
      enqueueShareSuccess(
        'Copied shareable map URL to clipboard!',
        share.removed,
      )
    } catch (err) {
      handleShareError(err)
    }
  }
  const buildShareMarkdownLink = (fullUrl: string, labelSuffix?: string) => {
    const label = `${hexMap.name || 'Map'}${
      hexMap.author ? ` by ${hexMap.author}` : ''
    }${labelSuffix ?? ''}`
    return `[${label}](${fullUrl})`
  }
  const onClickCopyMarkdownLink = async () => {
    const share = buildShareUrl()
    if (!share) return
    const markdownLink = buildShareMarkdownLink(share.url)
    try {
      await navigator.clipboard.writeText(markdownLink)
      enqueueShareSuccess('Copied markdown link to clipboard!', share.removed)
    } catch (err) {
      handleShareError(err)
    }
  }
  const onClickCopyBuildInstructionsMarkdownLink = async () => {
    const share = buildShareUrl('a')
    if (!share) return
    const markdownLink = buildShareMarkdownLink(
      share.url,
      ' (Build Instructions)',
    )
    try {
      await navigator.clipboard.writeText(markdownLink)
      enqueueShareSuccess(
        'Copied build instructions markdown link to clipboard!',
        share.removed,
      )
    } catch (err) {
      handleShareError(err)
    }
  }
  const onClickCopyBuildInstructionsLink = async () => {
    const share = buildShareUrl('a')
    if (!share) return
    try {
      await navigator.clipboard.writeText(share.url)
      enqueueShareSuccess(
        'Copied shareable build instructions URL to clipboard!',
        share.removed,
      )
    } catch (err) {
      handleShareError(err)
    }
  }
  const handleClickShare = (e: React.MouseEvent<HTMLElement> | undefined) => {
    e?.stopPropagation()
    setIsShareOpen(!isShareOpen)
  }
  const handleClickDownloadPhoto = (
    e: React.MouseEvent<HTMLElement> | undefined,
  ) => {
    e?.stopPropagation()
    setIsDownloadPhotoOpen(!isDownloadPhotoOpen)
  }
  const handleClickAway = () => {
    setIsUploadOpen(false)
    setIsDownloadOpen(false)
    setIsDownloadPhotoOpen(false)
    setIsShareOpen(false)
  }
  const listRef = React.useRef<HTMLDivElement>(null)
  useClickAway(listRef, handleClickAway)
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: closing open sections on any click; keyboard users use the toggles
    // biome-ignore lint/a11y/noStaticElementInteractions: same as above
    <div
      role="presentation"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button, a')) onAction()
      }}
    >
      <div ref={listRef} className="py-2">
        {/* OPEN EDIT MY PIECE INVENTORY DIALOG */}
        {/* <ListItemButton
              onClick={() => toggleIsPieceInventoryDialogOpen(true)}
            >
              <ListItemIcon>
                <FcRules />
              </ListItemIcon>
              <ListItemText primary={'Edit My Piece Inventory'} />
            </ListItemButton> */}

        {/* OPEN CREATE MAP DIALOG */}
        <ControlTabsListItemButton
          primary={'Create New Map'}
          onClick={() => toggleIsNewMapDialogOpen(!isNewMapDialogOpen)}
          icon={<FcAddImage />}
        />

        {/* SHARE URL */}
        <ControlTabsListItemButton
          primary={isDesktop ? 'Share Map URL on the Web' : 'Share Map URL'}
          onClick={handleClickShare}
          icon={<FcLink />}
          endIcon={isShareOpen ? <MdExpandLess /> : <MdExpandMore />}
        />
        <Collapse open={isShareOpen}>
          <div>
            <ControlTabsListItemButton
              primary="Copy URL"
              title="Copies a plain link to this map that you can paste anywhere — in a browser, chat, or email."
              onClick={onClickCopy}
              icon={<FcLink />}
            />
            <ControlTabsListItemButton
              primary="Copy as Markdown Link"
              title="Copies a formatted link (e.g. for Slack or Discord) that shows the map name instead of a raw URL."
              onClick={onClickCopyMarkdownLink}
              icon={<FcLink />}
              endIcon={
                <span className="flex items-center gap-1">
                  <FaDiscord />
                  <FaSlack />
                </span>
              }
            />
            <ControlTabsListItemButton
              primary="Copy Build Instructions URL"
              title="Copies a link that opens this map directly in the build instructions (PDF) view."
              onClick={onClickCopyBuildInstructionsLink}
              icon={<FcLink />}
            />
            <ControlTabsListItemButton
              primary="Copy Build Instructions as Markdown Link"
              title="Copies a formatted link (e.g. for Slack or Discord) that opens this map directly in the build instructions (PDF) view."
              onClick={onClickCopyBuildInstructionsMarkdownLink}
              icon={<FcLink />}
              endIcon={
                <span className="flex items-center gap-1">
                  <FaDiscord />
                  <FaSlack />
                </span>
              }
            />
          </div>
        </Collapse>

        {/* DOWNLOAD 2D-MODE SVG IMAGE */}
        {is2DOpen && (
          <ControlTabsListItemButton
            primary="Download this level (SVG)"
            onClick={handleDownloadCurrent2DSvg}
            icon={<FcDownload />}
          />
        )}
        {is2DOpen && (
          <ControlTabsListItemButton
            primary="Download Legend (SVG)"
            onClick={handleDownloadLegend}
            icon={<FcDownload />}
            disabled={!boardPieces.length || isExportingSvg}
          />
        )}
        {is2DOpen && (
          <ControlTabsListItemButton
            primary="Download whole map (.zip)"
            onClick={handleDownloadWholeMapZip}
            icon={<MdFolderZip />}
            disabled={isExportingSvg}
          />
        )}
        {is2DOpen && (
          <ControlTabsListItemButton
            primary="Download whole map (one SVG)"
            onClick={handleDownloadWholeMapSvg}
            icon={<FcDownload />}
            disabled={isExportingSvg}
          />
        )}

        {/* EXPAND DOWNLAD MAP FILE BTNS */}
        <ControlTabsListItemButton
          primary="Download Map File"
          onClick={handleClickDownload}
          icon={<FcDownload />}
          endIcon={isDownloadOpen ? <MdExpandLess /> : <MdExpandMore />}
        />
        <Collapse open={isDownloadOpen}>
          <div>
            <DownloadMapFileButtons />
            {isPhone && isDownloadOpen && (
              <React.Suspense fallback={null}>
                <PdfDownload>
                  <span className="flex min-h-11 items-center px-4">
                    Download pdf build instructions
                  </span>
                </PdfDownload>
              </React.Suspense>
            )}
          </div>
        </Collapse>

        {/* EXPAND DOWNLAD MAP PHOTO BTNS */}
        <ControlTabsListItemButton
          primary="Download Map Picture"
          onClick={handleClickDownloadPhoto}
          disabled={!hexMap.mapPortraitBase64}
          icon={<FcDownload />}
          endIcon={isDownloadOpen ? <MdExpandLess /> : <MdExpandMore />}
        />
        <Collapse open={isDownloadPhotoOpen}>
          <div>
            {mapPortraitBase64 && (
              <ControlTabsListItemButton
                primary="Crop picture"
                onClick={() => openCropMapPortraitDialog()}
                icon={<FcAddImage />}
              />
            )}
            <ControlTabsListItemButton
              primary="Download map picture as .JPG"
              onClick={handleDownloadJpg}
              icon={<MdFolderZip />}
            />
            <ControlTabsListItemButton
              primary="Download map picture as .PNG"
              onClick={handleDownloadPng}
              icon={<MdFolderZip />}
            />
          </div>
        </Collapse>

        {/* EXPAND LOAD MAP BTNS */}
        <ControlTabsListItemButton
          primary="Load Map"
          onClick={handleClickUploadMap}
          icon={<FcUpload />}
          endIcon={isUploadOpen ? <MdExpandLess /> : <MdExpandMore />}
        />
        <Collapse open={isUploadOpen}>
          <div>
            <LoadMapButtons />
          </div>
        </Collapse>
      </div>
    </div>
  )
}

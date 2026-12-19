import { Button, IconButton } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/misc'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { FcVlc } from 'react-icons/fc'
import { FcRules } from 'react-icons/fc'
import { useMemo, useState } from 'react'
import { AdaptToCollectionDialog } from './AdaptToCollectionDialog'
import { enqueueSnackbar } from '@/utils/snackbar'
import { buildupJsonFileMap } from '../data/buildupMap'
import { shiftAllPieces } from '../data/shiftAllPieces'
import { canShrinkMapWithoutDroppingPieces, resizeMap } from '../data/resizeMap'
import { trimAndNormalizeMap } from '../data/convertMapShape'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore from '../store/store'
import type { MapFileState } from '../types'
import {
  MAX_HEXAGON_MAP_DIMENSION,
  MAX_RECTANGLE_MAP_DIMENSION,
} from '../utils/constants'
import { getCollectionLandSupply } from '../utils/adaptToCollection'
import {
  formatMapPhysicalDimension,
  formatMapPhysicalInches,
  getMapPhysicalSize,
} from '../utils/mapPhysicalSize'
import { ControlTabsListItemButton } from './ControlTabsListItemButton'
import { HexDirectionPad } from './HexDirectionPad'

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
  addDisabled,
  removeDisabled,
  onAdd,
  onRemove,
}: {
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
  addDisabled: boolean
  removeDisabled: boolean
  onAdd: () => void
  onRemove: () => void
}) {
  return (
    <>
      <p className="m-0 text-sm">{label}</p>
      <div className="flex items-center justify-center">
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
      <p className="m-0 text-right text-sm [overflow-wrap:anywhere]">
        {measurement}
      </p>
    </>
  )
}

export const EditControlsTab = () => {
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const hexMap = useBoundStore((s) => s.hexMap)
  // const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const loadMap = useBoundStore((s) => s.loadMap)
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const clearPreview = () => setPiecePreviews(null)

  const previewAllPiecesMove = (direction: number) => {
    const shifted = shiftAllPieces(
      direction,
      boardPieces,
      boardHexes,
      hexMap.objectiveMarkers,
    )
    // No preview for a move that would be refused.
    setPiecePreviews(shifted.ok ? shifted.boardPieces : null)
  }

  const toggleIsEditMapDialogOpen = useBoundStore(
    (state) => state.toggleIsEditMapDialogOpen,
  )
  const isPieceInventoryDialogOpen =
    useBoundStore((state) => state.currentDialog) ===
    DIALOGS.editPersonalInventory
  const toggleIsPieceInventoryDialogOpen = useBoundStore(
    (state) => state.toggleIsPieceInventoryDialogOpen,
  )
  const [isAdaptToCollectionOpen, setIsAdaptToCollectionOpen] = useState(false)
  const physicalSize = getMapPhysicalSize(hexMap)
  const hasPersonalInventory =
    getCollectionLandSupply(userPieceInventory).hasAnyPieces
  const handleClickLogState = () => {
    console.log('🚀 ~ Controls ~ boardHexes:', boardHexes)
    console.log({ boardPieces, hexMap } as MapFileState)
    // console.log('🚀 ~ Controls ~ boardPieces:', boardPieces)
    // console.log('🚀 ~ Controls ~ hexMap:', hexMap)
    // console.log('🚀 ~ Controls ~ conflictedPieceUIDs:', conflictedPieceUIDs)
  }
  // const handleTrimMap = (boardHexesToTrim: BoardHexes): BoardHexes => {
  //   // const boardHexArr = Object.values(boardHexes)
  //   const boardHexArr = Object.values(boardHexesToTrim)
  //   const maxX = Math.max(...boardHexArr.map((bh) => bh.q - bh.s))
  //   const rightColumn = boardHexArr.filter(
  //     (bh) => bh.q - bh.s === maxX || bh.q - bh.s === maxX - 1,
  //   )
  //   const isRightSideEmpty = rightColumn.every(
  //     (bh) => bh.terrain === HexTerrain.empty,
  //   )
  //   const leftColumn = boardHexArr.filter(
  //     (bh) => bh.s - bh.q === -1 || bh.s - bh.q === 0,
  //   )
  //   const isLeftSideEmpty = leftColumn.every(
  //     (bh) => bh.terrain === HexTerrain.empty,
  //   )
  //   const maxY = Math.max(...boardHexArr.map((bh) => bh.r - bh.s - bh.q))
  //   const bottomRow = boardHexArr.filter(
  //     (bh) => bh.r - bh.s - bh.q === maxY || bh.r - bh.s - bh.q === maxY - 2,
  //   )
  //   const isBottomRowEmpty = bottomRow.every(
  //     (bh) => bh.terrain === HexTerrain.empty,
  //   )
  //   const top2Rows = boardHexArr.filter(
  //     (bh) => bh.q + bh.s - bh.r === 0 || bh.q + bh.s - bh.r === -2,
  //   )
  //   const isTop2RowsEmpty = top2Rows.every(
  //     (bh) => bh.terrain === HexTerrain.empty,
  //   )
  //   return keyBy(boardHexArr, 'id')
  // }
  const movePieces = (direction: number) => {
    const shifted = shiftAllPieces(
      direction,
      boardPieces,
      boardHexes,
      hexMap.objectiveMarkers,
    )
    if (!shifted.ok) {
      enqueueSnackbar({
        message:
          "Can't move everything that way: it would go off the map. Make the map bigger on that side first.",
        variant: 'warning',
      })
      setPiecePreviews(null)
      return
    }
    const newHexMap = shifted.objectiveMarkers.length
      ? { ...hexMap, objectiveMarkers: shifted.objectiveMarkers }
      : hexMap
    loadMap(buildupJsonFileMap(shifted.boardPieces, newHexMap))
    // Refresh the preview from the new positions so hovering while clicking
    // always shows the next step (or none, if the next step is refused).
    const next = shiftAllPieces(
      direction,
      shifted.boardPieces,
      boardHexes,
      shifted.objectiveMarkers,
    )
    setPiecePreviews(next.ok ? next.boardPieces : null)
  }
  const resizeAndLoad = (dimension: 'length' | 'width', delta: 1 | -1) => {
    const resized = resizeMap(hexMap, boardPieces, dimension, delta)
    loadMap(buildupJsonFileMap(resized.boardPieces, resized.hexMap))
  }
  // Memoized: the fit walks every piece, and this tab re-renders often.
  const trimResult = useMemo(
    () => trimAndNormalizeMap(hexMap, boardPieces),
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
    loadMap(buildupJsonFileMap(trimResult.boardPieces, trimResult.hexMap))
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
  return (
    <div className="p-0">
      {/* <div style={{ padding: '0px 20px' }}>
        {isUseInventory && !Number.isNaN(remainingCount)
          ? `${remainingCount} remaining`
          : ''}
      </div> */}
      {/* <LocalStorageList /> */}
      <div className="py-2">
        {/* OPEN EDIT MAP DETAILS DIALOG */}
        <ControlTabsListItemButton
          title={
            'Edit map details (i.e. name, author, sets used, map pictures, notes)'
          }
          primary={'Edit Map Details'}
          onClick={() => toggleIsEditMapDialogOpen(true)}
          icon={<FcVlc />}
        />
        <ControlTabsListItemButton
          title={'Edit and save your personal terrain inventory'}
          primary={'Edit Personal Inventory'}
          onClick={() =>
            toggleIsPieceInventoryDialogOpen(!isPieceInventoryDialogOpen)
          }
          icon={<FcRules />}
        />
        <SimpleTooltip
          title={
            hasPersonalInventory ? '' : 'Add your pieces in the inventory first'
          }
          disabled={hasPersonalInventory}
        >
          <span>
            <ControlTabsListItemButton
              title={
                hasPersonalInventory
                  ? 'Convert land terrain to pieces in your personal inventory'
                  : undefined
              }
              primary="Adapt to my Collection"
              onClick={() => setIsAdaptToCollectionOpen(true)}
              icon={<FcRules />}
              disabled={!hasPersonalInventory}
            />
          </span>
        </SimpleTooltip>
      </div>

      {/* Mount only while open: the dialog analyzes the whole map and builds
          its adaptation plan on mount, which froze the Edit tab on big maps. */}
      {isAdaptToCollectionOpen && (
        <AdaptToCollectionDialog
          open
          onClose={() => setIsAdaptToCollectionOpen(false)}
        />
      )}

      <Card className="rounded-sm border-0">
        <CardContent>
          <div className="mb-1.5 flex justify-between">
            <p className="m-0 text-muted-foreground text-sm">Map size</p>
            <p className="m-0 text-muted-foreground text-sm">
              {hexMap.shape === 'hexagon' ? 'Hexagon' : 'Rectangle'}
            </p>
          </div>
          <div className="grid grid-cols-[52px_82px_minmax(0,1fr)] items-center gap-x-1 gap-y-0.5">
            {hexMap.shape === 'hexagon' ? (
              <>
                <MapSizeStepper
                  label="Size"
                  value={hexMap.length}
                  measurement={`${formatMapPhysicalInches(
                    physicalSize.lengthIn,
                  )} × ${formatMapPhysicalInches(
                    physicalSize.widthIn,
                  )} in (${Math.round(physicalSize.lengthCm)} × ${Math.round(
                    physicalSize.widthCm,
                  )} cm)`}
                  valueTestId="map-size-length-value"
                  addLabel="Add an outer ring"
                  removeLabel="Remove the outer ring"
                  addTitle="Add one outer ring of hexes"
                  removeTitle={lengthShrinkTitle}
                  removeBlocked={lengthShrinkBlockedByPieces}
                  removeBlockedTitle={lengthShrinkTitle}
                  addDisabled={hexMap.length >= MAX_HEXAGON_MAP_DIMENSION}
                  removeDisabled={
                    hexMap.length <= 1 || lengthShrinkBlockedByPieces
                  }
                  onAdd={() => resizeAndLoad('length', 1)}
                  onRemove={() => resizeAndLoad('length', -1)}
                />
              </>
            ) : (
              <>
                <MapSizeStepper
                  label="Length"
                  value={hexMap.length}
                  measurement={formatMapPhysicalDimension(
                    physicalSize.lengthIn,
                    physicalSize.lengthCm,
                  )}
                  valueTestId="map-size-length-value"
                  addLabel="Add a row on the south side"
                  removeLabel="Remove the south row"
                  addTitle="Add one row of hexes to the south side"
                  removeTitle={lengthShrinkTitle}
                  removeBlocked={lengthShrinkBlockedByPieces}
                  removeBlockedTitle={lengthShrinkTitle}
                  addDisabled={hexMap.length >= MAX_RECTANGLE_MAP_DIMENSION}
                  removeDisabled={
                    hexMap.length <= 1 || lengthShrinkBlockedByPieces
                  }
                  onAdd={() => resizeAndLoad('length', 1)}
                  onRemove={() => resizeAndLoad('length', -1)}
                />
                <MapSizeStepper
                  label="Width"
                  value={hexMap.width}
                  measurement={formatMapPhysicalDimension(
                    physicalSize.widthIn,
                    physicalSize.widthCm,
                  )}
                  valueTestId="map-size-width-value"
                  addLabel="Add a column on the east side"
                  removeLabel="Remove the east column"
                  addTitle="Add one column of hexes to the east side"
                  removeTitle={widthShrinkTitle}
                  removeBlocked={widthShrinkBlockedByPieces}
                  removeBlockedTitle={widthShrinkTitle}
                  addDisabled={hexMap.width >= MAX_RECTANGLE_MAP_DIMENSION}
                  removeDisabled={
                    hexMap.width <= 1 || widthShrinkBlockedByPieces
                  }
                  onAdd={() => resizeAndLoad('width', 1)}
                  onRemove={() => resizeAndLoad('width', -1)}
                />
              </>
            )}
            {hexMap.shape === 'rectangle' && (
              <>
                <p className="m-0 text-sm">Diagonal</p>
                <div />
                <p className="m-0 text-right text-sm [overflow-wrap:anywhere]">
                  {formatMapPhysicalDimension(
                    physicalSize.diagonalIn,
                    physicalSize.diagonalCm,
                  )}
                </p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-sm border-0">
        <CardContent>
          <p className="m-0 mb-1.5 text-muted-foreground text-sm">
            Shift all pieces in 1 direction
          </p>
          <HexDirectionPad
            label="Move all pieces"
            onMove={movePieces}
            onPreviewMove={previewAllPiecesMove}
            onClearPreview={clearPreview}
          />
          <SimpleTooltip title={trimTooltip} disabled={!trimDisabled}>
            <span>
              <Button
                aria-label="Trim map"
                disabled={trimDisabled}
                onClick={trimMapAction}
                size="sm"
                className="ml-2 align-middle"
                title={trimTooltip}
              >
                Trim map
              </Button>
            </span>
          </SimpleTooltip>
        </CardContent>
      </Card>

      {import.meta.env.DEV && (
        <Button onClick={handleClickLogState}>Log state</Button>
      )}
    </div>
  )
}

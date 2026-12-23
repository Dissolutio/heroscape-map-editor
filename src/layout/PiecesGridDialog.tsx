import { Button, IconButton } from '@/components/ui/button'
import { Checkbox, ControlLabel } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/misc'
import { SelectField } from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { CameraControls } from '@react-three/drei'
import type React from 'react'
import { useCallback, useMemo, useState } from 'react'
import { MdClose } from 'react-icons/md'
import { ConvertTerrainQuickSelect } from '../controls/ConvertTerrainQuickSelect'
import { pieceGroups } from '../data/pieceGroups'
import { isPieceOfferedForVC } from '../data/vcContent'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import useBoundStore from '../store/store'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { makeBuriedStatusChecker } from '../utils/buriedStatus'
import { zoomToPiece } from '../utils/camera-utils'
import { getBoardHexesRectangularMapDimensions } from '../utils/map-utils'
import { genBoardHexID } from '../utils/map-utils'
import { CommunityContentSwitch } from './CommunityContentSwitch'
import { DIALOGS } from './dialogNames'

interface PieceRow {
  id: string
  pieceName: string
  isConflicted: boolean
  isUnsupported: boolean
  isLandPiece: boolean
  isSubterrainBuried: boolean
  isBuried: boolean
  isPartiallyBuried: boolean
  inventoryID: string
  terrain: string
  pieceSize: number
  q: number
  r: number
  s: number
  altitude: number
  surfaceAltitude: number
  rotation: number
  count: number
}

type GridSort = { field: string; direction: 'asc' | 'desc' }

type GridColumn = {
  field: string
  headerName: string
  description?: string
  width: number
  align?: 'center'
  /** Plain text of the cell: used for search and sorting (sortable if set). */
  text?: (row: PieceRow) => string
  /** Sort by this instead of the text. */
  sortValue?: (row: PieceRow) => number
  /** Custom cell content (otherwise the text). */
  renderCell?: (row: PieceRow) => React.ReactNode
}

type Props = {
  cameraControlsRef: React.RefObject<CameraControls>
}

export default function PiecesGridDialog({ cameraControlsRef }: Props) {
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const includeVCContent = useBoundStore((s) => s.includeVCContent)
  const toggleIncludeVCContent = useBoundStore((s) => s.toggleIncludeVCContent)
  const conflictedPieceUIDs = useBoundStore((s) => s.conflictedPieceUIDs)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const currentDialog = useBoundStore((s) => s.currentDialog)
  const toggleCurrentDialog = useBoundStore((s) => s.toggleCurrentDialog)
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const unpaintTile = useBoundStore((s) => s.unpaintTile)
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const pushPendingUndoSelectionRestore = useBoundStore(
    (s) => s.pushPendingUndoSelectionRestore,
  )
  const [rowSelectionModel, setRowSelectionModel] = useState<string[]>([])
  // Kept in this component (which stays mounted after the first open), so
  // the search, sort and page survive closing the dialog.
  const [quickFilter, setQuickFilter] = useState('')
  const [conflictedOnly, setConflictedOnly] = useState(false)
  const [unsupportedOnly, setUnsupportedOnly] = useState(false)
  const [sort, setSort] = useState<GridSort | null>(null)
  const [pageSize, setPageSize] = useState(100)
  const [page, setPage] = useState(0)
  const { width: mapWidth, length: mapLength } =
    getBoardHexesRectangularMapDimensions(boardHexes)
  const isOpen = currentDialog === DIALOGS.viewPiecesGrid
  const conflictedUIDSet = new Set(conflictedPieceUIDs)
  const unsupportedUIDSet = new Set(unsupportedPieceUIDs)

  const pieceOrderByInventoryID = new Map<string, number>()

  pieceGroups.forEach((group, groupIndex) => {
    group.pieces.forEach((pieceID, pieceIndex) => {
      pieceOrderByInventoryID.set(pieceID, groupIndex * 1000 + pieceIndex)
    })
  })

  const handleClose = useCallback(() => {
    toggleCurrentDialog('')
    setRowSelectionModel([])
  }, [toggleCurrentDialog])
  const handleZoomToPiece = useCallback(
    (row: PieceRow) => {
      zoomToPiece({
        cameraControlsRef,
        boardHexes,
        targetUID: row.id,
        mapWidth,
        mapLength,
        isBirdsEye: useBoundStore.getState().cameraMode === 'birdsEye',
      })
      toggleSelectedPieceID(row.id)
      handleClose()
    },
    [
      cameraControlsRef,
      boardHexes,
      mapWidth,
      mapLength,
      toggleSelectedPieceID,
      handleClose,
    ],
  )

  const isLandTerrain = useCallback((terrain: string) => {
    return isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)
  }, [])

  const getLandFootprintAtTopAltitude = useCallback(
    (
      inventoryID: string,
      pieceCoords: { q: number; r: number; s: number },
      rotation: number,
    ) => {
      const piece = piecesSoFar[inventoryID]
      if (!piece) return null
      const isLandPiece = isLandTerrain(piece.terrain)
      if (!isLandPiece) return null

      return getPieceTemplateCoords({
        clickedHex: pieceCoords,
        rotation,
        template: piece.template,
        isVsTile: false,
      })
    },
    [isLandTerrain],
  )

  // The real surface altitude a piece was written at (only ever pieceAltitude + 0.5 for a
  // stacked fluid, or + 1 otherwise) - found by checking which candidate hex it actually owns.
  const getSurfaceAltitude = useCallback(
    (
      footprint: { q: number; r: number; s: number }[] | null,
      pieceAltitude: number,
      uid: string,
    ) => {
      if (!footprint?.length) return pieceAltitude + 1
      const origin = footprint[0]
      for (const candidate of [pieceAltitude + 0.5, pieceAltitude + 1]) {
        const hex =
          boardHexes[genBoardHexID({ ...origin, altitude: candidate })]
        if (hex?.boardPieceUID === uid) return candidate
      }
      return pieceAltitude + 1
    },
    [boardHexes],
  )

  const checkBuriedStatus = useMemo(
    () => makeBuriedStatusChecker(boardHexes, boardPieces),
    [boardHexes, boardPieces],
  )

  // Build rows: one per unique board piece with its data
  const rows: PieceRow[] = useMemo(
    () =>
      boardPieces
        // VC pieces are listed only with Include VC unit/terrain data on
        .filter((bp) => isPieceOfferedForVC(bp.inventoryID, includeVCContent))
        .map((bp) => {
          const piece = piecesSoFar[bp.inventoryID]
          const pieceName = piece?.title ?? 'Unknown Piece'
          const isLandPiece = isLandTerrain(piece?.terrain ?? '')
          const footprint = getLandFootprintAtTopAltitude(
            bp.inventoryID,
            bp.pieceCoords,
            bp.rotation,
          )
          return {
            id: bp.uid,
            pieceName,
            isConflicted: conflictedUIDSet.has(bp.uid),
            isUnsupported: unsupportedUIDSet.has(bp.uid),
            isLandPiece,
            ...(checkBuriedStatus(bp) ?? {
              isSubterrainBuried: false,
              isBuried: false,
              isPartiallyBuried: false,
            }),
            surfaceAltitude: getSurfaceAltitude(footprint, bp.altitude, bp.uid),
            inventoryID: bp.inventoryID,
            terrain: piece?.terrain ?? 'unknown',
            pieceSize: piece?.size ?? 0,
            q: bp.pieceCoords.q,
            r: bp.pieceCoords.r,
            s: bp.pieceCoords.s,
            altitude: bp.altitude,
            rotation: bp.rotation,
            count: 1, // each row is one piece instance
          }
        })
        .sort((a, b) => {
          if (a.isConflicted !== b.isConflicted) {
            return a.isConflicted ? -1 : 1
          }

          const aGroupOrder = pieceOrderByInventoryID.get(a.inventoryID)
          const bGroupOrder = pieceOrderByInventoryID.get(b.inventoryID)
          const aHasGroupOrder = aGroupOrder !== undefined
          const bHasGroupOrder = bGroupOrder !== undefined

          if (aHasGroupOrder && bHasGroupOrder && aGroupOrder !== bGroupOrder) {
            return aGroupOrder - bGroupOrder
          }
          if (aHasGroupOrder !== bHasGroupOrder) {
            return aHasGroupOrder ? -1 : 1
          }

          // Fallback grouping keeps same terrain and size variants adjacent.
          if (a.terrain !== b.terrain) {
            return a.terrain.localeCompare(b.terrain)
          }
          if (a.pieceSize !== b.pieceSize) {
            return a.pieceSize - b.pieceSize
          }
          if (a.pieceName !== b.pieceName) {
            return a.pieceName.localeCompare(b.pieceName)
          }
          if (a.altitude !== b.altitude) {
            return a.altitude - b.altitude
          }
          if (a.q !== b.q) {
            return a.q - b.q
          }
          if (a.r !== b.r) {
            return a.r - b.r
          }
          return a.s - b.s
        }),
    [
      boardPieces,
      includeVCContent,
      conflictedUIDSet,
      unsupportedUIDSet,
      getLandFootprintAtTopAltitude,
      checkBuriedStatus,
      getSurfaceAltitude,
      isLandTerrain,
      pieceOrderByInventoryID,
    ],
  )

  // Count pieces by type for summary
  const pieceCountsByType = boardPieces.reduce(
    (acc, bp) => {
      const piece = piecesSoFar[bp.inventoryID]
      const pieceName = piece?.title ?? 'Unknown'
      acc[pieceName] = (acc[pieceName] || 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )

  const yesNo = (row: PieceRow, value: boolean) =>
    row.isLandPiece ? (value ? 'Yes' : 'No') : '-'
  const columns: GridColumn[] = [
    {
      field: 'pieceName',
      headerName: 'Piece Name',
      description: 'The name of this type of piece',
      width: 200,
      text: (row) => row.pieceName,
      renderCell: (row) => (
        <span
          className={cn(
            row.isConflicted
              ? 'font-bold text-destructive'
              : 'text-muted-foreground',
          )}
        >
          {row.pieceName}
        </span>
      ),
    },
    {
      field: 'surfaceAltitude',
      headerName: 'Altitude',
      description: 'The level this piece is on',
      width: 90,
      align: 'center',
      text: (row) => String(row.surfaceAltitude),
      sortValue: (row) => row.surfaceAltitude,
    },
    {
      field: 'isConflicted',
      headerName: 'Conflicted',
      description: 'Does this piece have errors in its placement',
      width: 110,
      align: 'center',
      text: (row) => (row.isConflicted ? 'Yes' : 'No'),
      renderCell: (row) => (
        <span
          className={cn(
            row.isConflicted
              ? 'font-bold text-destructive'
              : 'text-muted-foreground',
          )}
        >
          {row.isConflicted ? 'Yes' : 'No'}
        </span>
      ),
    },
    {
      field: 'isUnsupported',
      headerName: 'Unsupported',
      description: 'Is this piece unsupported',
      width: 120,
      align: 'center',
      text: (row) => (row.isUnsupported ? 'Yes' : 'No'),
      renderCell: (row) => (
        <span
          className={
            row.isUnsupported
              ? 'font-bold text-warning'
              : 'text-muted-foreground'
          }
        >
          {row.isUnsupported ? 'Yes' : 'No'}
        </span>
      ),
    },
    {
      field: 'isSubterrainBuried',
      headerName: 'Is Subterrain Buried',
      description:
        'If this is a land tile, are all of its sides connected to other pieces',
      width: 170,
      align: 'center',
      text: (row) => yesNo(row, row.isSubterrainBuried),
    },
    {
      field: 'isBuried',
      headerName: 'Is Buried',
      description:
        'If this is a land tile, is each hex above it occupied by other land tiles such that no hexes from this piece show to the surface',
      width: 110,
      align: 'center',
      text: (row) => yesNo(row, row.isBuried),
    },
    {
      field: 'isPartiallyBuried',
      headerName: 'Partially Buried',
      description:
        'If this is a land tile, does at least one hex above it contain another land tile',
      width: 140,
      align: 'center',
      text: (row) => yesNo(row, row.isPartiallyBuried),
    },
    {
      field: 'quickConvert',
      headerName: 'Quick Convert',
      width: 150,
      renderCell: (row) =>
        row.isLandPiece ? (
          <ConvertTerrainQuickSelect
            pieceUIDs={[row.id]}
            compact
            label="Convert"
          />
        ) : (
          <span>-</span>
        ),
    },
    {
      field: 'actions',
      headerName: 'Actions',
      width: 150,
      renderCell: (row) => (
        <Button
          size="sm"
          title="Move the camera to frame this piece"
          variant="outline"
          onClick={() => handleZoomToPiece(row)}
          className="min-h-7 text-[8px] uppercase"
        >
          Zoom To
        </Button>
      ),
    },
  ]

  // Quick filter: every word must appear in some text column of the row.
  const filterWords = quickFilter
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  const filteredRows = rows.filter((row) => {
    if (conflictedOnly && !row.isConflicted) return false
    if (unsupportedOnly && !row.isUnsupported) return false
    const haystack = columns
      .map((column) => column.text?.(row) ?? '')
      .join(' ')
      .toLowerCase()
    return filterWords.every((word) => haystack.includes(word))
  })
  const sortColumn = sort
    ? columns.find((column) => column.field === sort.field)
    : undefined
  const sortedRows = sortColumn
    ? [...filteredRows].sort((a, b) => {
        const getValue = sortColumn.sortValue ?? sortColumn.text
        const av = getValue?.(a) ?? ''
        const bv = getValue?.(b) ?? ''
        const order =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv))
        return sort?.direction === 'desc' ? -order : order
      })
    : filteredRows
  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const pageRows = sortedRows.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  )
  const selectedSet = new Set(rowSelectionModel)
  const allPageSelected =
    pageRows.length > 0 && pageRows.every((row) => selectedSet.has(row.id))
  const somePageSelected = pageRows.some((row) => selectedSet.has(row.id))
  const toggleRow = (id: string, checked: boolean) =>
    setRowSelectionModel((current) =>
      checked ? [...current, id] : current.filter((rowID) => rowID !== id),
    )
  const togglePage = (checked: boolean) => {
    const pageIDs = pageRows.map((row) => row.id)
    setRowSelectionModel((current) =>
      checked
        ? [...new Set([...current, ...pageIDs])]
        : current.filter((id) => !pageIDs.includes(id)),
    )
  }
  const toggleSort = (field: string) => {
    setSort((current) =>
      current?.field !== field
        ? { field, direction: 'asc' }
        : current.direction === 'asc'
          ? { field, direction: 'desc' }
          : null,
    )
  }

  const handleBulkDelete = () => {
    setPiecePreviews(null)
    // Save the IDs so undo() can re-select them
    pushPendingUndoSelectionRestore(rowSelectionModel)
    // Zundo batching: let the first delete run normally so zundo records the
    // pre-batch snapshot into history, then pause so intermediate deletes are
    // not individually tracked. resume() after the loop collapses everything
    // into a single undo step.
    for (const [i, id] of rowSelectionModel.entries()) {
      if (i === 1) useBoundStore.temporal.getState().pause()
      unpaintTile(String(id))
    }
    if (rowSelectionModel.length > 1) useBoundStore.temporal.getState().resume()
    toggleSelectedPieceID('')
  }
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent fullScreen>
        <DialogHeader className="flex-row items-center justify-between">
          <DialogTitle>
            Pieces Grid ({boardPieces.length} pieces,{' '}
            {Object.keys(pieceCountsByType).length} types)
          </DialogTitle>
          <IconButton aria-label="Close Pieces Grid" onClick={handleClose}>
            <MdClose />
          </IconButton>
        </DialogHeader>
        <DialogBody className="flex flex-col">
          <CommunityContentSwitch
            checked={includeVCContent}
            onCheckedChange={toggleIncludeVCContent}
          />
          {boardPieces.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-end gap-2 pb-2">
                <ControlLabel
                  label="Conflicted only"
                  control={
                    <Checkbox
                      checked={conflictedOnly}
                      onChange={(event) => {
                        setConflictedOnly(event.target.checked)
                        setPage(0)
                      }}
                    />
                  }
                />
                <ControlLabel
                  label="Unsupported only"
                  control={
                    <Checkbox
                      checked={unsupportedOnly}
                      onChange={(event) => {
                        setUnsupportedOnly(event.target.checked)
                        setPage(0)
                      }}
                    />
                  }
                />
                <input
                  type="search"
                  data-slot="input"
                  aria-label="Search"
                  placeholder="Search…"
                  value={quickFilter}
                  onChange={(event) => {
                    setQuickFilter(event.target.value)
                    setPage(0)
                  }}
                  className="min-h-9 w-56 border-0 border-muted-foreground border-b bg-transparent px-1 text-sm outline-none focus:border-primary"
                />
              </div>
              <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border">
                <Table className="table-fixed">
                  <TableHeader className="sticky top-0 z-[1] bg-card">
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          size="sm"
                          aria-label="Select all rows"
                          checked={allPageSelected}
                          indeterminate={somePageSelected && !allPageSelected}
                          onChange={(event) => togglePage(event.target.checked)}
                        />
                      </TableHead>
                      {columns.map((column) => {
                        const sortable = Boolean(column.text)
                        const direction =
                          sort?.field === column.field
                            ? sort.direction
                            : undefined
                        return (
                          <TableHead
                            key={column.field}
                            title={column.description}
                            style={{ width: column.width }}
                            aria-sort={
                              direction === 'asc'
                                ? 'ascending'
                                : direction === 'desc'
                                  ? 'descending'
                                  : undefined
                            }
                            className={cn(
                              column.align === 'center' && 'text-center',
                            )}
                          >
                            {sortable ? (
                              <button
                                type="button"
                                data-slot="button"
                                onClick={() => toggleSort(column.field)}
                                className="inline-flex cursor-pointer items-center gap-1 font-medium hover:text-primary"
                              >
                                {column.headerName}
                                <span aria-hidden className="text-xs">
                                  {direction === 'asc'
                                    ? '↑'
                                    : direction === 'desc'
                                      ? '↓'
                                      : ''}
                                </span>
                              </button>
                            ) : (
                              column.headerName
                            )}
                          </TableHead>
                        )
                      })}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((row) => (
                      <TableRow
                        key={row.id}
                        data-state={
                          selectedSet.has(row.id) ? 'selected' : undefined
                        }
                      >
                        <TableCell>
                          <Checkbox
                            size="sm"
                            aria-label="Select row"
                            checked={selectedSet.has(row.id)}
                            onChange={(event) =>
                              toggleRow(row.id, event.target.checked)
                            }
                          />
                        </TableCell>
                        {columns.map((column) => (
                          <TableCell
                            key={column.field}
                            className={cn(
                              'truncate',
                              column.align === 'center' && 'text-center',
                            )}
                          >
                            {column.renderCell
                              ? column.renderCell(row)
                              : column.text?.(row)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                    {pageRows.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={columns.length + 1}
                          className="py-8 text-center text-muted-foreground"
                        >
                          No pieces match the search.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 py-2 text-sm">
                <span className="text-muted-foreground">Rows per page:</span>
                <SelectField
                  aria-label="Rows per page"
                  size="sm"
                  className="w-24"
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    setPageSize(Number(value))
                    setPage(0)
                  }}
                  options={['10', '25', '50', '100'].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
                <span>
                  {sortedRows.length === 0
                    ? '0–0 of 0'
                    : `${currentPage * pageSize + 1}–${Math.min(
                        (currentPage + 1) * pageSize,
                        sortedRows.length,
                      )} of ${sortedRows.length}`}
                </span>
                <Button
                  size="sm"
                  aria-label="Previous page"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                >
                  ‹
                </Button>
                <Button
                  size="sm"
                  aria-label="Next page"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setPage(currentPage + 1)}
                >
                  ›
                </Button>
              </div>
              <div className="my-2 rounded-lg border border-border bg-accent px-2.5 py-2">
                <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
                  <span className="whitespace-nowrap text-muted-foreground text-xs uppercase leading-tight tracking-widest sm:pt-0.5">
                    Bulk Actions
                  </span>
                  <ConvertTerrainQuickSelect
                    pieceUIDs={rowSelectionModel}
                    label={`Convert Terrain (${rowSelectionModel.length})`}
                    prominent
                    alwaysRender
                    className="mt-0 flex-1"
                  />
                  <Button
                    variant="destructive"
                    onClick={handleBulkDelete}
                    disabled={rowSelectionModel.length === 0}
                    title="Delete the selected pieces"
                    className="min-h-11 whitespace-nowrap px-4.5 font-semibold"
                  >
                    Delete Selected ({rowSelectionModel.length})
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

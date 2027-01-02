import { Select as SelectPrimitive } from '@base-ui/react/select'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useSnackbar } from 'notistack'
import { MdSwapHoriz } from 'react-icons/md'
import { useId, useMemo, useRef } from 'react'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { Pieces } from '../types'
import { hexTerrainColor, svgColors } from '../world/maphex/hexColors'
import {
  formatTerrainLabel,
  getConvertTerrainAvailability,
  startZoneInventoryIDs,
  startZoneInventoryIDSet,
} from './convertTerrainAvailability'

export function useConvertTerrainAvailability(
  selectedPieceIDs: readonly string[],
  compact = false,
) {
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (s) => s.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (s) => s.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (s) => s.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const includeVCContent = useBoundStore((s) => s.includeVCContent)

  return useMemo(
    () =>
      getConvertTerrainAvailability({
        boardPieces,
        selectedPieceIDs,
        setsUsed,
        terrainConstraintSource,
        customConstraintInventory,
        customConstraintInventoryFileName,
        userPieceInventory,
        compact,
        includeVCContent,
      }),
    [
      boardPieces,
      compact,
      customConstraintInventory,
      customConstraintInventoryFileName,
      includeVCContent,
      selectedPieceIDs,
      setsUsed,
      terrainConstraintSource,
      userPieceInventory,
    ],
  )
}

/**
 * Compact inline terrain converter for the SelectedPieceReadout card.
 * Selecting a terrain immediately applies the conversion — no submit step.
 */
export function ConvertTerrainQuickSelect({
  pieceUIDs,
  label = 'Convert terrain',
  compact = false,
  prominent = false,
  alwaysRender = false,
  iconOnly = false,
  className,
  onConvert,
}: {
  pieceUIDs: string[]
  label?: string
  compact?: boolean
  prominent?: boolean
  alwaysRender?: boolean
  /** An icon button of the selected piece panel, there for every selection. */
  iconOnly?: boolean
  className?: string
  onConvert?: () => void
}) {
  const availability = useConvertTerrainAvailability(pieceUIDs, compact)
  const {
    availableTerrains,
    constraintNoticeText,
    disabledMessage,
    hasSetConstraints,
    hasMixedStartZoneSelection,
    isDisabled,
    landPieceInventoryByTerrainAndSize,
    selectedLandPieces,
    selectedStartZonePieces,
    selectedVoidMatPieces,
    showConstraintNotice,
    shouldRender,
    canConvertVoidMatToMarkers,
    canConvertVoidMarkersToMat,
  } = availability
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const toggleIsEditMapDialogOpen = useBoundStore(
    (s) => s.toggleIsEditMapDialogOpen,
  )
  const convertTerrainForPieces = useBoundStore(
    (s) => s.convertTerrainForPieces,
  )
  const convertVoidMatToMarkers = useBoundStore(
    (s) => s.convertVoidMatToMarkers,
  )
  const convertVoidMarkersToMat = useBoundStore(
    (s) => s.convertVoidMarkersToMat,
  )
  const { enqueueSnackbar } = useSnackbar()
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closedByChoiceRef = useRef(false)

  const getFinalFocus = () => {
    if (!closedByChoiceRef.current) return true
    triggerRef.current?.focus({ preventScroll: true })
    triggerRef.current?.blur()
    return false
  }

  const handleChange = (targetInventoryID: string) => {
    if (!targetInventoryID) return

    if (targetInventoryID === Pieces.voidMarker) {
      const markerUIDs = convertVoidMatToMarkers(
        selectedVoidMatPieces.map((piece) => piece.uid),
      )
      if (markerUIDs.length > 0) {
        enqueueSnackbar({
          message: `Converted ${selectedVoidMatPieces.length} Void Mat${selectedVoidMatPieces.length === 1 ? '' : 's'} to ${markerUIDs.length} Void Markers.`,
          variant: 'success',
        })
      }
      onConvert?.()
      return
    }

    if (targetInventoryID === Pieces.voidMat) {
      const matUID = convertVoidMarkersToMat(pieceUIDs)
      if (matUID) {
        enqueueSnackbar({
          message: 'Converted 14 Void Markers to a Void Mat.',
          variant: 'success',
        })
      }
      onConvert?.()
      return
    }

    const isStartZoneTarget = startZoneInventoryIDSet.has(targetInventoryID)
    if (isStartZoneTarget && hasMixedStartZoneSelection) return

    let selectedUIDs: string[]
    let mapping: Record<string, string>
    if (isStartZoneTarget) {
      selectedUIDs = selectedStartZonePieces.map((piece) => piece.uid)
      mapping = Object.fromEntries(
        selectedStartZonePieces
          .filter((piece) => piece.inventoryID !== targetInventoryID)
          .map((piece) => [piece.inventoryID, targetInventoryID]),
      )
    } else {
      const targetBySize =
        landPieceInventoryByTerrainAndSize.get(targetInventoryID)
      if (!targetBySize) return
      selectedUIDs = selectedLandPieces.map((piece) => piece.id)
      mapping = selectedLandPieces.reduce(
        (acc, piece) => {
          const targetForSize = targetBySize.get(piece.pieceSize)
          if (targetForSize && targetForSize !== piece.inventoryID) {
            acc[piece.inventoryID] = targetForSize
          }
          return acc
        },
        {} as Record<string, string>,
      )
    }

    const convertedCount = convertTerrainForPieces({
      selectedUIDs,
      targetInventoryBySourceInventory: mapping,
    })

    if (convertedCount > 0) {
      const targetLabel = isStartZoneTarget
        ? piecesSoFar[targetInventoryID]?.title.replace('Start Zone: ', '')
        : formatTerrainLabel(targetInventoryID)
      enqueueSnackbar({
        message: isStartZoneTarget
          ? `Converted ${convertedCount} start zone${convertedCount === 1 ? '' : 's'} to ${targetLabel}.`
          : `Converted ${convertedCount} tile${convertedCount === 1 ? '' : 's'} to ${targetLabel}.`,
        variant: 'success',
      })
    } else {
      enqueueSnackbar({
        message: isStartZoneTarget
          ? 'No start zones were changed.'
          : 'No tiles were changed.',
        variant: 'info',
      })
    }
    onConvert?.()
  }

  if (!alwaysRender && !iconOnly && !shouldRender) return null
  const labelId = `quick-convert-terrain-label-${id}`
  const textSize = compact
    ? 'text-[9px]'
    : prominent
      ? 'text-xs'
      : 'text-[10px]'
  const itemTextSize = compact ? 'text-[10px]' : 'text-xs'

  return (
    <div
      className={cn('w-full', compact || iconOnly ? 'mt-0' : 'mt-1', className)}
    >
      <span id={labelId} className="sr-only">
        {label}
      </span>
      {/* Always empty: picking a terrain converts at once and resets. */}
      <Select
        value={null}
        onValueChange={(value) => {
          if (typeof value === 'string') handleChange(value)
        }}
        onOpenChange={(_, { reason }) => {
          closedByChoiceRef.current = reason === 'item-press'
        }}
        disabled={isDisabled || (iconOnly && !shouldRender)}
      >
        {iconOnly ? (
          <SimpleTooltip title={label} side="top">
            <SelectPrimitive.Trigger
              ref={triggerRef}
              aria-labelledby={labelId}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <MdSwapHoriz aria-hidden="true" />
            </SelectPrimitive.Trigger>
          </SimpleTooltip>
        ) : (
          <SelectTrigger
            ref={triggerRef}
            aria-labelledby={labelId}
            size="sm"
            className={cn(
              textSize,
              compact ? 'min-h-7 px-2 py-0.5' : undefined,
              prominent && 'min-h-11 rounded-md bg-card',
            )}
          >
            <SelectValue placeholder={label} />
          </SelectTrigger>
        )}
        <SelectContent alignItemWithTrigger={false} finalFocus={getFinalFocus}>
          {isDisabled && (
            <SelectItem value="" disabled className={itemTextSize}>
              {disabledMessage}
            </SelectItem>
          )}
          {availableTerrains.map((terrain) => (
            <SelectItem key={terrain} value={terrain} className={itemTextSize}>
              {formatTerrainLabel(terrain)}
            </SelectItem>
          ))}
          {(canConvertVoidMatToMarkers || canConvertVoidMarkersToMat) && (
            <SelectSeparator />
          )}
          {canConvertVoidMatToMarkers && (
            <SelectItem value={Pieces.voidMarker} className={itemTextSize}>
              Convert to Void Markers
            </SelectItem>
          )}
          {canConvertVoidMarkersToMat && (
            <SelectItem value={Pieces.voidMat} className={itemTextSize}>
              Convert to Void Mat
            </SelectItem>
          )}
          {selectedStartZonePieces.length > 0 &&
            availableTerrains.length > 0 && <SelectSeparator />}
          {selectedStartZonePieces.length > 0 &&
            startZoneInventoryIDs.map((inventoryID) => (
              <SelectItem
                key={inventoryID}
                value={inventoryID}
                disabled={hasMixedStartZoneSelection}
                className={itemTextSize}
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    style={{
                      backgroundColor: useLegacyStartZones
                        ? hexTerrainColor[inventoryID]
                        : svgColors[inventoryID],
                      border: '1px solid rgba(0, 0, 0, 0.25)',
                      borderRadius: useLegacyStartZones ? '50%' : 0,
                      clipPath: useLegacyStartZones
                        ? undefined
                        : 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)',
                      display: 'inline-block',
                      flex: '0 0 12px',
                      height: 12,
                      width: 12,
                    }}
                  />
                  {piecesSoFar[inventoryID]?.title}
                </span>
              </SelectItem>
            ))}
          {showConstraintNotice && (
            <>
              <SelectSeparator />
              <div className="max-w-56 px-4 py-2">
                <span className="mb-1.5 block whitespace-normal text-[0.8em]">
                  {constraintNoticeText}
                </span>
                {hasSetConstraints && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(event) => {
                      event.stopPropagation()
                      toggleIsEditMapDialogOpen(true)
                    }}
                  >
                    Edit Constraints
                  </Button>
                )}
              </div>
            </>
          )}
        </SelectContent>
      </Select>
    </div>
  )
}

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useMediaQuery } from '../hooks/useMediaQuery'
import React from 'react'
import { piecesSoFar } from '../data/pieces'
import { countVoidMarkers } from '../data/voidMat'
import { isPieceOfferedForVC } from '../data/vcContent'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore from '../store/store'
import {
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
  isPenModePieceAvailable,
} from '../utils/terrain-constraints'
import {
  type LaurReconcileDetail,
  countPiecesUsedOnMap,
  reconcileLaurLegacyToStackableUsage,
} from './laurInventoryReconcile'
import { Pieces } from '../types'

const ViewMapInventoryDialog = () => {
  const fullScreen = useMediaQuery('(max-width:900px)')
  // const fullScreen = true
  const toggleIsNewMapDialogOpen = useBoundStore(
    (state) => state.toggleIsNewMapDialogOpen,
  )
  const isDialogOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.viewMapInventory
  const handleClose = () => toggleIsNewMapDialogOpen(false)

  const hexMap = useBoundStore((state) => state.hexMap)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const terrainConstraintSource = useBoundStore(
    (state) => state.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (state) => state.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (state) => state.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((state) => state.userPieceInventory)
  const togglePenMode = useBoundStore((state) => state.togglePenMode)

  const combinedInventory = getEffectiveTerrainConstraintInventory({
    setsUsed: hexMap?.setsUsed ?? [],
    terrainConstraintSource,
    customConstraintInventory,
    userPieceInventory,
  })
  const piecesUsedBeforeReconcile = countPiecesUsedOnMap(
    boardPieces,
    hexMap?.setsUsed,
  )
  const hasConstraints = hasActiveTerrainConstraints({
    setsUsed: hexMap?.setsUsed ?? [],
    terrainConstraintSource,
    customConstraintInventoryFileName,
  })

  const { reconciledUsedInventory, conversionsByStackableID } = hasConstraints
    ? reconcileLaurLegacyToStackableUsage({
        usedInventory: piecesUsedBeforeReconcile,
        availableInventory: combinedInventory,
      })
    : {
        reconciledUsedInventory: piecesUsedBeforeReconcile,
        conversionsByStackableID: {} as Record<string, LaurReconcileDetail>,
      }

  const piecesUsed = { ...reconciledUsedInventory }
  const voidMarkerCount = countVoidMarkers(boardPieces)
  if (voidMarkerCount > 0) piecesUsed[Pieces.voidMarker] = voidMarkerCount

  // Merge all pieceIDs from combinedInventory and piecesUsed
  // VC pieces are listed only with Include VC unit/terrain data on
  const allPieceIDs = Array.from(
    new Set([...Object.keys(combinedInventory), ...Object.keys(piecesUsed)]),
  ).filter((pieceID) => isPieceOfferedForVC(pieceID, includeVCContent))

  // Helper: check if piece is a Start Zone or Glyph
  function isStartZoneOrGlyph(pieceID: string) {
    const title = piecesSoFar[pieceID]?.title?.toLowerCase() || ''
    return title.includes('start zone') || title.includes('glyph')
  }

  // Sort: over-limit, not-allowed, available, depleted, glyphs/start zones at the very end
  const sortedPieceIDs = allPieceIDs.sort((a, b) => {
    const availableA = combinedInventory[a] || 0
    const usedA = piecesUsed[a] || 0
    const isExactA = usedA === availableA && availableA > 0
    const isOverA = usedA > availableA && availableA > 0
    const isNotAllowedA =
      availableA === 0 && usedA > 0 && a !== Pieces.voidMarker
    const isSpecialA = isStartZoneOrGlyph(a)
    const availableB = combinedInventory[b] || 0
    const usedB = piecesUsed[b] || 0
    const isExactB = usedB === availableB && availableB > 0
    const isOverB = usedB > availableB && availableB > 0
    const isNotAllowedB =
      availableB === 0 && usedB > 0 && b !== Pieces.voidMarker
    const isSpecialB = isStartZoneOrGlyph(b)
    // Glyphs/start zones always at the end
    if (isSpecialA && !isSpecialB) return 1
    if (!isSpecialA && isSpecialB) return -1
    // Over-limit first
    if (isOverA && !isOverB) return -1
    if (!isOverA && isOverB) return 1
    // Not-allowed next
    if (isNotAllowedA && !isNotAllowedB) return -1
    if (!isNotAllowedA && isNotAllowedB) return 1
    // Available next
    const isAvailableA = usedA < availableA && availableA > 0
    const isAvailableB = usedB < availableB && availableB > 0
    if (isAvailableA && !isAvailableB) return -1
    if (!isAvailableA && isAvailableB) return 1
    // Depleted (exact) next
    if (isExactA && !isExactB) return -1
    if (!isExactA && isExactB) return 1
    return 0
  })

  return (
    <Dialog
      open={isDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent fullScreen={fullScreen} fullWidth={!fullScreen}>
        <DialogHeader>
          <DialogTitle>View Map Inventory</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div>
            {sortedPieceIDs.map((pieceID) => {
              const available = combinedInventory[pieceID] || 0
              const usedCount = piecesUsed[pieceID] || 0
              const conversion = conversionsByStackableID[pieceID]
              const isOver = usedCount > available && available > 0
              const isExact = usedCount === available && available > 0
              const isNotAllowed =
                available === 0 &&
                usedCount > 0 &&
                pieceID !== Pieces.voidMarker
              const skipAlert = isStartZoneOrGlyph(pieceID) || !hasConstraints
              const piece = piecesSoFar[pieceID]
              const canSetPenMode = Boolean(piece)
              const isAvailable = isPenModePieceAvailable(
                pieceID,
                combinedInventory,
                hasConstraints,
              )
              const disabledReason = !canSetPenMode
                ? 'This piece cannot be selected as a pen mode.'
                : !isAvailable
                  ? 'This piece is not available in the active terrain constraints.'
                  : ''
              let colorClass = 'text-inherit'
              if ((isOver || isNotAllowed) && !skipAlert)
                colorClass = 'text-destructive'
              // MUI yellow[700]
              else if (isExact && !skipAlert) colorClass = 'text-[#fbc02d]'
              return (
                <div
                  key={pieceID}
                  className={`mb-2 flex items-center ${colorClass}`}
                >
                  <SimpleTooltip title={disabledReason}>
                    <span>
                      <button
                        type="button"
                        data-slot="button"
                        disabled={Boolean(disabledReason)}
                        onClick={() => togglePenMode(pieceID)}
                        aria-label={`Set ${piece?.title || pieceID} as pen mode`}
                        className="block cursor-pointer text-left text-inherit disabled:cursor-default"
                      >
                        {piece?.title || pieceID}: {usedCount}{' '}
                        {available > 0 ? `/ ${available}` : ''}
                      </button>
                    </span>
                  </SimpleTooltip>
                  {conversion && (
                    <SimpleTooltip
                      title={`${conversion.converted} ${piecesSoFar[conversion.stackableID]?.title ?? conversion.stackableID} counted as non-stacking usage because ${piecesSoFar[conversion.legacyID]?.title ?? conversion.legacyID} exceeded available constrained inventory.`}
                    >
                      <span
                        style={{
                          marginLeft: 4,
                          fontSize: 10,
                          lineHeight: 1,
                          cursor: 'help',
                          userSelect: 'none',
                        }}
                      >
                        *
                      </span>
                    </SimpleTooltip>
                  )}
                  {isNotAllowed && !skipAlert && (
                    <span style={{ marginLeft: 8, fontWeight: 'bold' }}>
                      (Not allowed by constraints)
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default ViewMapInventoryDialog

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useMediaQuery } from '../hooks/useMediaQuery'
import React from 'react'
import { CommunityContentSwitch } from '../layout/CommunityContentSwitch'
import useBoundStore from '../store/store'
import { getCollectionLandSupply } from '../utils/adaptToCollection'
import {
  DEFAULT_VISIBLE_OPTION_COUNT,
  formatSetKindTotals,
  getPiecesMissingFromCollection,
  getSetsToBuildMapCatalog,
} from '../utils/setsToBuildMap'

const SetsToBuildMapDialog = ({ onClose }: { onClose: () => void }) => {
  const fullScreen = useMediaQuery('(max-width:900px)')
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const setsUsed = useBoundStore((state) => state.hexMap.setsUsed)
  const userPieceInventory = useBoundStore((state) => state.userPieceInventory)
  const objectiveMarkerCount = useBoundStore(
    (state) => state.hexMap.objectiveMarkers?.length ?? 0,
  )

  const includeVCContent = useBoundStore((state) => state.includeVCContent)
  const toggleIncludeVCContent = useBoundStore(
    (state) => state.toggleIncludeVCContent,
  )
  const catalog = React.useMemo(
    () =>
      getSetsToBuildMapCatalog(boardPieces, undefined, {
        includeVCContent,
        setsUsed,
      }),
    [boardPieces, includeVCContent, setsUsed],
  )
  const missingFromCollection = React.useMemo(
    () =>
      getPiecesMissingFromCollection(boardPieces, userPieceInventory, setsUsed),
    [boardPieces, setsUsed, userPieceInventory],
  )
  const collectionSupply = React.useMemo(
    () => getCollectionLandSupply(userPieceInventory),
    [userPieceInventory],
  )
  const [expandedCategories, setExpandedCategories] = React.useState<
    Record<string, boolean>
  >({})

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent fullScreen={fullScreen} fullWidth={!fullScreen}>
        <DialogHeader>
          <DialogTitle>Sets to build this map</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="mb-4">
            <CommunityContentSwitch
              checked={includeVCContent}
              onCheckedChange={toggleIncludeVCContent}
            />
          </div>
          {catalog?.categories.map((category) => {
            const expanded = expandedCategories[category.id] ?? false
            const visibleOptions = expanded
              ? category.options
              : category.options.slice(0, DEFAULT_VISIBLE_OPTION_COUNT)
            return (
              <section
                key={category.id}
                aria-label={category.title}
                className="mb-4"
              >
                <h2 className="m-0 font-medium text-xl leading-relaxed">
                  {category.title}
                </h2>
                {category.reason && (
                  <p className="m-0 text-sm">{category.reason}</p>
                )}
                {visibleOptions.map((option, index) => {
                  const sets = option.sets
                    .map((set) => `${set.count}× ${set.name}`)
                    .join(' + ')
                  const total = formatSetKindTotals(option.sets)
                  return (
                    <p key={`${category.id}-${index}`} className="m-0 text-sm">
                      {sets || 'No terrain set boxes needed'}
                      {total && ` — ${total}`}
                    </p>
                  )
                })}
                {category.approximate && (
                  <p className="m-0 text-sm">Approximate</p>
                )}
                {category.options.length > DEFAULT_VISIBLE_OPTION_COUNT && (
                  <Button
                    size="sm"
                    onClick={() =>
                      setExpandedCategories((current) => ({
                        ...current,
                        [category.id]: !expanded,
                      }))
                    }
                  >
                    {expanded
                      ? 'Show fewer'
                      : `Show ${
                          category.options.length - DEFAULT_VISIBLE_OPTION_COUNT
                        } more`}
                  </Button>
                )}
              </section>
            )
          })}
          {catalog?.notInAnySet.length ? (
            <p className="m-0 text-sm">
              Not in any set:{' '}
              {catalog.notInAnySet
                .map((piece) => `${piece.count}× ${piece.title}`)
                .join(', ')}
            </p>
          ) : null}
          {catalog?.ignored.length ? (
            <p className="m-0 text-muted-foreground text-sm">
              Not counted (generic, start zones, or glyphs):{' '}
              {catalog.ignored
                .map((piece) => `${piece.count}× ${piece.title}`)
                .join(', ')}
            </p>
          ) : null}
          {objectiveMarkerCount > 0 && (
            <p className="m-0 text-muted-foreground text-sm">
              Objective markers: {objectiveMarkerCount} (not counted)
            </p>
          )}
          {collectionSupply.hasAnyPieces && (
            <div className="mt-2">
              <p className="m-0 text-base">
                Missing from your inventory to build this map:
              </p>
              {missingFromCollection.length > 0 ? (
                missingFromCollection.map((piece) => (
                  <p key={piece.inventoryID} className="m-0 text-sm">
                    {piece.count}× {piece.title}
                  </p>
                ))
              ) : (
                <p className="m-0 text-sm">
                  Nothing is missing from your inventory.
                </p>
              )}
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default SetsToBuildMapDialog

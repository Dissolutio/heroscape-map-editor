import { readCommittedState } from '../store/store'
import { Fragment, useLayoutEffect, useMemo, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  anchorAtPoint,
} from '@/components/ui/menu'
import {
  ConvertTerrainQuickSelect,
  useConvertTerrainAvailability,
} from '../controls/ConvertTerrainQuickSelect'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore from '../store/store'
import {
  getSelectionMenuItems,
  selectionMenuActions,
  type SelectionMenuContext,
} from './selectionMenuActions'

export default function SelectionContextMenu({
  anchorPosition,
  context,
  onClose,
}: {
  anchorPosition: { left: number; top: number } | null
  context: SelectionMenuContext
  onClose: () => void
}) {
  const isConvertTerrainPickerOpen =
    useBoundStore((state) => state.currentDialog) === DIALOGS.convertTerrain
  const toggleCurrentDialog = useBoundStore(
    (state) => state.toggleCurrentDialog,
  )
  const terrainAvailability = useConvertTerrainAvailability(
    context.selectedPieceIDs,
  )
  const actionContext: SelectionMenuContext = {
    ...context,
    convertTerrainDisabledReason: terrainAvailability.isDisabled
      ? terrainAvailability.disabledMessage
      : undefined,
    openConvertTerrainPicker: () => toggleCurrentDialog(DIALOGS.convertTerrain),
  }
  const items = getSelectionMenuItems(selectionMenuActions, actionContext)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const anchor = useMemo(
    () =>
      anchorPosition
        ? anchorAtPoint(anchorPosition.left, anchorPosition.top)
        : undefined,
    [anchorPosition],
  )

  useLayoutEffect(() => {
    if (!anchorPosition) return
    const getMenuItems = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not([aria-disabled="true"])',
        ),
      )
    const menuItems = getMenuItems()
    menuItems[0]?.focus()

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      const currentItems = getMenuItems()
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!currentItems.length) return
        const activeIndex = currentItems.indexOf(
          document.activeElement as HTMLElement,
        )
        const direction = event.key === 'ArrowDown' ? 1 : -1
        currentItems[
          (activeIndex + direction + currentItems.length) % currentItems.length
        ]?.focus()
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.key === 'Enter') {
        const activeItem =
          currentItems.find((item) => item === document.activeElement) ??
          currentItems[0]
        activeItem?.click()
        event.preventDefault()
        event.stopPropagation()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [anchorPosition])

  return (
    <>
      <Menu
        open={anchorPosition !== null}
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
      >
        <MenuContent anchor={anchor} aria-label="Piece selection actions">
          {items.map(({ action, enabled, disabledReason }, index) => {
            const previousGroup = items[index - 1]?.action.group
            const title = enabled ? action.tooltip : disabledReason
            return (
              <Fragment key={action.id}>
                {index > 0 && action.group !== previousGroup && (
                  <MenuSeparator />
                )}
                <MenuItem
                  disabled={!enabled}
                  title={title}
                  closeOnClick={false}
                  onClick={() => {
                    if (!enabled) return
                    const current = readCommittedState()
                    action.run({
                      ...actionContext,
                      boardPieces: current.boardPieces,
                      boardHexes: current.boardHexes,
                      selectedPieceIDs: current.selectedPieceIDs,
                    })
                    onClose()
                  }}
                >
                  {action.label}
                </MenuItem>
              </Fragment>
            )
          })}
        </MenuContent>
      </Menu>
      <Dialog
        open={isConvertTerrainPickerOpen}
        onOpenChange={(open) => {
          if (!open) toggleCurrentDialog('')
        }}
      >
        <DialogContent size="xs" fullWidth>
          <DialogHeader>
            <DialogTitle>Convert terrain</DialogTitle>
          </DialogHeader>
          <DialogBody dividers>
            <ConvertTerrainQuickSelect
              pieceUIDs={[...context.selectedPieceIDs]}
              alwaysRender
              onConvert={() => toggleCurrentDialog('')}
            />
          </DialogBody>
          <DialogFooter>
            <Button onClick={() => toggleCurrentDialog('')}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

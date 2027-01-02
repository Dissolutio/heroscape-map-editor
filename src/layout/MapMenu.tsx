import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { IconButton } from '@/components/ui/button'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useMemo, useRef, useState } from 'react'
import {
  MdMenu,
  MdAnalytics,
  MdFavorite,
  MdFeedback,
  MdNewReleases,
  MdEdit,
  MdInventory,
  MdSwapHoriz,
} from 'react-icons/md'
import { FileControlsTab } from '../controls/FileControlsTab'
import { ControlTabsListItemButton as Row } from '../controls/ControlTabsListItemButton'
import { AdaptToCollectionDialog } from '../controls/AdaptToCollectionDialog'
import { ControlsWidthContextProvider } from '../controls/useControlWidth'
import { returnOnBack } from '../hooks/useBackButton'
import useBoundStore from '../store/store'
import type { MapFileState } from '../types'
import { getCollectionLandSupply } from '../utils/adaptToCollection'
import { FeedbackDialog } from './FeedbackDialog'
import { ThanksDialog } from './ThanksDialog'
import { DIALOGS } from './dialogNames'
import { MdGridView, MdChecklist, MdOpenWith } from 'react-icons/md'
import { MapShapeControls } from './MapShapeControls'

type Props = {
  unread: number
  onOpenWhatsNew: () => void
  isResizing: boolean
  setIsResizing: (value: boolean) => void
}

export function MapMenu({
  unread,
  onOpenWhatsNew,
  isResizing,
  setIsResizing,
}: Props) {
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState(false)
  const [thanks, setThanks] = useState(false)
  const [adapt, setAdapt] = useState(false)
  const mapName = useBoundStore((s) => s.hexMap.name)
  const inventory = useBoundStore((s) => s.userPieceInventory)
  const hasInventory = useMemo(
    () => getCollectionLandSupply(inventory).hasAnyPieces,
    [inventory],
  )
  const editMap = useBoundStore((s) => s.toggleIsEditMapDialogOpen)
  const toggleDialog = useBoundStore((s) => s.toggleCurrentDialog)
  const hasConflicts = useBoundStore((s) => s.conflictedPieceUIDs.length > 0)
  const editInventory = useBoundStore((s) => s.toggleIsPieceInventoryDialogOpen)
  const drawerRef = useRef(null)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  const close = () => {
    setOpen(false)
    setIsResizing(false)
  }
  // for rows that open a dialog: the browser's Back comes back to this menu
  const leave = () => {
    close()
    returnOnBack(() => setOpen(true))
  }
  function launch(action: () => void) {
    leave()
    action()
  }
  const logState = () => {
    console.log('🚀 ~ Controls ~ boardHexes:', boardHexes)
    console.log({ boardPieces, hexMap } as MapFileState)
  }
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value)
          if (!value) setIsResizing(false)
        }}
      >
        <DialogTrigger
          render={
            <IconButton
              aria-label="Map menu"
              aria-description={
                unread ? `${unread} unread release notes` : undefined
              }
              title="Map menu"
              className="relative shrink-0 text-2xl"
            />
          }
        >
          <MdMenu />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute right-0 top-0 rounded-full bg-primary px-1 text-xs text-primary-foreground"
            >
              {unread}
            </span>
          )}
        </DialogTrigger>
        <DialogContent
          showCloseButton
          className="inset-y-0 left-0 top-0 h-dvh max-h-dvh w-88 max-w-[92vw] translate-x-0 translate-y-0 rounded-none transition-transform data-starting-style:-translate-x-full data-ending-style:-translate-x-full motion-reduce:transition-none"
        >
          <DialogTitle className="truncate border-b px-5 py-4 pr-14">
            {mapName || 'Map menu'}
          </DialogTitle>
          <nav
            ref={drawerRef}
            aria-label="Map menu"
            className="min-h-0 overflow-y-auto px-2 pb-4 [&_h3]:px-4 [&_h3]:pt-4 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:uppercase [&_h3]:tracking-wide [&_button]:min-h-11 [&_[data-slot=list-item-button]>span:nth-child(2)]:text-sm"
          >
            <ControlsWidthContextProvider containerRef={drawerRef}>
              <h3>File</h3>
              <FileControlsTab onAction={leave} />
              <h3>Map</h3>
              <Row
                primary="Resize / Shift"
                icon={<MdOpenWith />}
                ariaExpanded={isResizing}
                ariaControls="resize-shift-panel"
                onClick={() => launch(() => setIsResizing(!isResizing))}
              />
              <MapShapeControls />
              <Row
                primary="Edit Map Details"
                icon={<MdEdit />}
                onClick={() => launch(() => editMap(true))}
              />
              <Row
                primary="Edit Personal Inventory"
                icon={<MdInventory />}
                onClick={() => launch(() => editInventory(true))}
              />
              <Row
                primary="View Map Inventory"
                icon={<MdChecklist />}
                onClick={() =>
                  launch(() => toggleDialog(DIALOGS.viewMapInventory))
                }
              />
              <Row
                primary="View Pieces Grid"
                icon={<MdGridView />}
                isError={hasConflicts}
                onClick={() =>
                  launch(() => toggleDialog(DIALOGS.viewPiecesGrid))
                }
              />
              <Row
                primary="Analyze Map"
                icon={<MdAnalytics />}
                onClick={() => launch(() => toggleDialog(DIALOGS.analyze))}
              />
              <SimpleTooltip
                title="Add your pieces in the inventory first"
                disabled={hasInventory}
              >
                <span className="block">
                  <Row
                    primary="Adapt to my Collection"
                    icon={<MdSwapHoriz />}
                    disabled={!hasInventory}
                    onClick={() => launch(() => setAdapt(true))}
                  />
                </span>
              </SimpleTooltip>
              <h3>Notifications</h3>
              <Row
                primary="What's new"
                icon={<MdNewReleases />}
                onClick={() => launch(onOpenWhatsNew)}
              />
              <h3>About</h3>
              <Row
                primary="Feedback"
                icon={<MdFeedback />}
                onClick={() => launch(() => setFeedback(true))}
              />
              <Row
                primary="Thank you"
                icon={<MdFavorite />}
                onClick={() => launch(() => setThanks(true))}
              />
              {import.meta.env.DEV && (
                <Row
                  primary="Log state"
                  icon={<MdOpenWith />}
                  onClick={logState}
                />
              )}
            </ControlsWidthContextProvider>
          </nav>
        </DialogContent>
      </Dialog>
      <FeedbackDialog open={feedback} onClose={() => setFeedback(false)} />
      <ThanksDialog open={thanks} onClose={() => setThanks(false)} />
      {adapt && (
        <AdaptToCollectionDialog open onClose={() => setAdapt(false)} />
      )}
    </>
  )
}

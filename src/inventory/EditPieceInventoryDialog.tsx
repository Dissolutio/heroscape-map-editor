import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import InventoryForm from '../controls/InventoryForm'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore from '../store/store'

export const EditPieceInventoryDialog = () => {
  const toggleIsPieceInventoryDialogOpen = useBoundStore(
    (state) => state.toggleIsPieceInventoryDialogOpen,
  )
  const isPieceInventoryDialogOpen =
    useBoundStore((state) => state.currentDialog) ===
    DIALOGS.editPersonalInventory
  const fullScreen = useMediaQuery('(max-width:900px)')
  const handleClose = () => toggleIsPieceInventoryDialogOpen(false)

  return (
    <Dialog
      open={isPieceInventoryDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent fullScreen={fullScreen} fullWidth={!fullScreen}>
        <DialogHeader>
          <DialogTitle>Edit Personal Inventory</DialogTitle>
        </DialogHeader>
        <InventoryForm onClose={handleClose} />
      </DialogContent>
    </Dialog>
  )
}

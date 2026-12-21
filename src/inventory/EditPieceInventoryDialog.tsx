import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import InventoryForm from '../controls/InventoryForm'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore from '../store/store'

export const EditPieceInventoryDialog = () => {
  const toggleIsPieceInventoryDialogOpen = useBoundStore(
    (state) => state.toggleIsPieceInventoryDialogOpen,
  )
  const isPieceInventoryDialogOpen =
    useBoundStore((state) => state.currentDialog) ===
    DIALOGS.editPersonalInventory
  const handleClose = () => toggleIsPieceInventoryDialogOpen(false)

  return (
    <Dialog
      open={isPieceInventoryDialogOpen}
      onOpenChange={(open) => {
        if (!open) handleClose()
      }}
    >
      <DialogContent size="xl" fullWidth>
        <DialogHeader>
          <DialogTitle>Edit Personal Inventory</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <InventoryForm />
        </DialogBody>
        <DialogFooter>
          <Button onClick={handleClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

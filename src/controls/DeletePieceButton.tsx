import { Button } from '@/components/ui/button'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import useBoundStore from '../store/store'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { previewHandlers } from './previewHandlers'

const DeletePieceButton = () => {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const showHotkeyHints = useHotkeyHintVisibility()

  return (
    <Button
      size="sm"
      onClick={deleteSelectedPieces}
      {...previewHandlers(
        () => setPiecePreviews([]),
        () => setPiecePreviews(null),
      )}
      title={showHotkeyHints ? 'Hotkey: delete' : undefined}
      variant="destructive-outline"
      className="min-h-7 px-1 text-[11px]"
    >
      {`Delete Piece${selectedPieceIDs.length > 1 ? 's' : ''}`}
    </Button>
  )
}

export default DeletePieceButton

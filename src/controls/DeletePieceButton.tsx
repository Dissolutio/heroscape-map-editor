import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import useBoundStore from '../store/store'
import { useMuiMediaQuery } from '../layout/useMuiMediaQuery'
import { deleteSelectedPieces } from './deleteSelectedPieces'

const DeletePieceButton = () => {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const {
    // isLargeScreenWidth,
    isSmallScreenWidth,
    // isMediumScreenWidth,
  } = useMuiMediaQuery()
  const setPiecePreviews = useBoundStore((s) => s.setPiecePreviews)
  const showHotkeyHints = useHotkeyHintVisibility()

  return (
    <Button
      // variant='contained'
      // color="error"
      size="sm"
      onClick={deleteSelectedPieces}
      onMouseEnter={() => setPiecePreviews([])}
      onMouseLeave={() => setPiecePreviews(null)}
      onFocus={() => setPiecePreviews([])}
      onBlur={() => setPiecePreviews(null)}
      title={showHotkeyHints ? 'Hotkey: delete' : undefined}
      className={cn(
        'min-h-0 px-1 py-0.5',
        isSmallScreenWidth ? 'text-[10px]' : 'text-xs',
      )}
    >
      {`Delete Piece${selectedPieceIDs.length > 1 ? 's' : ''}`}
    </Button>
  )
}

export default DeletePieceButton

import { Button } from '@/components/ui/button'
import { pickerFamilyFor } from '../../data/buildPickerFamilies'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { shortDockLabel } from './dockLabels'
import { DockTile, type useTapMemory } from './DockTile'
import { MAP_MARKS } from './familyNames'
import type { DockStock } from './useDockStock'

/** With fewer kinds of piece than this, the desktop dock shows them all. */
export const FEW_PIECES = 12

const dockPieces = (stock: Pick<DockStock, 'ids'>) =>
  [...stock.ids].filter((id) => pickerFamilyFor.get(id) !== MAP_MARKS)

/** The kinds of piece on offer. Map marks are always there, so don't count. */
export const countDockPieces = (stock: Pick<DockStock, 'ids'>) =>
  dockPieces(stock).length

/** Desktop, tight terrain: every piece in one row, with no families. */
export function DockFewPieces({
  stock,
  activeID,
  painting,
  taps,
  onMarks,
}: {
  stock: DockStock
  activeID: string
  painting: boolean
  taps: ReturnType<typeof useTapMemory>
  onMarks: () => void
}) {
  return (
    <div className="dock-few">
      {dockPieces(stock).map((id) => (
        <DockTile
          key={id}
          id={id}
          caption={shortDockLabel(id)}
          stock={stock}
          activeID={activeID}
          painting={painting}
          taps={taps}
        />
      ))}
      <Button
        variant="ghost"
        className="stock dock-few-marks"
        data-family={MAP_MARKS}
        onClick={onMarks}
      >
        <PiecePickerIcon id="" family={MAP_MARKS} />
        <span>{MAP_MARKS}</span>
      </Button>
    </div>
  )
}

import { pickerFamilyFor } from '../../data/buildPickerFamilies'
import { piecesSoFar } from '../../data/pieces'
import useBoundStore from '../../store/store'
import { PieceFootprintPreview } from '../PieceFootprintPreview'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { usePieceLevel } from '../usePieceLevel'

export function MarkerHex({
  value,
  style,
}: {
  value: string | number
  style: 'black' | 'white'
}) {
  const black = style === 'black'
  return (
    <svg className="land-marker-hex" viewBox="-12 -12 24 24" aria-hidden="true">
      <polygon
        points="0,-11 9.5,-5.5 9.5,5.5 0,11 -9.5,5.5 -9.5,-5.5"
        fill={black ? '#111' : '#fff'}
        stroke={black ? '#fff' : '#111'}
      />
      <text
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={String(value).length > 2 ? 8 : 12}
        fontWeight="700"
        fill={black ? '#fff' : '#111'}
      >
        {value}
      </text>
    </svg>
  )
}

/** The picture and name of what is selected, or how many. */
function useSelection() {
  const marker = useBoundStore((s) =>
    s.hexMap.objectiveMarkers?.find(
      (item) => item.uid === s.selectedObjectiveMarkerUID,
    ),
  )
  const count = useBoundStore((s) => s.selectedPieceIDs.length)
  const piece = useBoundStore((s) =>
    s.boardPieces.find((item) => s.selectedPieceIDs.includes(item.uid)),
  )
  return { marker, count, piece }
}

export function SelectionPicture() {
  const { marker, count, piece } = useSelection()
  if (marker)
    return <MarkerHex value={marker.content.value} style={marker.style} />
  if (count > 1) return <strong className="land-count">{count}</strong>
  if (!piece) return null
  return pickerFamilyFor.get(piece.inventoryID) === 'Map marks' ? (
    <PiecePickerIcon id={piece.inventoryID} />
  ) : (
    <PieceFootprintPreview
      inventoryID={piece.inventoryID}
      rotation={piece.rotation}
    />
  )
}

export function SelectionCard() {
  const { marker, count, piece } = useSelection()
  const level = usePieceLevel(piece)
  const name = marker
    ? (marker.name ?? `Objective marker ${marker.content.value}`)
    : count > 1
      ? 'pieces selected'
      : piece && (piecesSoFar[piece.inventoryID]?.title ?? piece.inventoryID)
  return (
    <div className="land-selection" data-testid="selection-card">
      <SelectionPicture />
      <span>{name}</span>
      {!marker && count === 1 && piece && <small>Alt {level}</small>}
    </div>
  )
}

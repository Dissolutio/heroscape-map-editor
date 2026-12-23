import {
  GiAnchor,
  GiAncientRuins,
  GiCastle,
  GiMountainCave,
  GiPineTree,
  GiStoneWall,
} from 'react-icons/gi'
import { MdPlace } from 'react-icons/md'
import { pickerFamilyFor } from '../data/buildPickerFamilies'
import { usePieceColor } from './PieceFootprintPreview'

const icons = {
  'Trees and plants': GiPineTree,
  Rocks: GiMountainCave,
  'Laur Wall': GiStoneWall,
  Ruins: GiAncientRuins,
  Fortress: GiCastle,
  'Ship and gear': GiAnchor,
  'Map marks': MdPlace,
}

export function PiecePickerIcon({
  id,
  family = pickerFamilyFor.get(id),
}: {
  id: string
  family?: string
}) {
  const color = usePieceColor(
    family === 'Land' && !/\d$/.test(id) ? `${id}1` : id,
  )
  if (family === 'Land') {
    return (
      <svg aria-hidden="true" className="size-6 shrink-0" viewBox="0 0 24 24">
        <polygon
          points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"
          fill={color}
          stroke="currentColor"
        />
      </svg>
    )
  }
  const Icon = icons[family as keyof typeof icons] ?? MdPlace
  return <Icon aria-hidden="true" className="size-6 shrink-0" />
}

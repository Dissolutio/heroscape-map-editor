import { type ReactNode, useState } from 'react'
import {
  GiAnchor,
  GiAncientRuins,
  GiCastle,
  GiMountainCave,
  GiPineTree,
  GiStoneWall,
} from 'react-icons/gi'
import { MdPlace } from 'react-icons/md'
import {
  buildPickerGroups,
  pickerFamilyFor,
  pickerGlyphs,
} from '../data/buildPickerFamilies'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkerConstants'
import { landIconUrl, pieceIconUrl } from '../data/pieceIcons'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { PiecePrefixes, Pieces } from '../types'
import { hexTerrainColor, svgColors } from '../world/maphex/hexColors'
import { LandTileIcon } from './LandTileIcon'

const icons = {
  'Trees & plants': GiPineTree,
  Outcrops: GiMountainCave,
  'Laur Wall': GiStoneWall,
  Structures: GiAncientRuins,
  Fortress: GiCastle,
  'Ship & Void': GiAnchor,
  'Map marks': MdPlace,
}

/** A land pen mode is a prefix ("g"); its first, smallest piece stands for it. */
const landPieceIDs = new Map(
  buildPickerGroups
    .filter(
      ({ family }) =>
        family === 'Full-height terrain' || family === 'Half-height terrain',
    )
    .flatMap(({ ids }) =>
      ids.slice(0, 1).map((id) => [piecesSoFar[id]?.landPrefix ?? id, id]),
    ),
)

/** Start zones and markers show their number; glyphs their type's color. */
function useMapMark(id: string) {
  const isLegacy = useBoundStore((s) => s.useLegacyStartZones)
  if (id.startsWith(PiecePrefixes.startZone) && id in piecesSoFar) {
    return {
      fill: (isLegacy ? hexTerrainColor : svgColors)[id],
      text: id.slice(PiecePrefixes.startZone.length),
      isCircle: isLegacy,
    }
  }
  if (id === OBJECTIVE_MARKER_PEN_MODE) {
    return { fill: '#111', text: '1', isCircle: false }
  }
  const type = pickerGlyphs.get(id)?.type
  if (id === Pieces.glyphPower || type === 'power') {
    return { fill: hexTerrainColor.glyphPower, text: '?', isCircle: false }
  }
  if (id === Pieces.glyphTreasure || type === 'treasure') {
    return { fill: hexTerrainColor.glyphTreasure, text: '?', isCircle: false }
  }
  if (type) return { fill: '#777', text: '?', isCircle: false }
  return undefined
}

export function PiecePickerIcon({
  id,
  family = pickerFamilyFor.get(id),
}: {
  id: string
  family?: string
}) {
  const graphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const mark = useMapMark(id)
  if (mark) {
    return (
      <svg aria-hidden="true" className="size-6 shrink-0" viewBox="0 0 24 24">
        {mark.isCircle ? (
          <circle cx="12" cy="12" r="11" fill={mark.fill} stroke="#111" />
        ) : (
          <polygon
            points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"
            fill={mark.fill}
            stroke="currentColor"
          />
        )}
        <text
          x="12"
          y="16.5"
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#fff"
          stroke="#111"
          strokeWidth="2.5"
          paintOrder="stroke"
        >
          {mark.text}
        </text>
      </svg>
    )
  }
  // A family's own symbol: a whole hex, or its lower half.
  if (!id && family === 'Half-height terrain') {
    return (
      <svg aria-hidden="true" className="size-6 shrink-0" viewBox="0 0 24 24">
        <polygon
          points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"
          fill="none"
          stroke="currentColor"
        />
        <polygon points="2,12 22,12 22,17.5 12,23 2,17.5" fill="currentColor" />
      </svg>
    )
  }
  if (family === 'Full-height terrain' || family === 'Half-height terrain') {
    // The family's own symbol: a whole hex.
    if (!id) {
      return (
        <svg aria-hidden="true" className="size-6 shrink-0" viewBox="0 0 24 24">
          <polygon
            points="12,1 22,6.5 22,17.5 12,23 2,17.5 2,6.5"
            fill="currentColor"
            stroke="currentColor"
          />
        </svg>
      )
    }
    const landID = landPieceIDs.get(id) ?? id
    const lowIcon = <LandTileIcon id={landID} />
    const landUrl = landIconUrl(landID, graphicsTier)
    if (!landUrl) return lowIcon
    return <PiecePicture key={landUrl} url={landUrl} fallback={lowIcon} />
  }
  const Icon = icons[family as keyof typeof icons] ?? MdPlace
  const url = pieceIconUrl(id, family, includeVC)
  if (!url) return <Icon aria-hidden="true" className="size-6 shrink-0" />
  return (
    <PiecePicture
      key={url}
      url={url}
      isFamily={!id}
      fallback={<Icon className="size-6" />}
    />
  )
}

/** Pictures this page has shown, so a remounted button doesn't blink. */
const loadedUrls = new Set<string>()

/**
 * A picture of the 3D model (docs/icon-studio.md). The fallback holds
 * the same space until the picture has loaded, and stays if it can't.
 */
function PiecePicture({
  url,
  isFamily = false,
  fallback,
}: {
  url: string
  isFamily?: boolean
  fallback: ReactNode
}) {
  const [isLoaded, setIsLoaded] = useState(loadedUrls.has(url))
  return (
    <span
      aria-hidden="true"
      className="piece-picture"
      data-family={isFamily}
      data-loaded={isLoaded}
    >
      {!isLoaded && fallback}
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => {
          loadedUrls.add(url)
          setIsLoaded(true)
        }}
      />
    </span>
  )
}

import { categoryLabel } from '../../data/categoryIcons'
import useBoundStore from '../../store/store'
import { Button } from '@/components/ui/button'
import { useCallback, useRef, useState } from 'react'
import { LuGrid3X3 } from 'react-icons/lu'
import { pickerFamilyNames } from '../../data/buildPickerFamilies'
import { piecesSoFar } from '../../data/pieces'
import { Pieces } from '../../types'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { AllPiecesSheet } from './AllPiecesSheet'
import { allPieceGroups } from './allPieceGroups'
import { dockPieces } from './DockFewPieces'
import { DockTile, type TileProps } from './DockTile'
import { MAP_MARKS, TERRAIN_FAMILIES } from './familyNames'
import type { DockLayout } from './useDockLayout'
import type { DockStock } from './useDockStock'

/**
 * One row: families, then a terrain type or mark group, then its pieces. A
 * tight set of terrain has its pieces beside Map marks instead of in families,
 * and so do the All and Condensed layouts, in two or three rows that scroll
 * together. A button opens the sheet with every piece.
 */
export function PhonePieceRow({
  stock,
  flat,
  layout,
  activeID,
  painting,
}: {
  stock: DockStock
  flat: boolean
  layout: DockLayout
  activeID: string
  painting: boolean
}) {
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const [openedFamily, setFamily] = useState('')
  const showsAll = !flat && layout !== 'categories'
  const family =
    (flat || showsAll) && openedFamily !== MAP_MARKS ? '' : openedFamily
  const [sheetOpen, setSheetOpen] = useState(false)
  const closeSheet = useCallback(() => setSheetOpen(false), [])
  const [heading, setHeading] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  const familyScrollLeft = useRef(0)
  const nestedScrollLeft = useRef(new Map<string, number>())
  function changeLocation(nextFamily: string, nextHeading = '') {
    const row = strip.current
    if (!row) {
      setFamily(nextFamily)
      setHeading(nextHeading)
      return
    }
    if (!family) familyScrollLeft.current = row.scrollLeft
    else if (!heading) nestedScrollLeft.current.set(family, row.scrollLeft)
    const targetSelector = nextHeading
      ? `[data-heading="${CSS.escape(nextHeading)}"]`
      : `[data-family="${CSS.escape(nextFamily || family)}"]`
    const button = row.querySelector<HTMLElement>(targetSelector)
    const x = button?.getBoundingClientRect().x ?? 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduced) {
      for (const child of row.querySelectorAll<HTMLElement>(
        '.stock-family, .stock-category, [data-stock]',
      )) {
        if (!child.contains(button ?? null))
          child.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 95,
            fill: 'forwards',
          })
      }
    }
    const update = () => {
      setFamily(nextFamily)
      setHeading(nextHeading)
      row.scrollLeft = !nextFamily
        ? familyScrollLeft.current
        : nextHeading
          ? 0
          : (nestedScrollLeft.current.get(nextFamily) ?? 0)
      if (!reduced && button)
        requestAnimationFrame(() => {
          const dx = x - button.getBoundingClientRect().x
          button.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
            duration: 205,
            easing: 'ease-out',
          })
        })
    }
    if (reduced || (!nextFamily && !family)) update()
    else window.setTimeout(update, 95)
  }
  const tile = (
    id: string,
    label?: TileProps['label'],
    caption?: TileProps['caption'],
  ) => (
    <DockTile
      key={id}
      id={id}
      label={label}
      caption={caption}
      stock={stock}
      activeID={activeID}
      painting={painting}
      scroller={() => strip.current}
    />
  )
  const visibleGroups = family ? stock.groupsForFamily(family) : []
  const openFamily = (name: string) => {
    const categories = stock
      .groupsForFamily(name)
      .filter((group) => group.heading)
    const only = categories.length === 1 ? categories[0] : undefined
    changeLocation(
      name,
      only && only.ids.length > 1 ? (only.heading ?? '') : '',
    )
  }
  return (
    <div
      className="stock-row"
      data-all={showsAll && !family}
      data-tall={showsAll}
      data-condensed={layout === 'condensed'}
      ref={strip}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
          e.currentTarget.scrollLeft += e.deltaY
      }}
    >
      {!family && flat && dockPieces(stock).map((id) => tile(id))}
      {!family && !flat && (
        <div className="stock-sheet-button">
          <Button
            variant="ghost"
            aria-label="All pieces"
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
          >
            <LuGrid3X3 aria-hidden="true" />
            <span>All</span>
          </Button>
          {showsAll && (
            <Button
              variant="ghost"
              aria-label="Glyphs and markers"
              data-family={MAP_MARKS}
              onClick={() => changeLocation(MAP_MARKS)}
            >
              <PiecePickerIcon id={Pieces.glyphPower} />
              <span>Glyphs</span>
            </Button>
          )}
        </div>
      )}
      {sheetOpen && (
        <AllPiecesSheet
          stock={stock}
          activeID={activeID}
          onMarks={() => changeLocation(MAP_MARKS)}
          onClose={closeSheet}
        />
      )}
      {!family &&
        showsAll &&
        allPieceGroups(stock).flatMap((group) =>
          group.ids.map((id) =>
            tile(
              id,
              undefined,
              layout === 'all' && TERRAIN_FAMILIES.has(group.family)
                ? String(piecesSoFar[id]?.size ?? '')
                : '',
            ),
          ),
        )}
      {!family &&
        (flat ? [MAP_MARKS] : showsAll ? [] : pickerFamilyNames).map((name) => {
          if (!stock.groupsForFamily(name).length) return null
          return (
            <div key={name} className="stock-family">
              <Button
                variant="ghost"
                className="stock family"
                data-family={name}
                onClick={() => openFamily(name)}
              >
                <PiecePickerIcon id="" family={name} />
                {categoryLabel(name, includeVC)}
              </Button>
            </div>
          )
        })}
      {family && (
        <>
          <Button
            variant="ghost"
            className="stock family"
            data-family={family}
            onClick={() =>
              heading ? changeLocation(family, '') : changeLocation('', '')
            }
          >
            <PiecePickerIcon id="" family={family} />‹{' '}
            {heading || categoryLabel(family, includeVC)}
          </Button>
          {!heading &&
            (visibleGroups.some((group) => group.heading)
              ? visibleGroups.map((group) =>
                  group.ids.length === 1 ? (
                    tile(group.ids[0], group.heading ?? group.ids[0])
                  ) : (
                    <Button
                      key={group.heading}
                      variant="ghost"
                      className="stock stock-category"
                      data-heading={group.heading}
                      onClick={() =>
                        changeLocation(family, group.heading ?? '')
                      }
                    >
                      <PiecePickerIcon id={group.ids[0]} family={family} />
                      <span>{group.heading}</span>
                    </Button>
                  ),
                )
              : visibleGroups.flatMap((group) =>
                  group.ids.map((id) => tile(id)),
                ))}
          {heading &&
            visibleGroups
              .find((group) => group.heading === heading)
              ?.ids.map((id) => tile(id))}
        </>
      )}
    </div>
  )
}

import { categoryLabel } from '../../data/categoryIcons'
import useBoundStore from '../../store/store'
import { Button } from '@/components/ui/button'
import { useRef, useState } from 'react'
import { pickerFamilyNames } from '../../data/buildPickerFamilies'
import { PiecePickerIcon } from '../PiecePickerIcon'
import { dockPieces } from './DockFewPieces'
import { DockTile, type TileProps, type useTapMemory } from './DockTile'
import { MAP_MARKS } from './familyNames'
import type { DockStock } from './useDockStock'

/**
 * One row: families, then a terrain type or mark group, then its pieces. A
 * tight set of terrain has its pieces beside Map marks instead of in families.
 */
export function PhonePieceRow({
  stock,
  flat,
  activeID,
  painting,
  taps,
}: {
  stock: DockStock
  flat: boolean
  activeID: string
  painting: boolean
  taps: ReturnType<typeof useTapMemory>
}) {
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const [openedFamily, setFamily] = useState('')
  const family = flat && openedFamily !== MAP_MARKS ? '' : openedFamily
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
  const tile = (id: string, label?: TileProps['label']) => (
    <DockTile
      key={id}
      id={id}
      label={label}
      stock={stock}
      activeID={activeID}
      painting={painting}
      taps={taps}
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
      ref={strip}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
          e.currentTarget.scrollLeft += e.deltaY
      }}
    >
      {!family && flat && dockPieces(stock).map((id) => tile(id))}
      {!family &&
        (flat ? [MAP_MARKS] : pickerFamilyNames).map((name) => {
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

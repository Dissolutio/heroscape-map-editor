import { createElement, type RefObject, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { pickerFamilyFor } from '../../data/buildPickerFamilies'
import { PiecePickerIcon } from '../PiecePickerIcon'

/** A piece put back flies to its own tile, or to its family's button. */
export function useDockReturn(dock: RefObject<HTMLElement>) {
  useEffect(() => {
    const back = (event: Event) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const { x, y, id, index } = (event as CustomEvent).detail
      const target =
        document.querySelector<HTMLElement>(
          `[data-stock="${CSS.escape(id)}"]`,
        ) ??
        document.querySelector<HTMLElement>(
          `[data-family="${pickerFamilyFor.get(id)}"]`,
        ) ??
        dock.current
      if (!target) return
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const rect = target.getBoundingClientRect()
      const ghost = document.createElement('div')
      ghost.className = 'return-piece'
      const picture = createRoot(ghost)
      picture.render(createElement(PiecePickerIcon, { id }))
      document.body.append(ghost)
      const endX = Math.min(
        innerWidth - 40,
        Math.max(40, rect.x + rect.width / 2),
      )
      const flight = ghost.animate(
        [
          { transform: `translate(${x + index * 12}px,${y}px)` },
          { transform: `translate(${endX}px,${rect.y + 30}px) scale(.45)` },
        ],
        { duration: 320, easing: 'ease-in', fill: 'forwards' },
      )
      flight.onfinish = () => {
        picture.unmount()
        ghost.remove()
        target.animate([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], 220)
      }
    }
    window.addEventListener('dock-return', back)
    return () => window.removeEventListener('dock-return', back)
  }, [dock])
}

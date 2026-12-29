import { createElement, type RefObject, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { pickerFamilyFor } from '../../data/buildPickerFamilies'
import type { AddedPiece } from '../../utils/addedPieces'
import { hideUntilLanded } from '../../world/arrivingPieces'
import { getScreenPoint } from '../../world/drag/dragController'
import { flyToDock, MAX_FLIGHTS } from '../flyToDock'
import { PiecePickerIcon } from '../PiecePickerIcon'

const FLIGHT_MS = 320
/** The piece is drawn a moment before its picture goes, so it never blinks. */
const LANDED_MS = 280

const inView = (value: number, size: number) =>
  Math.min(size - 40, Math.max(40, value))

function fly(
  id: string,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
) {
  const ghost = document.createElement('div')
  ghost.className = 'return-piece'
  const picture = createRoot(ghost)
  picture.render(createElement(PiecePickerIcon, { id }))
  document.body.append(ghost)
  const flight = ghost.animate(frames, {
    duration: FLIGHT_MS,
    fill: 'forwards',
    ...options,
  })
  return (onLanded?: () => void) => {
    flight.onfinish = () => {
      picture.unmount()
      ghost.remove()
      onLanded?.()
    }
  }
}

/**
 * A deleted piece flies to its own tile, or to its family's button. Undo and
 * redo do the same for the pieces they take away, and fly the ones they bring
 * back out to their places on the map.
 */
export function useDockReturn(dock: RefObject<HTMLElement>) {
  useEffect(() => {
    const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
    const tileFor = (id: string) =>
      document.querySelector<HTMLElement>(`[data-stock="${CSS.escape(id)}"]`) ??
      document.querySelector<HTMLElement>(
        `[data-family="${pickerFamilyFor.get(id)}"]`,
      ) ??
      dock.current
    const atTile = (rect: DOMRect) =>
      `translate(${inView(rect.x + rect.width / 2, innerWidth)}px,${rect.y + 30}px) scale(.45)`

    const back = (event: Event) => {
      if (still()) return
      const { x, y, id, index } = (event as CustomEvent).detail
      const target = tileFor(id)
      if (!target) return
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      fly(
        id,
        [
          { transform: `translate(${x + index * 12}px,${y}px)` },
          { transform: atTile(target.getBoundingClientRect()) },
        ],
        { easing: 'ease-in' },
      )(() =>
        target.animate([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], 220),
      )
    }

    const leave = (event: Event) => {
      if (still()) return
      const flying: string[] = []
      for (const { uid, id, hex } of (event as CustomEvent<AddedPiece[]>)
        .detail) {
        const point = getScreenPoint(hex)
        const from = tileFor(id)
        if (!point?.visible || !from) continue
        fly(
          id,
          [
            { transform: atTile(from.getBoundingClientRect()) },
            { transform: `translate(${point.x}px,${point.y}px)` },
          ],
          { easing: 'ease-out' },
        )()
        flying.push(uid)
        if (flying.length === MAX_FLIGHTS) break
      }
      if (flying.length) hideUntilLanded(flying, LANDED_MS)
    }
    const recall = (event: Event) =>
      flyToDock((event as CustomEvent<AddedPiece[]>).detail)

    window.addEventListener('dock-return', back)
    window.addEventListener('dock-recall', recall)
    window.addEventListener('dock-leave', leave)
    return () => {
      window.removeEventListener('dock-return', back)
      window.removeEventListener('dock-recall', recall)
      window.removeEventListener('dock-leave', leave)
    }
  }, [dock])
}

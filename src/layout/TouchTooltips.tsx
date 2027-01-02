import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import useBoundStore from '../store/store'
import { triggerHaptic } from '../utils/haptics'
import {
  HOLD_MS,
  HOLD_SLOP_PX,
  LINGER_MS,
  pickTipText,
  placeTip,
} from '../utils/touchTip'

const CONTROLS =
  'button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], [role="radio"], [role="switch"]'

/** The control under the finger. Disabled buttons let touches through. */
function findControl(target: Element, x: number, y: number) {
  return (
    target.closest(CONTROLS) ??
    Array.from(target.querySelectorAll('button:disabled')).find((button) => {
      const box = button.getBoundingClientRect()
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
    })
  )
}

type Tip = { text: string; x: number; y: number }

type Press = Tip & {
  id: number
  link: boolean
  shown: boolean
  dragged: boolean
}

/**
 * Holding a finger still on a button shows what it does, without pressing it.
 * Mounted once. Put `data-no-touch-tip` on what already acts on a hold.
 */
export function TouchTooltips() {
  const [tip, setTip] = useState<Tip | null>(null)
  const bubble = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let press: Press | null = null
    let holdTimer: number | undefined
    let hideTimer: number | undefined
    // the click that would follow a hold
    let swallowClick = false

    const hide = () => {
      window.clearTimeout(hideTimer)
      setTip(null)
    }
    const drop = () => {
      window.clearTimeout(holdTimer)
      if (press?.shown) hideTimer = window.setTimeout(hide, LINGER_MS)
      press = null
    }
    const onDown = (event: PointerEvent) => {
      window.clearTimeout(holdTimer)
      hide()
      press = null
      swallowClick = false
      if (event.pointerType !== 'touch' || !event.isPrimary) return
      if (!(event.target instanceof Element)) return
      const { clientX: x, clientY: y } = event
      const control = findControl(event.target, x, y)
      if (!control || control.closest('[data-no-touch-tip]')) return
      const text = pickTipText({
        title: control.getAttribute('title'),
        tooltip: control
          .closest('[data-touch-tip]')
          ?.getAttribute('data-touch-tip'),
        label: control.getAttribute('aria-label'),
      })
      if (!text) return
      const next: Press = {
        id: event.pointerId,
        link: control.matches('a[href]'),
        shown: false,
        dragged: false,
        text,
        x,
        y,
      }
      press = next
      holdTimer = window.setTimeout(() => {
        next.shown = true
        swallowClick = true
        setTip({ text, x, y })
        triggerHaptic('tooltip', useBoundStore.getState().isVibrationEnabled)
      }, HOLD_MS)
    }
    const onMove = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id || press.dragged) return
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y)
      if (moved <= HOLD_SLOP_PX) return
      if (!press.shown) return drop()
      // a drag from here on, so its release has to get through
      press.dragged = true
      hide()
    }
    const onUp = (event: PointerEvent) => {
      if (!press || event.pointerId !== press.id) return
      if (!press.shown) return drop()
      // some buttons act on the release itself, not on a click
      if (!press.dragged) event.stopPropagation()
    }
    // comes after pointerup; stopping it also stops the mouse events and click
    const onTouchEnd = (event: TouchEvent) => {
      if (!press?.shown) return
      if (event.cancelable) event.preventDefault()
      if (press.dragged) press = null
      else drop()
    }
    const onClick = (event: MouseEvent) => {
      if (!swallowClick || event.detail === 0) return
      swallowClick = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const onContextMenu = (event: MouseEvent) => {
      if (press && !press.link) event.preventDefault()
    }

    const listeners = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', drop],
      ['touchend', onTouchEnd],
      ['click', onClick],
      ['contextmenu', onContextMenu],
    ] as [string, EventListener][]
    const options = { capture: true, passive: false }
    for (const [type, listener] of listeners) {
      window.addEventListener(type, listener, options)
    }
    return () => {
      window.clearTimeout(holdTimer)
      window.clearTimeout(hideTimer)
      for (const [type, listener] of listeners) {
        window.removeEventListener(type, listener, options)
      }
    }
  }, [])

  useLayoutEffect(() => {
    const element = bubble.current
    if (!tip || !element) return
    const { left, top } = placeTip(
      tip,
      { width: element.offsetWidth, height: element.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    )
    element.style.left = `${left}px`
    element.style.top = `${top}px`
  }, [tip])

  if (!tip) return null
  return createPortal(
    <div
      ref={bubble}
      data-slot="touch-tip"
      role="tooltip"
      className="pointer-events-none fixed top-0 left-0 z-[1600] w-max max-w-[min(300px,calc(100vw-1rem))] rounded-md bg-tooltip px-3 py-2 font-medium text-sm text-tooltip-foreground leading-snug shadow-md"
    >
      {tip.text}
    </div>,
    document.body,
  )
}

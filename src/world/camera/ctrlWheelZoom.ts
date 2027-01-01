/**
 * Makes Ctrl + scroll zoom exactly like a plain scroll. Browsers also report a
 * trackpad pinch as Ctrl + scroll, with tiny steps, so camera-controls makes
 * every such step ten times bigger. Only a pinch should get that: then the Ctrl
 * key itself isn't down. (Cmd + scroll was never affected.)
 */
export function installCtrlWheelZoom(element: HTMLElement) {
  let isCtrlDown = false
  const onKey = (event: KeyboardEvent) => {
    isCtrlDown = event.ctrlKey
  }
  const onBlur = () => {
    isCtrlDown = false
  }
  // Our own wheel handlers listen on the window, so they have seen the real key.
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey && isCtrlDown)
      Object.defineProperty(event, 'ctrlKey', { value: false })
  }
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('keyup', onKey, true)
  window.addEventListener('blur', onBlur)
  element.addEventListener('wheel', onWheel, { capture: true })
  return () => {
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('keyup', onKey, true)
    window.removeEventListener('blur', onBlur)
    element.removeEventListener('wheel', onWheel, { capture: true })
  }
}

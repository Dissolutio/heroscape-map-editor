/** The desktop app on Linux, and GNOME Web. */
const isWebKitGtk =
  typeof navigator !== 'undefined' &&
  /Linux/.test(navigator.userAgent) &&
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrom|Android/.test(navigator.userAgent)

/** camera-controls zooms 3 times as far per scroll on a Mac, for its trackpads. */
const TRACKPAD_FACTOR = 3

/**
 * How far to zoom for a scroll in WebKitGTK. One notch of a mouse wheel is
 * always 120 in `wheelDelta`; its `deltaY` is smaller than in other browsers,
 * and shrinks with the window. A trackpad sends parts of a notch.
 */
export function getWebKitGtkZoomDelta({
  deltaY,
  wheelDelta,
}: {
  deltaY: number
  wheelDelta: number
}) {
  const isMouseWheel = wheelDelta !== 0 && wheelDelta % 120 === 0
  return isMouseWheel ? -wheelDelta : deltaY * TRACKPAD_FACTOR
}

export function installLinuxTrackpadZoom(element: HTMLElement) {
  if (!isWebKitGtk) return () => undefined
  const onWheel = (event: WheelEvent) => {
    const { wheelDelta } = event as WheelEvent & { wheelDelta: number }
    const value = getWebKitGtkZoomDelta({ deltaY: event.deltaY, wheelDelta })
    Object.defineProperty(event, 'deltaY', { value })
  }
  element.addEventListener('wheel', onWheel, { capture: true })
  return () => element.removeEventListener('wheel', onWheel, { capture: true })
}

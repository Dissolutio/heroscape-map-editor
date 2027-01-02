/** Screen pixels, from the top left of the map. */
export type ScreenRect = {
  left: number
  top: number
  right: number
  bottom: number
}

type Size = { width: number; height: number }

const LABEL_GAP = 8
const VIEW_GAP = 8

/**
 * Where the message about a placement goes: wholly inside the view, and off
 * the piece and the hex being pointed at. When the piece leaves no room, only
 * the pointed hex is kept clear.
 */
export function placeLabel({
  footprint,
  pointed,
  label,
  view,
}: {
  footprint: ScreenRect
  pointed: ScreenRect
  label: Size
  view: Size
}): { left: number; top: number } {
  const clamp = (value: number, size: number, room: number) =>
    Math.max(VIEW_GAP, Math.min(value, room - size - VIEW_GAP))
  const pointer = {
    x: (pointed.left + pointed.right) / 2,
    y: (pointed.top + pointed.bottom) / 2,
  }
  const distance = ({ left, top }: { left: number; top: number }) =>
    Math.hypot(
      left + label.width / 2 - pointer.x,
      top + label.height / 2 - pointer.y,
    )
  const around = (rect: ScreenRect) => {
    const centerX = (rect.left + rect.right - label.width) / 2
    const centerY = (rect.top + rect.bottom - label.height) / 2
    return [
      { left: centerX, top: rect.top - label.height - LABEL_GAP },
      { left: rect.right + LABEL_GAP, top: centerY },
      { left: centerX, top: rect.bottom + LABEL_GAP },
      { left: rect.left - label.width - LABEL_GAP, top: centerY },
    ].map(({ left, top }) => ({
      left: clamp(left, label.width, view.width),
      top: clamp(top, label.height, view.height),
    }))
  }
  const isClear = (
    { left, top }: { left: number; top: number },
    rect: ScreenRect,
  ) =>
    left + label.width <= rect.left ||
    left >= rect.right ||
    top + label.height <= rect.top ||
    top >= rect.bottom

  for (const avoided of [[footprint, pointed], [pointed]]) {
    const clear = avoided
      .flatMap(around)
      .filter((spot) => avoided.every((rect) => isClear(spot, rect)))
      .sort((first, second) => distance(first) - distance(second))
    if (clear[0]) return clear[0]
  }
  return { left: VIEW_GAP, top: VIEW_GAP }
}

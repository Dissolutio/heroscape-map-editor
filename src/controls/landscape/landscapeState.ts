/** What the landscape strip shows. The first that applies wins. */
export function getStripState({
  dragging,
  boxing,
  resizing,
  selected,
  marker,
}: {
  dragging: boolean
  boxing: boolean
  resizing: boolean
  selected: boolean
  marker: boolean
}) {
  if (dragging) return 'drag'
  if (boxing) return 'box'
  if (resizing) return 'resize'
  if (selected) return 'selected'
  return marker ? 'marker' : 'pieces'
}

/** With pieces selected, Multi-select takes the place of Paint and Pick. */
export function toolsForSelection<T extends { name: string }>(
  tools: T[],
  multiSelect: T,
) {
  const kept = tools.filter(
    ({ name }) => name !== 'Paint' && name !== 'Pick from map',
  )
  const box = kept.findIndex(({ name }) => name === 'Box select')
  kept.splice(box < 0 ? kept.length : box, 0, multiSelect)
  return kept
}

/** The view switch at the top and the tool column at the left, in pixels. */
const COVERED = { top: 52, left: 68 }

/**
 * Room to leave around a `width` by `depth` map, in its own units, so that
 * fitting it into a `viewWidth` by `viewHeight` canvas keeps it clear of what
 * floats over the map. Sides get the same room, to keep the map centered.
 */
export function getFitPadding(
  { width, depth }: { width: number; depth: number },
  { viewWidth, viewHeight }: { viewWidth: number; viewHeight: number },
  leftHanded = false,
) {
  const sideCount = leftHanded ? 3 : 2
  const free = {
    x: viewWidth - sideCount * COVERED.left,
    y: viewHeight - COVERED.top,
  }
  if (free.x <= 0 || free.y <= 0 || width <= 0 || depth <= 0) return {}
  const scale = Math.max(width / free.x, depth / free.y)
  const side = COVERED.left * scale
  return {
    paddingTop: COVERED.top * scale,
    paddingLeft: side,
    paddingRight: leftHanded ? side * 2 : side,
  }
}

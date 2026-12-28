// The viewing level is not saved with the map or the settings. It is kept for
// this tab only, so that reloading the page does not lose the person's place.
const KEY = 'viewingLevel'
let isFirstMap = true

export function rememberViewingLevel(mapID: string, level: number) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ mapID, level }))
  } catch {
    // Storage is blocked or full: a reload starts at the top level.
  }
}

/**
 * The level to open the page's first map at after a reload, if it is the map
 * that was being viewed. Undefined for every map after the first.
 */
export function takeReloadViewingLevel(mapID: string): number | undefined {
  if (!isFirstMap) return undefined
  isFirstMap = false
  try {
    const [navigation] = performance.getEntriesByType('navigation')
    if ((navigation as PerformanceNavigationTiming)?.type !== 'reload') {
      return undefined
    }
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    return saved?.mapID === mapID && typeof saved.level === 'number'
      ? saved.level
      : undefined
  } catch {
    return undefined
  }
}

import { useMediaQuery } from '../../hooks/useMediaQuery'
import { PHONE_DOCK_QUERY } from './layout'
import { forgetDockMemory, useDockMemory } from './useDockMemory'

export type DockLayout = 'categories' | 'all' | 'condensed'

/** Narrower, the desktop dock's switch has no room beside the level. */
const SWITCH_QUERY = '(width >= 840px)'

const KEYS = {
  desktop: { free: 'dock-layout', limited: 'dock-layout-limited' },
  phone: { free: 'dock-layout-phone', limited: 'dock-layout-phone-limited' },
} as const

const asLayout = (value: string, otherwise: DockLayout): DockLayout =>
  value === 'categories' || value === 'all' || value === 'condensed'
    ? value
    : otherwise

/**
 * Categories explain the pieces to someone new. A map limited to terrain sets
 * has fewer, so it starts with all of them. A choice is remembered apart for
 * each of the two, and for phones, where it is made in Settings.
 */
export function useDockLayout(constrained: boolean) {
  const phone = useMediaQuery(PHONE_DOCK_QUERY)
  const hasSwitch = useMediaQuery(SWITCH_QUERY) && !phone
  const keys = phone ? KEYS.phone : KEYS.desktop
  const [free, setFree] = useStoredLayout(keys.free, 'categories')
  const [limited, setLimited] = useStoredLayout(keys.limited, 'all')
  return {
    hasSwitch,
    layout: !phone && !hasSwitch ? 'categories' : constrained ? limited : free,
    setLayout: constrained ? setLimited : setFree,
  } as const
}

function useStoredLayout(key: string, otherwise: DockLayout) {
  const [value, setValue] = useDockMemory(key, otherwise)
  return [asLayout(value, otherwise), setValue] as const
}

export const resetDockLayouts = () =>
  forgetDockMemory(Object.values(KEYS).flatMap((keys) => Object.values(keys)))

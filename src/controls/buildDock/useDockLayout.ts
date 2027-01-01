import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useDockMemory } from './useDockMemory'

export type DockLayout = 'categories' | 'all' | 'condensed'

/** Narrower, the switch has no room beside the level. */
const SWITCH_QUERY = '(width >= 840px)'

const asLayout = (value: string, otherwise: DockLayout): DockLayout =>
  value === 'categories' || value === 'all' || value === 'condensed'
    ? value
    : otherwise

/**
 * Categories explain the pieces to someone new. A map limited to terrain sets
 * has fewer, so it starts with all of them. A choice is remembered apart for
 * each of the two.
 */
export function useDockLayout(constrained: boolean) {
  const hasRoom = useMediaQuery(SWITCH_QUERY)
  const [free, setFree] = useDockMemory('dock-layout', 'categories')
  const [limited, setLimited] = useDockMemory('dock-layout-limited', 'all')
  return {
    hasRoom,
    layout: !hasRoom
      ? 'categories'
      : constrained
        ? asLayout(limited, 'all')
        : asLayout(free, 'categories'),
    setLayout: constrained ? setLimited : setFree,
  } as const
}

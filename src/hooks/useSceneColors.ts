import { DEFAULT_LOOK_SETTINGS } from '../data/lookSettings'
import useBoundStore from '../store/store'
import { useResolvedTheme } from './useResolvedTheme'

export function useSceneColors() {
  const look = useBoundStore((s) => s.lookSettings)
  const dark = useResolvedTheme() === 'dark'
  return {
    backgroundColor:
      dark &&
      !look.customBackgroundColor &&
      look.backgroundColor === DEFAULT_LOOK_SETTINGS.backgroundColor
        ? '#202925'
        : look.backgroundColor,
    tableColor:
      dark &&
      !look.customTableColor &&
      look.tableColor === DEFAULT_LOOK_SETTINGS.tableColor
        ? '#354139'
        : look.tableColor,
  }
}

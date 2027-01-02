import useBoundStore from '../store/store'
import { useMediaQuery } from './useMediaQuery'

export function useResolvedTheme() {
  const theme = useBoundStore((s) => s.theme)
  const darkSystem = useMediaQuery('(prefers-color-scheme: dark)')
  return theme === 'system' ? (darkSystem ? 'dark' : 'light') : theme
}

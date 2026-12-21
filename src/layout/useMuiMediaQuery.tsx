import { useMediaQuery } from '../hooks/useMediaQuery'

/**
 * Screen-size flags used by the layout. (The name is historical: it no longer
 * uses MUI.)
 */
export const useMuiMediaQuery = () => {
  const isLargeScreenWidth = useMediaQuery('(min-width:1000px)')
  const isSmallScreenWidth = useMediaQuery('(max-width:600px)')
  const isShortScreen = useMediaQuery(
    '(min-width:601px) and (max-height:500px)',
  )
  const isMediumWidth = useMediaQuery('(max-width:999px)')
  const isMediumScreenWidth = !isSmallScreenWidth && isMediumWidth

  const isLandscapeOrientation = useMediaQuery('(orientation: landscape)')
  const isSmallScreenLandscapeOrientation =
    isMediumWidth && isLandscapeOrientation
  const isSideControls = isLandscapeOrientation || isMediumScreenWidth
  return {
    isLargeScreenWidth,
    isSmallScreenWidth,
    isShortScreen,
    isMediumScreenWidth,
    isLandscapeOrientation,
    isSmallScreenLandscapeOrientation,
    isSideControls,
  }
}

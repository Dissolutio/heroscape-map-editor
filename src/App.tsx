import * as Sentry from '@sentry/react'
import { SnackbarProvider } from 'notistack'
import { Suspense, useState } from 'react'
import { Redirect, Route, Switch } from 'wouter'

import { TooltipProvider } from './components/ui/tooltip'
import { EventProvider } from './hooks/useEvent'
import CrashFallback from './layout/CrashFallback'
import ErrorPage from './layout/ErrorPage'
import './styles/globals.css'
import './layout/index.css'
import { ROUTES } from './ROUTES'
import HomePage from './layout/HomePage'
import { TouchTooltips } from './layout/TouchTooltips'
import { useMuiMediaQuery } from './layout/useMuiMediaQuery'
import { lazyWithRetry, reloadOnceForChunkError } from './utils/lazyWithRetry'

// This developer-only preview is not reachable from the editor menus and its
// geometry/Three.js code stays in a separate route chunk.
const FlatPreviewPage = lazyWithRetry(
  () => import('./flat-tiles/FlatPreviewPage'),
)

// Development only (docs/icon-studio.md): the production build drops both the
// route and the page.
const IconStudioPage = import.meta.env.DEV
  ? lazyWithRetry(() => import('./icon-studio/IconStudioPage'))
  : null

const RootPage = () => {
  return <Redirect to={ROUTES.heroscapeHome} />
}

const App = () => {
  const [snackbarRoot, setSnackbarRoot] = useState<HTMLDivElement | null>(null)
  const {
    isSmallScreenWidth,
    isSmallScreenLandscapeOrientation,
    isMediumScreenWidth,
  } = useMuiMediaQuery()
  const snackbarFontSize =
    isSmallScreenLandscapeOrientation || isSmallScreenWidth
      ? 10
      : isMediumScreenWidth
        ? 12
        : 20
  return (
    <Sentry.ErrorBoundary
      fallback={CrashFallback}
      onError={(error) => {
        // stale-deployment chunk failures manifest as hook-order crashes (React #310); reload once to recover
        reloadOnceForChunkError(error)
      }}
    >
      <EventProvider>
        <TooltipProvider>
          <TouchTooltips />
          <SnackbarProvider
            domRoot={snackbarRoot ?? undefined}
            classes={{ containerRoot: 'snackbar-container' }}
            dense
            style={{
              maxWidth: '100vw',
              fontSize: snackbarFontSize,
            }}
            anchorOrigin={{ horizontal: 'center', vertical: 'top' }}
            maxSnack={3}
            autoHideDuration={3000}
          >
            <Switch>
              <Route path={ROUTES.root} component={RootPage} />
              <Route path={`${ROUTES.heroscapeHome}`}>
                {() => <HomePage setSnackbarRoot={setSnackbarRoot} />}
              </Route>
              <Route path={ROUTES.flatPreview}>
                <Suspense fallback={<div>Loading flat-tile preview...</div>}>
                  <FlatPreviewPage />
                </Suspense>
              </Route>
              {IconStudioPage && (
                <Route path="/icon-studio">
                  <Suspense fallback={<div>Loading icon studio...</div>}>
                    <IconStudioPage />
                  </Suspense>
                </Route>
              )}

              {/* Default route in a switch */}
              <Route>
                <ErrorPage />
              </Route>
            </Switch>
          </SnackbarProvider>
        </TooltipProvider>
      </EventProvider>
    </Sentry.ErrorBoundary>
  )
}

export default App

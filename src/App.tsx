import * as Sentry from '@sentry/react'
import { SnackbarProvider } from 'notistack'
import { Redirect, Route, Switch } from 'wouter'
import { useState } from 'react'

import { TooltipProvider } from './components/ui/tooltip'
import { EventProvider } from './hooks/useEvent'
import CrashFallback from './layout/CrashFallback'
import ErrorPage from './layout/ErrorPage'
import './styles/globals.css'
import './layout/index.css'
import { ROUTES } from './ROUTES'
import HomePage from './layout/HomePage'
import { useMuiMediaQuery } from './layout/useMuiMediaQuery'
import { reloadOnceForChunkError } from './utils/lazyWithRetry'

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

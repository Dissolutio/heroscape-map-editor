import { Button } from '@/components/ui/button'
import * as Sentry from '@sentry/react'
import { useEffect, useState } from 'react'
import useBoundStore from '../store/store'
import {
  buildLoadTimeoutReport,
  claimLoadTimeoutReport,
  startLoadWatchdog,
} from './threeDLoadWatchdog'

function reportLoadTimeout() {
  if (!claimLoadTimeoutReport()) return
  const report = buildLoadTimeoutReport(document.createElement('canvas'))
  Sentry.captureMessage('3D view did not finish loading', {
    level: 'warning',
    tags: {
      webgl: report.webglSupported ? 'supported' : 'unsupported',
      webglRenderer: report.renderer ?? 'unavailable',
    },
    contexts: { threeDLoadTimeout: report },
  })
}

/**
 * Suspense fallback for the lazy 3D view. Shows "Loading page..." and, if
 * the 3D view still hasn't loaded after the watchdog timeout, offers the 2D
 * view instead (issue #379).
 */
export default function ThreeDLoadingFallback() {
  const [isTimedOut, setIsTimedOut] = useState(false)

  useEffect(() => startLoadWatchdog(() => setIsTimedOut(true)), [])

  useEffect(() => {
    if (isTimedOut) reportLoadTimeout()
  }, [isTimedOut])

  if (!isTimedOut) return <div>Loading page...</div>

  return (
    <div
      data-testid="3d-load-timeout"
      role="alert"
      className="flex h-full items-center justify-center bg-background p-6 text-foreground"
    >
      <div className="flex max-w-[560px] flex-col items-center gap-4 text-center">
        <p className="m-0">
          3D couldn't start on this computer. 2D and PDF still work.
        </p>
        <Button
          variant="default"
          onClick={() => useBoundStore.getState().toggleIs2DOpen(true)}
        >
          Switch to 2D view
        </Button>
      </div>
    </div>
  )
}

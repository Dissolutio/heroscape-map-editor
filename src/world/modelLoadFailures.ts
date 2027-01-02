import * as Sentry from '@sentry/react'
import { useGLTF, useTexture } from '@react-three/drei'
import { enqueueSnackbar } from 'notistack'
import { create } from 'zustand'
import { notifyMustRead } from '../utils/notifyMustRead'

const MAX_NAMES = 3
/** Models that fail together share one notice. */
const NOTICE_DELAY_MS = 200

/** Goes up at each "Try again": a boundary that caught an error starts over. */
export const useModelLoadAttempt = create(() => ({ attempt: 0 }))

const failedNames = new Set<string>()
const failedUrls = new Set<string>()
const reportedUrls = new Set<string>()
let noticeTimer: ReturnType<typeof setTimeout> | undefined

/** The file an R3F loader error is about; undefined for any other error. */
export function getFailedModelUrl(error: unknown) {
  return /^Could not load (.+?): /.exec((error as Error)?.message ?? '')?.[1]
}

export function modelLoadMessage(names: string[]) {
  const shown = names.slice(0, MAX_NAMES)
  const rest = names.length - shown.length
  if (rest > 0) shown.push(`${rest} more`)
  const last = shown.pop()
  const list = shown.length ? `${shown.join(', ')} and ${last}` : last
  return `Could not load the 3D ${names.length > 1 ? 'models' : 'model'} for ${list}.`
}

/** The loaders cache a failure, so the next try needs a clean cache. */
function forgetFailures() {
  for (const url of failedUrls) {
    useGLTF.clear(url)
    useTexture.clear(url)
  }
  failedUrls.clear()
  failedNames.clear()
}

export function retryFailedModels() {
  forgetFailures()
  useModelLoadAttempt.setState((s) => ({ attempt: s.attempt + 1 }))
}

export function reportModelLoadFailure(error: Error, name: string) {
  const url = getFailedModelUrl(error)
  if (!url) return
  failedUrls.add(url)
  failedNames.add(name)
  if (!reportedUrls.has(url)) {
    reportedUrls.add(url)
    Sentry.captureException(error)
  }
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    if (failedNames.size === 0) return
    notifyMustRead(
      enqueueSnackbar,
      modelLoadMessage([...failedNames]),
      'error',
      'model-load',
      {
        action: { label: 'Try again', onClick: retryFailedModels },
        // The pieces keep their stand-ins, and load afresh when next drawn.
        onDismiss: forgetFailures,
      },
    )
  }, NOTICE_DELAY_MS)
}

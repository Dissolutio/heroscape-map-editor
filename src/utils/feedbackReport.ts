import * as Sentry from '@sentry/react'
import type { MapFileState } from '../types'

export const MAX_FEEDBACK_LENGTH = 2000
export const MAX_FEEDBACK_FILES = 5
export const MAX_FEEDBACK_SIZE = 10 * 1024 * 1024
export const FEEDBACK_RATE_LIMIT_MS = 30_000

const allowedExtensions = new Set([
  '.json',
  '.hsc',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.txt',
])

export type FeedbackFile = Pick<Blob, 'size' | 'arrayBuffer'> & {
  name: string
  type: string
}

export type FeedbackTags = {
  app_version: string
  view_mode: '2d' | '3d' | 'pdf'
  platform: 'web' | 'desktop'
}

export function createFeedbackTags(
  version: string,
  viewMode: FeedbackTags['view_mode'],
  platform: FeedbackTags['platform'],
): FeedbackTags {
  return {
    app_version: version,
    view_mode: viewMode,
    platform,
  }
}

export function createFeedbackMapAttachment(mapFile: MapFileState): File {
  return new File([JSON.stringify(mapFile)], 'current-map.json', {
    type: 'application/json',
  })
}

export function validateFeedbackAttachments(
  files: FeedbackFile[],
): string | null {
  if (files.length > MAX_FEEDBACK_FILES) {
    return 'Attach no more than 5 files.'
  }

  for (const file of files) {
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!allowedExtensions.has(extension)) {
      return `${file.name} is not an allowed file type.`
    }
  }

  const totalSize = files.reduce((total, file) => total + file.size, 0)
  if (totalSize > MAX_FEEDBACK_SIZE) {
    return 'Attachments must total 10 MB or less.'
  }

  return null
}

export type FeedbackReport = {
  message: string
  files: FeedbackFile[]
  tags: FeedbackTags
}

export type FeedbackSubmitResult = { ok: true } | { ok: false; error: string }

type CaptureFeedback = typeof Sentry.captureFeedback

export function createFeedbackSubmitter(
  capture: CaptureFeedback = Sentry.captureFeedback,
  now: () => number = Date.now,
) {
  let lastSentAt = Number.NEGATIVE_INFINITY
  let isSending = false

  return async ({
    message,
    files,
    tags,
  }: FeedbackReport): Promise<FeedbackSubmitResult> => {
    const trimmedMessage = message.trim().slice(0, MAX_FEEDBACK_LENGTH)
    if (!trimmedMessage) {
      return { ok: false, error: 'Tell us what happened before sending.' }
    }

    const attachmentError = validateFeedbackAttachments(files)
    if (attachmentError) return { ok: false, error: attachmentError }

    const sentAt = now()
    if (isSending || sentAt - lastSentAt < FEEDBACK_RATE_LIMIT_MS) {
      return {
        ok: false,
        error: 'Please wait 30 seconds before sending another report.',
      }
    }

    isSending = true
    try {
      const attachments = await Promise.all(
        files.map(async (file) => ({
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          data: new Uint8Array(await file.arrayBuffer()),
        })),
      )
      capture({ message: trimmedMessage, tags }, { attachments })
      lastSentAt = now()
      return { ok: true }
    } catch {
      return {
        ok: false,
        error: "Couldn't send your report. Please try again.",
      }
    } finally {
      isSending = false
    }
  }
}

export const submitFeedbackReport = createFeedbackSubmitter()

import * as Sentry from '@sentry/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FEEDBACK_RATE_LIMIT_MS,
  MAX_FEEDBACK_FILES,
  MAX_FEEDBACK_LENGTH,
  MAX_FEEDBACK_SIZE,
  createFeedbackMapAttachment,
  createFeedbackSubmitter,
  createFeedbackTags,
  validateFeedbackAttachments,
  type FeedbackFile,
} from '../utils/feedbackReport'

vi.mock('@sentry/react', () => ({ captureFeedback: vi.fn() }))

const captureFeedback = vi.mocked(Sentry.captureFeedback)

const makeFile = (name: string, content = 'file contents'): File =>
  new File([content], name, { type: 'text/plain' })

const makeSizedFile = (name: string, size: number): FeedbackFile => ({
  name,
  type: 'application/octet-stream',
  size,
  arrayBuffer: async () => new ArrayBuffer(0),
})

const tags = createFeedbackTags('1.2.3', '2d', 'web')

describe('feedback reports', () => {
  beforeEach(() => {
    captureFeedback.mockReset()
  })

  it('trims and limits the message, rejecting blank text', async () => {
    const submit = createFeedbackSubmitter()

    expect(await submit({ message: '  report  ', files: [], tags })).toEqual({
      ok: true,
    })
    expect(captureFeedback.mock.calls[0][0].message).toBe('report')

    captureFeedback.mockClear()
    const blank = await submit({ message: '  \n ', files: [], tags })
    expect(blank).toEqual({
      ok: false,
      error: 'Tell us what happened before sending.',
    })
    expect(captureFeedback).not.toHaveBeenCalled()

    const longMessage = 'x'.repeat(MAX_FEEDBACK_LENGTH + 50)
    const limitedSubmit = createFeedbackSubmitter()
    await limitedSubmit({ message: longMessage, files: [], tags })
    expect(captureFeedback.mock.calls[0][0].message).toHaveLength(
      MAX_FEEDBACK_LENGTH,
    )
  })

  it('accepts only the allowed file extensions', () => {
    expect(validateFeedbackAttachments([makeFile('map.JSON')])).toBeNull()
    expect(validateFeedbackAttachments([makeFile('notes.exe')])).toBe(
      'notes.exe is not an allowed file type.',
    )
  })

  it('limits attachments to five files and 10 MB total', () => {
    const fiveFiles = Array.from({ length: MAX_FEEDBACK_FILES }, (_, index) =>
      makeSizedFile(`file-${index}.txt`, 1),
    )
    expect(validateFeedbackAttachments(fiveFiles)).toBeNull()
    expect(
      validateFeedbackAttachments([
        ...fiveFiles,
        makeSizedFile('sixth.txt', 1),
      ]),
    ).toBe('Attach no more than 5 files.')
    expect(
      validateFeedbackAttachments([
        makeSizedFile('large.txt', MAX_FEEDBACK_SIZE + 1),
      ]),
    ).toBe('Attachments must total 10 MB or less.')
    expect(
      validateFeedbackAttachments([
        makeSizedFile('limit.txt', MAX_FEEDBACK_SIZE),
      ]),
    ).toBeNull()
  })

  it('creates the same map-file payload used by Save', async () => {
    const mapFile = {
      hexMap: {
        id: 'map-id',
        name: 'Test map',
        author: '',
        shape: 'rectangle',
        width: 10,
        length: 10,
      },
      boardPieces: [],
      savedSelections: [],
    }
    const attachment = createFeedbackMapAttachment(mapFile)

    expect(attachment.name).toBe('current-map.json')
    expect(attachment.type).toBe('application/json')
    expect(JSON.parse(await attachment.text())).toEqual(mapFile)
  })

  it('sends attachments and version, view, and platform tags anonymously', async () => {
    const submit = createFeedbackSubmitter()
    const file = makeFile('details.txt')
    const result = await submit({
      message: 'Something happened',
      files: [file],
      tags: createFeedbackTags('1.2.3', 'pdf', 'desktop'),
    })

    expect(result).toEqual({ ok: true })
    expect(captureFeedback).toHaveBeenCalledWith(
      {
        message: 'Something happened',
        tags: {
          app_version: '1.2.3',
          view_mode: 'pdf',
          platform: 'desktop',
        },
      },
      {
        attachments: [
          {
            filename: 'details.txt',
            contentType: 'text/plain',
            data: new Uint8Array(Buffer.from('file contents')),
          },
        ],
      },
    )
    expect(captureFeedback.mock.calls[0][0]).not.toHaveProperty('name')
    expect(captureFeedback.mock.calls[0][0]).not.toHaveProperty('email')
  })

  it('allows at most one send every 30 seconds', async () => {
    let now = 1000
    const submit = createFeedbackSubmitter(captureFeedback, () => now)

    expect(await submit({ message: 'first', files: [], tags })).toEqual({
      ok: true,
    })
    expect(
      await submit({ message: 'too soon', files: [], tags }),
    ).toMatchObject({ ok: false })
    expect(captureFeedback).toHaveBeenCalledTimes(1)

    now += FEEDBACK_RATE_LIMIT_MS
    expect(await submit({ message: 'after wait', files: [], tags })).toEqual({
      ok: true,
    })
    expect(captureFeedback).toHaveBeenCalledTimes(2)
  })

  it('keeps sending available after Sentry throws', async () => {
    captureFeedback.mockImplementationOnce(() => {
      throw new Error('offline')
    })
    const submit = createFeedbackSubmitter()

    expect(
      await submit({ message: 'retry me', files: [], tags }),
    ).toMatchObject({ ok: false })
    expect(await submit({ message: 'retry me', files: [], tags })).toEqual({
      ok: true,
    })
  })
})

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox, ControlLabel } from '@/components/ui/checkbox'
import { Label, Textarea } from '@/components/ui/input'
import { useSnackbar } from 'notistack'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { getViewMode } from '../controls/viewMode'
import useBoundStore from '../store/store'
import type { MapFileState } from '../types'
import { isDesktop } from '../platform'
import {
  MAX_FEEDBACK_FILES,
  MAX_FEEDBACK_LENGTH,
  MAX_FEEDBACK_SIZE,
  createFeedbackMapAttachment,
  createFeedbackTags,
  submitFeedbackReport,
  validateFeedbackAttachments,
} from '../utils/feedbackReport'
import {
  canCaptureFeedbackScreenshot,
  captureFeedbackScreenshot,
} from '../utils/feedbackScreenshot'

const ACCEPTED_FILES = '.json,.hsc,.pdf,.png,.jpg,.jpeg,.webp,.txt'
const isProduction = import.meta.env.PROD
const releaseVersion =
  import.meta.env.VITE_RELEASE_VERSION || 'local-development'

export function FeedbackDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const hexMap = useBoundStore((state) => state.hexMap)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const savedSelections = useBoundStore((state) => state.savedSelections)
  const cameraMode = useBoundStore((state) => state.cameraMode)
  const isPdfOpen = useBoundStore((state) => state.isPdfOpen)
  const { enqueueSnackbar } = useSnackbar()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [includeMap, setIncludeMap] = useState(false)
  const [includeScreenshot, setIncludeScreenshot] = useState(false)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [isSending, setIsSending] = useState(false)
  const hasLoadedMap = Boolean(hexMap.id)
  const viewMode = getViewMode(cameraMode, isPdfOpen)
  const canIncludeScreenshot =
    isDesktop && viewMode === '3d' && canCaptureFeedbackScreenshot()

  useEffect(() => {
    if (open) {
      setIncludeMap(hasLoadedMap)
      setIncludeScreenshot(false)
      setFileError('')
      setError('')
    }
  }, [open, hasLoadedMap])

  useEffect(() => {
    if (!canIncludeScreenshot) setIncludeScreenshot(false)
  }, [canIncludeScreenshot])

  const addFiles = (incomingFiles: File[]) => {
    const nextFiles = [...files]
    let nextError = ''
    for (const file of incomingFiles) {
      const candidate = [...nextFiles, file]
      const validationError = validateFeedbackAttachments(candidate)
      if (validationError) {
        nextError = validationError
      } else {
        nextFiles.push(file)
      }
    }
    setFiles(nextFiles)
    setFileError(nextError)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSending || !isProduction) return

    setIsSending(true)
    setError('')
    try {
      const attachments = [...files]
      if (hasLoadedMap && includeMap) {
        const mapFile: MapFileState = {
          hexMap,
          boardPieces,
          savedSelections,
        }
        attachments.push(createFeedbackMapAttachment(mapFile))
      }
      if (includeScreenshot) {
        const screenshot = await captureFeedbackScreenshot()
        attachments.push(
          new File([screenshot], 'screenshot.png', { type: 'image/png' }),
        )
      }

      const result = await submitFeedbackReport({
        message,
        files: attachments,
        tags: createFeedbackTags(
          releaseVersion,
          viewMode,
          isDesktop ? 'desktop' : 'web',
        ),
      })
      if (!result.ok) {
        setError(result.error)
        return
      }

      setMessage('')
      setFiles([])
      setIncludeMap(false)
      enqueueSnackbar('Thanks for your feedback.', { variant: 'success' })
      onClose()
    } catch {
      setError("Couldn't prepare your report. Please try again.")
    } finally {
      setIsSending(false)
    }
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const pastedFiles = Array.from(event.clipboardData.files)
    if (!pastedFiles.length) return
    event.preventDefault()
    addFiles(pastedFiles)
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    addFiles(Array.from(event.dataTransfer.files))
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        size="sm"
        fullWidth
        showCloseButton
        aria-labelledby="feedback-dialog-title"
        className="max-h-[calc(100dvh-2rem)]"
      >
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle id="feedback-dialog-title">Send feedback</DialogTitle>
            <DialogDescription>
              Anonymous: we don’t ask for your name or email.
            </DialogDescription>
          </DialogHeader>
          <DialogBody dividers className="flex flex-col gap-4">
            {!isProduction && (
              <p role="status" className="m-0 text-muted-foreground text-sm">
                Feedback is only sent from production environment
              </p>
            )}
            <div className="flex flex-col gap-1">
              <Label htmlFor="feedback-message">
                Your bug report or feature request
              </Label>
              <Textarea
                id="feedback-message"
                required
                maxLength={MAX_FEEDBACK_LENGTH}
                rows={4}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                aria-describedby="feedback-message-count"
              />
              <span
                id="feedback-message-count"
                className="text-right text-muted-foreground text-xs"
              >
                {message.length}/{MAX_FEEDBACK_LENGTH}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <ControlLabel
                control={
                  <Checkbox
                    checked={includeMap}
                    disabled={!hasLoadedMap}
                    onChange={(event) => setIncludeMap(event.target.checked)}
                  />
                }
                label="Include my current map"
              />
              {canIncludeScreenshot && (
                <ControlLabel
                  control={
                    <Checkbox
                      checked={includeScreenshot}
                      onChange={(event) =>
                        setIncludeScreenshot(event.target.checked)
                      }
                    />
                  }
                  label="Add a screenshot"
                />
              )}
            </div>

            <section
              aria-label="File attachments"
              className="flex flex-col items-start gap-2 rounded-md border border-dashed border-border p-3"
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
              onPaste={handlePaste}
            >
              <p className="m-0 text-sm">
                Attach files (up to {MAX_FEEDBACK_FILES}, 10 MB total). You can
                also drop or paste files here.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_FILES}
                multiple
                aria-label="Attach files"
                className="sr-only"
                onChange={(event) => {
                  addFiles(Array.from(event.target.files ?? []))
                  event.target.value = ''
                }}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose files
              </Button>
              <p className="m-0 text-muted-foreground text-xs">
                JSON, HSC, PDF, PNG, JPG, JPEG, WEBP, or TXT
              </p>
              {files.length > 0 && (
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
                  {files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-2"
                    >
                      <span className="min-w-0 break-all">{file.name}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="plain"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => {
                          setFiles(
                            files.filter((_, fileIndex) => fileIndex !== index),
                          )
                          setFileError('')
                        }}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {fileError && (
                <p role="alert" className="m-0 text-destructive text-sm">
                  {fileError}
                </p>
              )}
            </section>

            {error && (
              <p role="alert" className="m-0 text-destructive text-sm">
                {error}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="plain" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="default"
              disabled={
                !message.trim() ||
                isSending ||
                !isProduction ||
                Boolean(fileError)
              }
            >
              {isSending ? 'Sending…' : 'Send feedback'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

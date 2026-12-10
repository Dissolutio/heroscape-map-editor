import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/input'
import { type FormEvent, useState } from 'react'
import {
  MAX_CRASH_FEEDBACK_LENGTH,
  submitCrashFeedback,
} from '../utils/crashFeedback'

type Status = 'idle' | 'sent' | 'failed'

/**
 * Shown by the root Sentry ErrorBoundary when the app crashes. Replaces
 * Sentry's built-in report dialog, which insists on a name and email even
 * though this app has no accounts. Collects one anonymous free-text note and
 * links it to the crash event.
 *
 * Uses only src/components/ui, so it renders without any theme provider.
 */
export default function CrashFallback({ eventId }: { eventId?: string }) {
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const canSend = message.trim().length > 0

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSend) {
      return
    }
    setStatus(submitCrashFeedback(message, eventId) ? 'sent' : 'failed')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-[560px] rounded-lg bg-card p-6 shadow-lg">
        <div className="flex flex-col gap-4">
          <h1 className="m-0 font-normal text-2xl">
            It looks like we're having issues.
          </h1>
          {status === 'sent' ? (
            <>
              <p className="m-0 text-muted-foreground">
                Thanks, your report was sent.
              </p>
              <div>
                <Button
                  variant="default"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </Button>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="flex flex-col gap-4">
                <p className="m-0 text-muted-foreground">
                  Our team has been notified. If you'd like to help, tell us
                  what happened below.
                </p>
                <TextField
                  label="What happened?"
                  placeholder="I clicked on 'X' and then hit 'Confirm'"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  multiline
                  rows={4}
                  // biome-ignore lint/a11y/noAutofocus: the crash screen's only input
                  autoFocus
                  error={status === 'failed'}
                  helperText={
                    status === 'failed'
                      ? "Couldn't send your report. You can reload and try again."
                      : undefined
                  }
                  maxLength={MAX_CRASH_FEEDBACK_LENGTH}
                />
                <div className="flex gap-2">
                  <Button type="submit" variant="default" disabled={!canSend}>
                    Send report
                  </Button>
                  <Button onClick={() => window.location.reload()}>
                    Reload
                  </Button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

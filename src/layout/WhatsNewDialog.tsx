import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ReactNode } from 'react'
import releaseNotesText from '../../release-notes.md?raw'
import { parseReleaseNotes, type ReleaseNoteEntry } from '../data/releaseNotes'

export const releaseNoteEntries = parseReleaseNotes(releaseNotesText)

function renderInlineMarkdown(text: string) {
  const rendered: ReactNode[] = []
  const pattern = /\*\*([^*]+)\*\*|\*([^*]+)\*/g
  let cursor = 0

  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > cursor) rendered.push(text.slice(cursor, start))
    if (match[1] !== undefined) {
      rendered.push(<strong key={`${start}-bold`}>{match[1]}</strong>)
    } else if (match[2] !== undefined) {
      rendered.push(<em key={`${start}-italic`}>{match[2]}</em>)
    }
    cursor = start + match[0].length
  }

  if (cursor < text.length) rendered.push(text.slice(cursor))
  return rendered
}

type Props = {
  open: boolean
  entries: ReleaseNoteEntry[]
  onClose: () => void
}

export default function WhatsNewDialog({ open, entries, onClose }: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent size="md" fullWidth>
        <DialogHeader>
          <DialogTitle>What&apos;s new</DialogTitle>
        </DialogHeader>
        <DialogBody dividers>
          {entries.map((entry, index) => (
            <section key={`${entry.id}-${index}`}>
              <h2
                className={`m-0 font-medium text-xl leading-relaxed ${index ? 'mt-6' : ''}`}
              >
                {entry.id || 'Other updates'}
              </h2>
              {entry.tldr && (
                <p className="mt-2 mb-0">{renderInlineMarkdown(entry.tldr)}</p>
              )}
              {entry.items.map((item, itemIndex) => (
                <p key={`${item.title}-${itemIndex}`} className="my-2">
                  {item.title && (
                    <strong>{renderInlineMarkdown(item.title)}: </strong>
                  )}
                  {renderInlineMarkdown(item.body)}
                </p>
              ))}
            </section>
          ))}
        </DialogBody>
        <DialogFooter>
          {/* biome-ignore lint/a11y/noAutofocus: the only action in the dialog */}
          <Button onClick={onClose} autoFocus>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

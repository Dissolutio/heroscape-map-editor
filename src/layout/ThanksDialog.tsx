import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import thanksText from '../../THANKS.md?raw'
import { parseThanks } from '../data/thanks'

const people = parseThanks(thanksText)

export function ThanksDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="sm" fullWidth>
        <DialogHeader>
          <DialogTitle>Thank you</DialogTitle>
          <DialogDescription>
            Hexoscape would not exist without these people. Most of them helped
            without knowing it.
          </DialogDescription>
        </DialogHeader>
        <DialogBody dividers>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {people.map(({ name, text }) => (
              <li key={name}>
                <strong className="block">{name}</strong>
                {text}
              </li>
            ))}
          </ul>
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

import type * as React from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useMediaQuery } from '../hooks/useMediaQuery'

type Props = {
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}

/** The set picker's own dialog, opened from a form that keeps the picks. */
export function SetPickerDialog({
  title,
  open,
  onOpenChange,
  children,
}: Props) {
  const fullScreen = useMediaQuery('(max-width:900px)')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        nestedBackdrop
        fullScreen={fullScreen}
        fullWidth={!fullScreen}
        // A set height, so the top, era buttons and Done stay put when the
        // eras list different numbers of sets
        className={fullScreen ? undefined : 'h-[min(54rem,calc(100dvh-4rem))]'}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody dividers>{children}</DialogBody>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

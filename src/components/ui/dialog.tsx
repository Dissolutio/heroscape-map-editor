import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import * as React from 'react'
import { MdClose } from 'react-icons/md'

import { cn } from '@/lib/utils'
import { useBackButton } from '../../hooks/useBackButton'
import {
  TOUCH_FIRST_MEDIA_QUERY,
  useMediaQuery,
} from '../../hooks/useMediaQuery'

/**
 * Dialog parts, shadcn style, on Base UI.
 *
 * Typical use:
 *   <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
 *     <DialogContent size="sm">
 *       <DialogHeader><DialogTitle>Title</DialogTitle></DialogHeader>
 *       <DialogBody>...</DialogBody>
 *       <DialogFooter><Button>OK</Button></DialogFooter>
 *     </DialogContent>
 *   </Dialog>
 */
function Dialog({
  onOpenChange,
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Root>, 'onOpenChange'> & {
  onOpenChange?: (open: boolean) => void
}) {
  // The browser's Back button closes a dialog, like Escape does.
  useBackButton(props.open === true, () => onOpenChange?.(false))
  return (
    <DialogPrimitive.Root
      data-slot="dialog"
      onOpenChange={(open) => onOpenChange?.(open)}
      {...props}
    />
  )
}

function DialogTrigger(
  props: React.ComponentProps<typeof DialogPrimitive.Trigger>,
) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose(
  props: React.ComponentProps<typeof DialogPrimitive.Close>,
) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Backdrop>) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        'fixed inset-0 z-[1300] bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0',
        className,
      )}
      {...props}
    />
  )
}

/** Width caps, matching the MUI `maxWidth` values the app used. */
const dialogSizes = {
  xs: 'sm:max-w-[444px]',
  sm: 'sm:max-w-[600px]',
  md: 'sm:max-w-[900px]',
  lg: 'sm:max-w-[1200px]',
  xl: 'sm:max-w-[1536px]',
} as const

type DialogContentProps = React.ComponentProps<typeof DialogPrimitive.Popup> & {
  /** Largest width on screens wider than a phone. Default `sm` (600px). */
  size?: keyof typeof dialogSizes
  /** Take the full width up to `size` (otherwise the content sets the width). */
  fullWidth?: boolean
  /** Cover the whole screen (used on phones). */
  fullScreen?: boolean
  /** Show a close (X) button in the corner. */
  showCloseButton?: boolean
  /**
   * For a dialog opened from another dialog: give it its own backdrop, which
   * Base UI otherwise skips, so clicking outside closes it.
   */
  nestedBackdrop?: boolean
  /**
   * Focus the dialog itself as it opens, not its first control. Always so on
   * touch, where a focused text box opens the keyboard over the dialog.
   */
  focusSelf?: boolean
}

function DialogContent({
  className,
  children,
  size = 'sm',
  fullWidth = false,
  fullScreen = false,
  showCloseButton = false,
  nestedBackdrop = false,
  focusSelf = false,
  ...props
}: DialogContentProps) {
  const popup = React.useRef<HTMLDivElement>(null)
  const touch = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay forceRender={nestedBackdrop} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        ref={popup}
        initialFocus={touch || focusSelf ? popup : undefined}
        className={cn(
          'fixed z-[1300] flex flex-col bg-card text-card-foreground shadow-2xl outline-none transition-[opacity,scale] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0',
          fullScreen
            ? 'inset-0 h-dvh w-screen'
            : cn(
                'top-1/2 left-1/2 max-h-[calc(100dvh-4rem)] max-w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border',
                dialogSizes[size],
                fullWidth && 'w-full',
              ),
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            aria-label="Close"
            className="absolute top-3 right-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <MdClose aria-hidden className="size-5" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-1 px-6 pt-4 pb-2', className)}
      {...props}
    />
  )
}

/** The scrolling middle of a dialog. `dividers` draws lines above and below. */
function DialogBody({
  className,
  dividers = false,
  ...props
}: React.ComponentProps<'div'> & { dividers?: boolean }) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        'min-h-0 flex-1 overflow-y-auto px-6 py-2',
        dividers && 'border-y border-border py-4',
        className,
      )}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex flex-wrap items-center justify-end gap-2 px-4 py-3',
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('font-medium text-xl leading-snug', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
  DialogTrigger,
}

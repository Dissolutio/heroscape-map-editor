import { Popover } from '@base-ui/react/popover'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '@/hooks/useMediaQuery'

let openHelpId: string | null = null
const subscribers = new Set<() => void>()

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber)
  return () => subscribers.delete(subscriber)
}

function getOpenHelpId() {
  return openHelpId
}

function setOpenHelpId(id: string | null) {
  if (openHelpId === id) return
  openHelpId = id
  for (const subscriber of subscribers) subscriber()
}

function TouchHelpButton({
  id,
  label,
  text,
}: {
  id: string
  label: string
  text: string
}) {
  const activeId = React.useSyncExternalStore(
    subscribe,
    getOpenHelpId,
    () => null,
  )

  React.useEffect(
    () => () => {
      if (openHelpId === id) setOpenHelpId(null)
    },
    [id],
  )

  return (
    <Popover.Root
      open={activeId === id}
      onOpenChange={(open) => setOpenHelpId(open ? id : null)}
      modal={false}
    >
      <Popover.Trigger
        render={
          <button
            type="button"
            aria-label={`Help: ${label}`}
            className="flex w-11 shrink-0 items-center justify-center self-stretch rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <span
              aria-hidden="true"
              className="flex size-5 items-center justify-center rounded-full border border-current text-xs font-semibold leading-none"
            >
              ?
            </span>
          </button>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" sideOffset={6} className="z-[1500]">
          <Popover.Popup
            aria-label={`Help: ${label}`}
            className="max-h-[calc(100dvh-1rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto rounded-md bg-tooltip px-2 py-1 font-medium text-tooltip-foreground text-xs leading-snug shadow-md"
          >
            {text}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export function TouchHelp({
  label,
  text,
  children,
  className,
}: {
  label: string
  /** Without text there is no button, but the child keeps its place. */
  text?: string
  children: React.ReactElement
  className?: string
}) {
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const id = React.useId()

  if (!isTouchFirst) return children

  return (
    <div
      className={cn(
        'grid w-full min-w-0 items-stretch',
        text ? 'grid-cols-[minmax(0,1fr)_2.75rem]' : 'grid-cols-1',
        className,
      )}
    >
      <div className="min-w-0 [&_[data-slot=control-label]]:w-full [&_[data-slot=control-label]]:min-w-0">
        {children}
      </div>
      {text && <TouchHelpButton id={id} label={label} text={text} />}
    </div>
  )
}

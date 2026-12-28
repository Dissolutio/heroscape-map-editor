import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * Tooltip parts, shadcn style, on Base UI. For the common case use
 * `SimpleTooltip`, which wraps one element.
 *
 * Tooltips need a pointer that can hover. On touch screens a long press shows
 * them (TouchTooltips), which few people find, so never put information only
 * in a tooltip.
 */
function TooltipProvider({
  delay = 100,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delay={delay} {...props} />
}

function Tooltip(props: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTrigger(
  props: React.ComponentProps<typeof TooltipPrimitive.Trigger>,
) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

type Side = 'top' | 'bottom' | 'left' | 'right'

function TooltipContent({
  className,
  side = 'bottom',
  sideOffset = 8,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Popup> & {
  side?: Side
  sideOffset?: number
}) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        className="z-[1500]"
      >
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          role="tooltip"
          className={cn(
            'max-w-[300px] rounded-md bg-tooltip px-2 py-1 font-medium text-tooltip-foreground text-xs leading-snug shadow-md transition-opacity duration-100 data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:opacity-0',
            className,
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

type SimpleTooltipProps = {
  /** Tooltip text. Empty or missing renders the child alone. */
  title: React.ReactNode
  /** Exactly one element. It must accept a ref and pointer events. */
  // biome-ignore lint/suspicious/noExplicitAny: any element that takes a ref
  children: React.ReactElement<any>
  side?: Side
  /** Milliseconds before showing. */
  delay?: number
  /** Turn the tooltip off without unmounting it. */
  disabled?: boolean
  /**
   * The text describes the child (aria-describedby) instead of naming it.
   * Without this, a string title also becomes the child's `aria-label` when
   * the child has none, as MUI's Tooltip did.
   */
  describeChild?: boolean
  className?: string
}

/** Wrap one element with a tooltip. */
function SimpleTooltip({
  title,
  children,
  side = 'bottom',
  delay,
  disabled = false,
  describeChild = false,
  className,
}: SimpleTooltipProps) {
  const descriptionId = React.useId()
  const [open, setOpen] = React.useState(false)
  if (title === null || title === undefined || title === '') return children

  const childProps = children.props as Record<string, unknown>
  const extraProps: Record<string, unknown> = {}
  // read by the long press on touch, see TouchTooltips
  if (typeof title === 'string' && !disabled) {
    extraProps['data-touch-tip'] = title
  }
  if (describeChild) {
    if (open && !disabled) extraProps['aria-describedby'] = descriptionId
  } else if (
    typeof title === 'string' &&
    childProps['aria-label'] === undefined &&
    childProps['aria-labelledby'] === undefined
  ) {
    extraProps['aria-label'] = title
  }
  const trigger =
    Object.keys(extraProps).length > 0
      ? React.cloneElement(children, extraProps)
      : children

  return (
    <Tooltip
      open={open && !disabled}
      onOpenChange={(next) => setOpen(next)}
      disabled={disabled}
    >
      <TooltipTrigger render={trigger} delay={delay} />
      <TooltipContent id={descriptionId} side={side} className={className}>
        {title}
      </TooltipContent>
    </Tooltip>
  )
}

export {
  SimpleTooltip,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
}

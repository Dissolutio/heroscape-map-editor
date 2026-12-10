import { Slider as SliderPrimitive } from '@base-ui/react/slider'
import type * as React from 'react'

import { cn } from '@/lib/utils'

type SliderProps = Omit<
  React.ComponentProps<typeof SliderPrimitive.Root>,
  'value' | 'defaultValue' | 'onValueChange'
> & {
  value: number
  onValueChange: (value: number) => void
  /** Accessible name of the thumb (its role is "slider"). */
  'aria-label'?: string
  'aria-labelledby'?: string
}

/** One-thumb slider on Base UI. The thumb holds a native range input. */
function Slider({
  className,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      value={value}
      onValueChange={(next) => onValueChange(next as number)}
      className={cn('w-full touch-none py-2', className)}
      {...props}
    >
      <SliderPrimitive.Control className="flex w-full items-center py-2">
        <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-primary/30 select-none">
          <SliderPrimitive.Indicator className="rounded-full bg-primary select-none" />
          <SliderPrimitive.Thumb
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className="size-4 rounded-full bg-primary shadow outline-none select-none has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/30 data-dragging:ring-4 data-dragging:ring-primary/30"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }

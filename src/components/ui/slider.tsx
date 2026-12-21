import { Slider as SliderPrimitive } from '@base-ui/react/slider'
import type * as React from 'react'

import { cn } from '@/lib/utils'

type SliderMark = { value: number; label?: React.ReactNode }

type SliderProps = Omit<
  React.ComponentProps<typeof SliderPrimitive.Root>,
  'value' | 'defaultValue' | 'onValueChange'
> & {
  value: number
  onValueChange: (value: number) => void
  min?: number
  max?: number
  /** Labelled points under the track. */
  marks?: ReadonlyArray<SliderMark>
  /** Show the current value above the thumb. */
  showValue?: boolean
  /** Accessible name of the thumb (its role is "slider"). */
  'aria-label'?: string
  'aria-labelledby'?: string
}

/** One-thumb slider on Base UI. The thumb holds a native range input. */
function Slider({
  className,
  value,
  onValueChange,
  min = 0,
  max = 100,
  marks,
  showValue = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  ...props
}: SliderProps) {
  const percent = (v: number) =>
    max === min ? 0 : ((v - min) / (max - min)) * 100
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      value={value}
      min={min}
      max={max}
      onValueChange={(next) => onValueChange(next as number)}
      className={cn(
        'w-full touch-none py-2',
        showValue && 'pt-8',
        marks?.length && 'pb-7',
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Control className="relative flex w-full items-center py-2">
        <SliderPrimitive.Track className="relative h-1 w-full select-none rounded-full bg-primary/30">
          <SliderPrimitive.Indicator className="select-none rounded-full bg-primary" />
          <SliderPrimitive.Thumb
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
            className="size-4 select-none rounded-full bg-primary shadow outline-none has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/30 data-dragging:ring-4 data-dragging:ring-primary/30"
          >
            {showValue && (
              <span
                aria-hidden
                className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded bg-neutral-600 px-1.5 py-0.5 font-medium text-white text-xs"
              >
                {value}
              </span>
            )}
          </SliderPrimitive.Thumb>
        </SliderPrimitive.Track>
        {marks?.map((mark) => (
          <span
            key={mark.value}
            aria-hidden
            className="pointer-events-none absolute top-full -translate-x-1/2 whitespace-nowrap pt-1 text-muted-foreground text-sm"
            style={{ left: `${percent(mark.value)}%` }}
          >
            {mark.label ?? mark.value}
          </span>
        ))}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
export type { SliderMark }

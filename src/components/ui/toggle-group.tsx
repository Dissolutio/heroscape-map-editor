import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group'
import type * as React from 'react'

import { cn } from '@/lib/utils'

type ToggleGroupProps<V extends string> = Omit<
  React.ComponentProps<typeof ToggleGroupPrimitive>,
  'value' | 'defaultValue' | 'onValueChange' | 'multiple'
> & {
  /** The pressed item, or null for none. */
  value: V | null
  onValueChange: (value: V) => void
  /** Let a second click on the pressed item clear the value. Default false. */
  allowEmpty?: boolean
  onEmpty?: () => void
  size?: 'default' | 'sm'
}

/**
 * A row of buttons where one is pressed (MUI ToggleButtonGroup with
 * `exclusive`). Each item is a button with `aria-pressed`. Give the group an
 * `aria-label`.
 */
function ToggleGroup<V extends string>({
  className,
  value,
  onValueChange,
  allowEmpty = false,
  onEmpty,
  size = 'default',
  ...props
}: ToggleGroupProps<V>) {
  return (
    <ToggleGroupPrimitive
      data-slot="toggle-group"
      data-size={size}
      value={value === null ? [] : [value]}
      onValueChange={(next) => {
        const picked = next[0] as V | undefined
        if (picked !== undefined) onValueChange(picked)
        else if (allowEmpty) onEmpty?.()
      }}
      className={cn(
        'group/toggle-group inline-flex w-fit items-stretch rounded-md border border-border',
        className,
      )}
      {...props}
    />
  )
}

function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive>) {
  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        'inline-flex min-h-9 flex-1 cursor-pointer select-none items-center justify-center gap-1.5 border-border border-l px-3 py-1 font-medium text-muted-foreground text-sm outline-none transition-colors first:rounded-l-md first:border-l-0 last:rounded-r-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 data-disabled:cursor-default data-pressed:bg-primary/15 data-pressed:text-primary data-disabled:opacity-40 group-data-[size=sm]/toggle-group:min-h-8 group-data-[size=sm]/toggle-group:px-2 group-data-[size=sm]/toggle-group:text-[0.8125rem]',
        className,
      )}
      {...props}
    />
  )
}

/** A single on/off button (MUI ToggleButton used alone). */
function Toggle({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(
        'inline-flex min-h-9 cursor-pointer select-none items-center justify-center gap-1.5 rounded-md border border-border px-3 py-1 font-medium text-muted-foreground text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 data-disabled:cursor-default data-pressed:bg-primary/15 data-pressed:text-primary data-disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}

export { Toggle, ToggleGroup, ToggleGroupItem }

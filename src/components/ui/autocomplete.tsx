import { Autocomplete as AutocompletePrimitive } from '@base-ui/react/autocomplete'
import * as React from 'react'

import { cn } from '@/lib/utils'
import { Label } from './input'

type AutocompleteFieldProps = {
  /** Visible label. The input's accessible name unless `aria-label` is set. */
  label?: React.ReactNode
  'aria-label'?: string
  /** The text in the input. */
  value: string
  /**
   * Called on typing, clearing and picking a suggestion. `reason` is
   * Base UI's, for example 'input-change', 'input-clear' or 'item-press'.
   */
  onValueChange: (value: string, reason: string) => void
  /** All suggestions. */
  items: readonly string[]
  /** The suggestions to show now (defaults to Base UI's own filtering). */
  filteredItems?: readonly string[]
  onFocus?: React.FocusEventHandler<HTMLInputElement>
  onBlur?: React.FocusEventHandler<HTMLInputElement>
  maxLength?: number
  /** Element shown at the end of the input, such as a clear button. */
  endAdornment?: React.ReactNode
  size?: 'default' | 'sm'
  className?: string
}

/**
 * A text input with a list of suggestions (MUI Autocomplete with freeSolo).
 * The input has role "combobox" and each suggestion role "option".
 */
function AutocompleteField({
  label,
  'aria-label': ariaLabel,
  value,
  onValueChange,
  items,
  filteredItems,
  onFocus,
  onBlur,
  maxLength,
  endAdornment,
  size = 'default',
  className,
}: AutocompleteFieldProps) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  // While open, Base UI hides the rest of the page from assistive tech (the
  // ARIA combobox pattern). Keep it closed when there is nothing to suggest,
  // so typing a free value never hides the page.
  const hasSuggestions = filteredItems === undefined || filteredItems.length > 0
  return (
    <div
      data-slot="autocomplete-field"
      className={cn('flex flex-col gap-1', className)}
    >
      {label !== undefined && <Label htmlFor={id}>{label}</Label>}
      <AutocompletePrimitive.Root
        items={items}
        filteredItems={filteredItems}
        value={value}
        onValueChange={(next, details) => onValueChange(next, details.reason)}
        openOnInputClick
        open={open && hasSuggestions}
        onOpenChange={setOpen}
      >
        <div className="relative flex items-center">
          <AutocompletePrimitive.Input
            id={id}
            data-slot="input"
            aria-label={ariaLabel}
            maxLength={maxLength}
            onFocus={onFocus}
            onBlur={onBlur}
            className={cn(
              'w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:border-foreground focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary',
              size === 'sm'
                ? 'min-h-9 py-1 text-sm'
                : 'min-h-11 py-2 text-base',
              endAdornment && 'pr-10',
            )}
          />
          {endAdornment && (
            <div className="absolute right-1 flex items-center">
              {endAdornment}
            </div>
          )}
        </div>
        <AutocompletePrimitive.Portal>
          <AutocompletePrimitive.Positioner
            data-slot="autocomplete-positioner"
            className="z-[1350] outline-none"
            sideOffset={4}
          >
            <AutocompletePrimitive.Popup
              data-slot="autocomplete-content"
              className="max-h-[min(var(--available-height),20rem)] w-[var(--anchor-width)] overflow-y-auto rounded-md bg-popover py-1 text-popover-foreground shadow-xl outline-none data-[empty]:hidden"
            >
              <AutocompletePrimitive.List>
                {(item: string) => (
                  <AutocompletePrimitive.Item
                    key={item}
                    value={item}
                    className="flex min-h-9 cursor-pointer select-none items-center px-4 py-1.5 text-sm outline-none data-highlighted:bg-accent"
                  >
                    {item}
                  </AutocompletePrimitive.Item>
                )}
              </AutocompletePrimitive.List>
            </AutocompletePrimitive.Popup>
          </AutocompletePrimitive.Positioner>
        </AutocompletePrimitive.Portal>
      </AutocompletePrimitive.Root>
    </div>
  )
}

export { AutocompleteField }

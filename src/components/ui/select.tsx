import { Select as SelectPrimitive } from '@base-ui/react/select'
import * as React from 'react'
import { MdArrowDropDown, MdCheck } from 'react-icons/md'

import { cn } from '@/lib/utils'

/**
 * Select parts, shadcn style, on Base UI. For a labelled dropdown in a form
 * use `SelectField`.
 */
const Select = SelectPrimitive.Root

function SelectValue(
  props: React.ComponentProps<typeof SelectPrimitive.Value>,
) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    size?: 'default' | 'sm'
  }
>(function SelectTrigger(
  { className, children, size = 'default', ...props },
  ref,
) {
  return (
    <SelectPrimitive.Trigger
      ref={ref}
      data-slot="select-trigger"
      className={cn(
        'flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-left outline-none transition-colors hover:border-foreground focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary data-disabled:cursor-default data-disabled:opacity-50 data-popup-open:border-primary',
        size === 'sm' ? 'min-h-9 py-1 text-sm' : 'min-h-11 py-2 text-base',
        className,
      )}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SelectPrimitive.Icon className="flex text-muted-foreground">
        <MdArrowDropDown aria-hidden className="size-6" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
})

function SelectContent({
  className,
  children,
  alignItemWithTrigger = true,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Popup> & {
  alignItemWithTrigger?: boolean
}) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        data-slot="select-positioner"
        className="z-[1350] outline-none"
        alignItemWithTrigger={alignItemWithTrigger}
        sideOffset={4}
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            // No closing animation: focus goes straight back to the trigger, so
            // keys typed right after Escape reach the app's hotkeys.
            'max-h-[min(var(--available-height),24rem)] min-w-[var(--anchor-width)] overflow-y-auto rounded-md bg-popover py-1 text-popover-foreground shadow-xl outline-none',
            className,
          )}
          {...props}
        >
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        'relative flex min-h-9 cursor-pointer select-none items-center gap-2 py-1.5 pr-8 pl-4 text-sm outline-none data-disabled:pointer-events-none data-highlighted:bg-accent data-selected:bg-primary/15 data-disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2 flex">
        <MdCheck aria-hidden className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}

function SelectGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.GroupLabel>) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-group-label"
      className={cn(
        'px-4 pt-2 pb-1 font-medium text-muted-foreground text-xs uppercase tracking-wide',
        className,
      )}
      {...props}
    />
  )
}

const SelectGroup = SelectPrimitive.Group

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn('my-1 h-px bg-border', className)}
      {...props}
    />
  )
}

type SelectOption<V extends string> = {
  value: V
  label: React.ReactNode
  disabled?: boolean
}

type SelectFieldProps<V extends string> = {
  /** Visible label above the field. Also the combobox's accessible name. */
  label?: React.ReactNode
  /** Accessible name when there is no visible label (or to override it). */
  'aria-label'?: string
  value: V | '' | null
  onValueChange: (value: V) => void
  options: ReadonlyArray<SelectOption<V>>
  /** Shown when the value is empty. */
  placeholder?: React.ReactNode
  disabled?: boolean
  id?: string
  size?: 'default' | 'sm'
  className?: string
  triggerClassName?: string
  'data-testid'?: string
}

/** A labelled dropdown: the replacement for MUI FormControl + Select. */
function SelectField<V extends string>({
  label,
  'aria-label': ariaLabel,
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  id,
  size = 'default',
  className,
  triggerClassName,
  'data-testid': testId,
}: SelectFieldProps<V>) {
  const generatedId = React.useId()
  const triggerId = id ?? generatedId
  const labelId = `${triggerId}-label`
  const items = React.useMemo(
    () =>
      options.map((option) => ({ value: option.value, label: option.label })),
    [options],
  )
  return (
    <div
      data-slot="select-field"
      className={cn('flex flex-col gap-1', className)}
    >
      {label !== undefined && (
        <label
          data-slot="label"
          id={labelId}
          htmlFor={triggerId}
          className="text-muted-foreground text-xs"
        >
          {label}
        </label>
      )}
      <Select
        value={value === '' ? null : value}
        onValueChange={(next) => {
          if (next !== null) onValueChange(next as V)
        }}
        items={items}
        disabled={disabled}
      >
        <SelectTrigger
          id={triggerId}
          size={size}
          aria-label={ariaLabel}
          aria-labelledby={
            ariaLabel === undefined && label !== undefined ? labelId : undefined
          }
          data-testid={testId}
          className={triggerClassName}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export {
  Select,
  SelectContent,
  SelectField,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
}
export type { SelectOption }

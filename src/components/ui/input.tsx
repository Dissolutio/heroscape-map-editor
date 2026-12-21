import * as React from 'react'

import { cn } from '@/lib/utils'

const fieldClasses =
  'w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:border-foreground focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive'

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      className={cn(
        fieldClasses,
        'min-h-11 py-2',
        type === 'color' && 'h-11 cursor-pointer p-1',
        className,
      )}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<'textarea'>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    data-slot="textarea"
    className={cn(fieldClasses, 'min-h-20 resize-y py-2', className)}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: callers pass htmlFor or wrap the control
    <label
      data-slot="label"
      className={cn(
        'select-none text-muted-foreground text-xs leading-tight',
        className,
      )}
      {...props}
    />
  )
}

type TextFieldProps = {
  label?: React.ReactNode
  /** Help text under the field (turns red with `error`). */
  helperText?: React.ReactNode
  error?: boolean
  multiline?: boolean
  rows?: number
  size?: 'default' | 'sm'
  /** Element shown at the end of the field, such as a button. */
  endAdornment?: React.ReactNode
  className?: string
  inputClassName?: string
} & Omit<React.ComponentProps<'input'>, 'size'>

/**
 * A labelled text input: the replacement for MUI's TextField. The label is
 * linked to the input, so the input's accessible name is the label text.
 */
const TextField = React.forwardRef<
  HTMLInputElement | HTMLTextAreaElement,
  TextFieldProps
>(
  (
    {
      label,
      helperText,
      error = false,
      multiline = false,
      rows,
      size = 'default',
      endAdornment,
      className,
      inputClassName,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    const helperId = `${inputId}-helper`
    const sizeClass = size === 'sm' ? 'min-h-9 py-1 text-sm' : undefined
    const shared = {
      id: inputId,
      'aria-invalid': error || undefined,
      'aria-describedby': helperText ? helperId : undefined,
    }
    return (
      <div
        data-slot="text-field"
        className={cn('flex flex-col gap-1', className)}
      >
        {label !== undefined && <Label htmlFor={inputId}>{label}</Label>}
        <div className="relative flex items-center">
          {multiline ? (
            <Textarea
              ref={ref as React.Ref<HTMLTextAreaElement>}
              rows={rows}
              className={cn(sizeClass, inputClassName)}
              {...shared}
              {...(props as React.ComponentProps<'textarea'>)}
            />
          ) : (
            <Input
              ref={ref as React.Ref<HTMLInputElement>}
              className={cn(sizeClass, endAdornment && 'pr-12', inputClassName)}
              {...shared}
              {...props}
            />
          )}
          {endAdornment && (
            <div className="absolute right-1 flex items-center">
              {endAdornment}
            </div>
          )}
        </div>
        {helperText && (
          <p
            data-slot="helper-text"
            id={helperId}
            className={cn(
              'text-xs leading-snug',
              error ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {helperText}
          </p>
        )}
      </div>
    )
  },
)
TextField.displayName = 'TextField'

export { Input, Label, TextField, Textarea }
export type { TextFieldProps }

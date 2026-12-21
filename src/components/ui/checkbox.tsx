import * as React from 'react'
import { MdCheck, MdRemove } from 'react-icons/md'

import { cn } from '@/lib/utils'

/*
 * Checkbox, Switch and Radio are styled native inputs. Native inputs keep the
 * accessible roles, keyboard handling, form behavior and label clicks for free,
 * and work the same with mouse, touch and assistive tech.
 */

type CheckboxProps = Omit<React.ComponentProps<'input'>, 'type' | 'size'> & {
  /** Show a dash instead of a check (some, not all, are selected). */
  indeterminate?: boolean
  size?: 'default' | 'sm'
}

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, indeterminate = false, size = 'default', ...props }, ref) => {
    const innerRef = React.useRef<HTMLInputElement>(null)
    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement)
    React.useEffect(() => {
      if (innerRef.current) innerRef.current.indeterminate = indeterminate
    }, [indeterminate])
    const box = size === 'sm' ? 'size-4' : 'size-[18px]'
    return (
      <span
        data-slot="checkbox"
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center',
          size === 'sm' ? 'p-1' : 'p-1.5',
          className,
        )}
      >
        <input
          ref={innerRef}
          type="checkbox"
          data-slot="checkbox-input"
          className={cn(
            'peer cursor-pointer appearance-none rounded-sm border-2 border-muted-foreground bg-transparent outline-none transition-colors checked:border-primary checked:bg-primary indeterminate:border-primary indeterminate:bg-primary focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-40',
            box,
          )}
          {...props}
        />
        <MdCheck
          aria-hidden
          className={cn(
            'pointer-events-none absolute hidden text-primary-foreground peer-checked:block peer-indeterminate:hidden',
            box,
          )}
        />
        <MdRemove
          aria-hidden
          className={cn(
            'pointer-events-none absolute hidden text-primary-foreground peer-indeterminate:block',
            box,
          )}
        />
      </span>
    )
  },
)
Checkbox.displayName = 'Checkbox'

type SwitchProps = Omit<React.ComponentProps<'input'>, 'type' | 'size'> & {
  size?: 'default' | 'sm'
}

/**
 * On/off switch. It is a native checkbox underneath (role "checkbox"), as the
 * MUI Switch was, so existing browser tests keep finding it by that role.
 */
const Switch = React.forwardRef<HTMLInputElement, SwitchProps>(
  ({ className, size = 'default', ...props }, ref) => {
    const small = size === 'sm'
    return (
      <span
        data-slot="switch"
        className={cn(
          'relative inline-flex shrink-0 items-center',
          small ? 'h-6 w-10 p-1' : 'h-8 w-12 p-1.5',
          className,
        )}
      >
        <input
          ref={ref}
          type="checkbox"
          data-slot="switch-input"
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-default"
          {...props}
        />
        <span
          aria-hidden
          className="h-full w-full rounded-full bg-muted-foreground/40 transition-colors peer-checked:bg-primary/50 peer-focus-visible:ring-2 peer-focus-visible:ring-ring/60 peer-disabled:opacity-40"
        />
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full bg-neutral-200 shadow transition-transform peer-checked:bg-primary peer-disabled:opacity-60',
            small
              ? 'left-0.5 size-4 peer-checked:translate-x-5'
              : 'left-0.5 size-5 peer-checked:translate-x-6',
          )}
        />
      </span>
    )
  },
)
Switch.displayName = 'Switch'

type RadioProps = Omit<React.ComponentProps<'input'>, 'type' | 'size'> & {
  size?: 'default' | 'sm'
}

const Radio = React.forwardRef<HTMLInputElement, RadioProps>(
  ({ className, size = 'default', ...props }, ref) => {
    const box = size === 'sm' ? 'size-4' : 'size-[18px]'
    return (
      <span
        data-slot="radio"
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center',
          size === 'sm' ? 'p-1' : 'p-1.5',
          className,
        )}
      >
        <input
          ref={ref}
          type="radio"
          data-slot="radio-input"
          className={cn(
            'peer cursor-pointer appearance-none rounded-full border-2 border-muted-foreground bg-transparent outline-none transition-colors checked:border-primary focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:opacity-40',
            box,
          )}
          {...props}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute hidden size-2 rounded-full bg-primary peer-checked:block"
        />
      </span>
    )
  },
)
Radio.displayName = 'Radio'

/**
 * A control with its label text, clickable as one: the replacement for MUI's
 * FormControlLabel. The label names the control for assistive tech.
 */
type ControlLabelProps = Omit<React.ComponentProps<'label'>, 'children'> & {
  control: React.ReactNode
  label: React.ReactNode
  labelPlacement?: 'end' | 'start'
  disabled?: boolean
}

// forwardRef: tooltips attach to it.
const ControlLabel = React.forwardRef<HTMLLabelElement, ControlLabelProps>(
  function ControlLabel(
    { control, label, className, labelPlacement = 'end', disabled, ...props },
    ref,
  ) {
    return (
      // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in and rendered inside
      <label
        ref={ref}
        data-slot="control-label"
        className={cn(
          'inline-flex cursor-pointer select-none items-center gap-1 text-sm',
          labelPlacement === 'start' && 'flex-row-reverse justify-end',
          disabled && 'cursor-default opacity-60',
          className,
        )}
        {...props}
      >
        {control}
        <span>{label}</span>
      </label>
    )
  },
)

export { Checkbox, ControlLabel, Radio, Switch }
export type { CheckboxProps, RadioProps, SwitchProps }

/** A labelled group of radios or checkboxes (MUI FormControl + FormLabel). */
function ChoiceGroup({
  label,
  labelId,
  role = 'radiogroup',
  row = false,
  className,
  children,
}: {
  label?: React.ReactNode
  labelId?: string
  role?: 'radiogroup' | 'group'
  row?: boolean
  className?: string
  children: React.ReactNode
}) {
  const generatedId = React.useId()
  const id = labelId ?? generatedId
  return (
    <div data-slot="choice-group" className={cn('flex flex-col', className)}>
      {label !== undefined && (
        <span id={id} className="text-muted-foreground text-sm">
          {label}
        </span>
      )}
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: role is radiogroup or group, both take a label */}
      <div
        role={role}
        aria-labelledby={label !== undefined ? id : undefined}
        className={cn('flex', row ? 'flex-row flex-wrap gap-x-4' : 'flex-col')}
      >
        {children}
      </div>
    </div>
  )
}

export { ChoiceGroup }

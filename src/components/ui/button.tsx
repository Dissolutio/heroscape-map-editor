import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { type VariantProps, cva } from 'class-variance-authority'
import * as React from 'react'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium text-sm leading-tight transition-[color,background-color,border-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-40 data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1.15em]",
  {
    variants: {
      variant: {
        /** Filled, for the main action (MUI "contained"). */
        default:
          'bg-primary text-primary-foreground shadow-sm hover:bg-primary/85',
        /** Bordered (MUI "outlined"). */
        outline:
          'border border-primary/50 text-primary hover:border-primary hover:bg-primary/10',
        /** Text only (MUI "text", the MUI default). */
        ghost: 'text-primary hover:bg-primary/10',
        /** Neutral text button that inherits the surrounding color. */
        plain: 'text-current hover:bg-accent',
        /** Neutral bordered button that inherits the surrounding color. */
        'plain-outline':
          'border border-current/40 text-current hover:bg-accent',
        destructive:
          'bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/85',
        'destructive-outline':
          'border border-destructive/50 text-destructive hover:border-destructive hover:bg-destructive/10',
        'destructive-ghost': 'text-destructive hover:bg-destructive/10',
        warning:
          'bg-warning text-warning-foreground shadow-sm hover:bg-warning/85',
        'warning-outline':
          'border border-warning/50 text-warning hover:border-warning hover:bg-warning/10',
        'warning-ghost': 'text-warning hover:bg-warning/10',
        info: 'bg-info text-info-foreground shadow-sm hover:bg-info/85',
        'info-outline':
          'border border-info/50 text-info hover:border-info hover:bg-info/10',
        'info-ghost': 'text-info hover:bg-info/10',
        secondary:
          'bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/85',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-9 px-4 py-1.5',
        sm: 'min-h-8 px-2.5 py-1 text-[0.8125rem]',
        lg: 'min-h-11 px-6 py-2 text-base',
        icon: 'size-10 rounded-full p-0',
        'icon-sm': 'size-8 rounded-full p-0',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'default',
    },
  },
)

type ButtonProps = React.ComponentPropsWithoutRef<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>

/**
 * Button. Defaults to `type="button"` (so it never submits a form by accident)
 * and to the quiet `ghost` variant, like MUI's default text button.
 */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type, ...props }, ref) => {
    return (
      <ButtonPrimitive
        ref={ref}
        data-slot="button"
        type={props.render ? type : (type ?? 'button')}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'

type IconButtonProps = Omit<ButtonProps, 'size'> & {
  size?: 'default' | 'sm'
}

/** Round, icon-only button. Always give it an `aria-label`. */
const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ variant = 'plain', size = 'default', ...props }, ref) => (
    <Button
      ref={ref}
      data-slot="icon-button"
      variant={variant}
      size={size === 'sm' ? 'icon-sm' : 'icon'}
      {...props}
    />
  ),
)
IconButton.displayName = 'IconButton'

/**
 * Buttons joined into one bordered row (MUI ButtonGroup, outlined). Give it
 * an `aria-label` when the buttons need a shared name.
 */
function ButtonGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div
      role="group"
      data-slot="button-group"
      className={cn(
        'inline-flex w-fit items-stretch [&>*:first-child]:rounded-l-md [&>*:last-child]:rounded-r-md [&>*:not(:first-child)]:-ml-px [&>*]:rounded-none [&>*]:border [&>*]:border-primary/50',
        className,
      )}
      {...props}
    />
  )
}

export { Button, ButtonGroup, IconButton, buttonVariants }
export type { ButtonProps, IconButtonProps }

import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { type VariantProps, cva } from 'class-variance-authority'
import type * as React from 'react'
import {
  MdCheckCircleOutline,
  MdErrorOutline,
  MdInfoOutline,
  MdWarningAmber,
} from 'react-icons/md'

import { cn } from '@/lib/utils'

const alertVariants = cva(
  'flex w-full items-start gap-3 rounded-md px-4 py-2 text-sm leading-relaxed',
  {
    variants: {
      severity: {
        info: 'bg-info/10 text-foreground [&>svg]:text-info',
        warning: 'bg-warning/10 text-foreground [&>svg]:text-warning',
        error: 'bg-destructive/10 text-foreground [&>svg]:text-destructive',
        success: 'bg-success/10 text-foreground [&>svg]:text-success',
      },
    },
    defaultVariants: { severity: 'info' },
  },
)

const alertIcons = {
  info: MdInfoOutline,
  warning: MdWarningAmber,
  error: MdErrorOutline,
  success: MdCheckCircleOutline,
}

/** A message box with role "alert" (MUI Alert). */
function Alert({
  className,
  severity = 'info',
  icon,
  action,
  children,
  ...props
}: React.ComponentProps<'div'> &
  VariantProps<typeof alertVariants> & {
    /** Replace the icon, or pass `false` for none. */
    icon?: React.ReactNode | false
    /** Buttons shown at the end of the alert. */
    action?: React.ReactNode
  }) {
  const Icon = alertIcons[severity ?? 'info']
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ severity }), className)}
      {...props}
    >
      {icon === false
        ? null
        : (icon ?? <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />)}
      <div className="min-w-0 flex-1">{children}</div>
      {action && (
        <div className="-my-1 ml-auto flex shrink-0 items-center">{action}</div>
      )}
    </div>
  )
}

/** Spinning progress circle (MUI CircularProgress). */
function Spinner({
  className,
  size = 40,
  ...props
}: React.ComponentProps<'span'> & { size?: number }) {
  return (
    <span
      data-slot="spinner"
      role="progressbar"
      aria-label={props['aria-label'] ?? 'Loading'}
      className={cn(
        'inline-block animate-spin rounded-full border-[3px] border-primary border-t-transparent',
        className,
      )}
      style={{ width: size, height: size, ...props.style }}
      {...props}
    />
  )
}

function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'rounded-lg border border-border bg-card text-card-foreground',
        className,
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-content" className={cn('p-4', className)} {...props} />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center gap-2 px-4 pb-4', className)}
      {...props}
    />
  )
}

function Separator({
  className,
  orientation = 'horizontal',
  ...props
}: React.ComponentProps<'hr'> & { orientation?: 'horizontal' | 'vertical' }) {
  return (
    <hr
      data-slot="separator"
      aria-orientation={orientation}
      className={cn(
        'm-0 shrink-0 border-0 bg-border',
        orientation === 'horizontal'
          ? 'h-px w-full'
          : 'h-auto w-px self-stretch',
        className,
      )}
      {...props}
    />
  )
}

/** A small count bubble on the corner of its child (MUI Badge). */
function Badge({
  className,
  content,
  invisible = false,
  children,
  ...props
}: React.ComponentProps<'span'> & {
  content: React.ReactNode
  invisible?: boolean
}) {
  return (
    <span data-slot="badge" className="relative inline-flex" {...props}>
      {children}
      {!invisible && (
        <span
          className={cn(
            'absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 font-medium text-[0.75rem] text-primary-foreground leading-none',
            className,
          )}
        >
          {content}
        </span>
      )}
    </span>
  )
}

/** Show and hide content with a height animation (MUI Collapse). */
function Collapse({
  open,
  className,
  children,
  keepMounted = false,
}: {
  open: boolean
  className?: string
  children: React.ReactNode
  keepMounted?: boolean
}) {
  return (
    <CollapsiblePrimitive.Root open={open}>
      <CollapsiblePrimitive.Panel
        data-slot="collapse"
        keepMounted={keepMounted}
        className={cn(
          'h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0',
          className,
        )}
      >
        {children}
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  )
}

export {
  Alert,
  Badge,
  Card,
  CardContent,
  CardFooter,
  Collapse,
  Separator,
  Spinner,
}

import type React from 'react'
import { cn } from '@/lib/utils'
import { useControlsWidthContext } from './useControlWidth'

type Props = {
  primary: string
  onClick: React.MouseEventHandler<HTMLElement> | undefined
  icon: React.ReactNode
  endIcon?: React.ReactNode
  title?: string
  disabled?: boolean
  isError?: boolean
  ariaExpanded?: boolean
  ariaControls?: string
}

/** A full-width list row that acts as a button (icon, text, optional end icon). */
export const ControlTabsListItemButton = ({
  primary,
  onClick,
  icon,
  endIcon,
  title,
  disabled,
  isError,
  ariaExpanded,
  ariaControls,
}: Props) => {
  const { isSmallControls, isMediumControls } = useControlsWidthContext()
  return (
    <button
      type="button"
      data-slot="list-item-button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={cn(
        'flex min-h-8 w-full cursor-pointer items-center px-4 py-2 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent disabled:cursor-default disabled:opacity-40',
        isError
          ? 'text-destructive shadow-[3px_0_3px_#d32f2f,-3px_0_3px_#d32f2f]'
          : 'text-muted-foreground',
      )}
    >
      <span className="flex min-w-[26px] shrink-0 items-center">{icon}</span>
      <span
        className={cn(
          'grow',
          isSmallControls
            ? 'text-[8px]'
            : isMediumControls
              ? 'text-xs'
              : 'text-base',
        )}
      >
        {primary}
      </span>
      {endIcon && (
        <span className="flex w-5 shrink-0 items-center">{endIcon}</span>
      )}
    </button>
  )
}

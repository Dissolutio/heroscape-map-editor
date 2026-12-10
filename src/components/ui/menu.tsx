import { Menu as MenuPrimitive } from '@base-ui/react/menu'
import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * Menu parts (shadcn's "DropdownMenu"), on Base UI.
 *
 * To open a menu at a point (a right-click menu), leave out `MenuTrigger`,
 * control `open` on `Menu`, and pass `anchor` to `MenuContent`, for example
 * `anchorAtPoint(x, y)`.
 */
const Menu = MenuPrimitive.Root

function MenuTrigger(
  props: React.ComponentProps<typeof MenuPrimitive.Trigger>,
) {
  return <MenuPrimitive.Trigger data-slot="menu-trigger" {...props} />
}

type Anchor = React.ComponentProps<typeof MenuPrimitive.Positioner>['anchor']

function MenuContent({
  className,
  anchor,
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Popup> & {
  anchor?: Anchor
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
}) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        data-slot="menu-positioner"
        className="z-[1350] outline-none"
        anchor={anchor}
        side={side}
        align={align}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          data-slot="menu-content"
          className={cn(
            'max-h-[var(--available-height)] min-w-40 overflow-y-auto rounded-md bg-popover py-1 text-popover-foreground shadow-xl outline-none transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0',
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

function MenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Item>) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      className={cn(
        'flex min-h-9 cursor-pointer select-none items-center gap-2 px-4 py-1.5 text-sm outline-none data-disabled:cursor-default data-highlighted:bg-accent data-disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}

function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator
      data-slot="menu-separator"
      className={cn('my-1 h-px bg-border', className)}
      {...props}
    />
  )
}

/** A zero-size anchor at a screen point, for menus opened by right-click. */
function anchorAtPoint(left: number, top: number) {
  return {
    getBoundingClientRect: () => DOMRect.fromRect({ x: left, y: top }),
  }
}

export {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  anchorAtPoint,
}

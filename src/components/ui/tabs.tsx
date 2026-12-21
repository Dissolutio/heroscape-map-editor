import { Tabs as TabsPrimitive } from '@base-ui/react/tabs'
import type * as React from 'react'

import { cn } from '@/lib/utils'

/** Tabs parts, shadcn style, on Base UI. */
function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn(
        'flex gap-2 data-[orientation=vertical]:flex-row data-[orientation=horizontal]:flex-col',
        className,
      )}
      {...props}
    />
  )
}

function TabsList({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'relative z-0 flex border-border data-[orientation=vertical]:flex-col data-[orientation=horizontal]:border-b data-[orientation=vertical]:border-r',
        className,
      )}
      {...props}
    >
      {children}
      <TabsPrimitive.Indicator className="absolute -z-10 bg-primary transition-[left,top,width,height] duration-200 data-[orientation=horizontal]:bottom-0 data-[orientation=horizontal]:left-[var(--active-tab-left)] data-[orientation=vertical]:right-0 data-[orientation=vertical]:top-[var(--active-tab-top)] data-[orientation=horizontal]:h-0.5 data-[orientation=vertical]:h-[var(--active-tab-height)] data-[orientation=horizontal]:w-[var(--active-tab-width)] data-[orientation=vertical]:w-0.5" />
    </TabsPrimitive.List>
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Tab>) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        'inline-flex min-h-10 cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 font-medium text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-disabled:cursor-default data-active:text-primary data-disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Panel>) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn('min-w-0 flex-1 outline-none', className)}
      {...props}
    />
  )
}

export { Tabs, TabsContent, TabsList, TabsTrigger }

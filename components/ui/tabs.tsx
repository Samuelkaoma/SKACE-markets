'use client'

import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'

import { cn } from '@/lib/utils'

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    />
  )
}

/**
 * One highlight slides between the tabs. It is a full-size layer cut down with clip-path, so moving
 * it never changes the layout. Until it is measured, the active tab shows its own background.
 */
function TabsList({ className, children, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  const list = React.useRef<HTMLDivElement>(null)
  const [clip, setClip] = React.useState<string>()

  React.useEffect(() => {
    const element = list.current
    if (!element) return

    const measure = () => {
      const active = element.querySelector<HTMLElement>('[role=tab][data-state=active]')
      if (!active) return
      const right = element.clientWidth - active.offsetLeft - active.offsetWidth
      const bottom = element.clientHeight - active.offsetTop - active.offsetHeight
      setClip(`inset(${active.offsetTop}px ${right}px ${bottom}px ${active.offsetLeft}px round 7px)`)
    }

    measure()
    const changes = new MutationObserver(measure)
    changes.observe(element, { subtree: true, attributeFilter: ['data-state'] })
    const size = new ResizeObserver(measure)
    size.observe(element)
    return () => {
      changes.disconnect()
      size.disconnect()
    }
  }, [])

  return (
    <TabsPrimitive.List
      ref={list}
      data-slot="tabs-list"
      data-measured={clip ? '' : undefined}
      className={cn(
        'group/tabs relative inline-flex h-10 w-fit items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground',
        className,
      )}
      {...props}
    >
      {clip && (
        <span
          aria-hidden
          style={{ clipPath: clip }}
          className="absolute inset-0 bg-card transition-[clip-path] duration-200 ease-out motion-reduce:transition-none dark:bg-secondary"
        />
      )}
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-[7px] px-3 text-sm font-medium whitespace-nowrap outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground group-not-data-measured/tabs:data-[state=active]:bg-card dark:group-not-data-measured/tabs:data-[state=active]:bg-secondary [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }

"use client"

import { useState, type ReactNode } from "react"

import { AttentionList, StatRow, type AttentionItem } from "@/components/dashboard/primitives"
import { DashboardTopbar } from "@/components/dashboard-topbar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { DashboardMetric } from "@/lib/server/dashboard-service"
import type { SessionUser } from "@/lib/types"

export interface DashboardTab {
  id: string
  label: string
  count?: number
  content: (open: (tab: string) => void) => ReactNode
}

/** The frame every role shares: what needs you first, then the work, then the numbers. */
export function DashboardPage({
  session,
  title,
  summary,
  attention,
  nothingWaiting,
  stats,
  tabs,
}: {
  session: SessionUser
  title: string
  summary: ReactNode
  attention: AttentionItem[]
  nothingWaiting: string
  stats: DashboardMetric[]
  tabs: DashboardTab[]
}) {
  // Account reminders can wait. The page opens on work.
  const [tab, setTab] = useState(attention.find((item) => item.tab !== "account")?.tab ?? tabs[0].id)

  const openFromList = (id: string) => {
    setTab(id)
    document.getElementById("work")?.scrollIntoView({ block: "start" })
  }

  return (
    <>
      <DashboardTopbar session={session} />
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-6">
        <div className="grid gap-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
            <p className="mt-1 text-muted-foreground tabular-nums">{summary}</p>
          </div>
          <AttentionList items={attention} onOpen={openFromList} empty={nothingWaiting} />
        </div>

        <Tabs id="work" value={tab} onValueChange={setTab} className="min-w-0 scroll-mt-20 gap-5">
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
            <TabsList className="h-10">
              {tabs.map(({ id, label, count }) => (
                <TabsTrigger key={id} value={id} className="px-3 data-[state=active]:bg-secondary dark:data-[state=active]:bg-secondary">
                  {label}
                  {count !== undefined && (
                    <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {tabs.map(({ id, content }) => (
            <TabsContent key={id} value={id} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring">
              {content(setTab)}
            </TabsContent>
          ))}
        </Tabs>

        <StatRow stats={stats} />
      </div>
    </>
  )
}

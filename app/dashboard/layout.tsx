import type { ReactNode } from "react"

import { Toaster } from "@/components/ui/sonner"
import { requireSessionUser } from "@/lib/server/auth"

export const dynamic = "force-dynamic"

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireSessionUser()

  return (
    <main className="min-h-dvh bg-background">
      {children}
      <Toaster position="bottom-center" />
    </main>
  )
}

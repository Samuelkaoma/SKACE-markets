"use client"

import { Activity, LogOut } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useAction } from "@/hooks/use-action"
import type { SessionUser } from "@/lib/types"

const ROLE_LABEL = { freelancer: "Worker", employer: "Employer", admin: "Admin" }

export function DashboardTopbar({ session }: { session: SessionUser }) {
  const router = useRouter()
  const { run, pending } = useAction()

  const signOut = async () => {
    if (await run("/api/auth/logout", {}, "You are signed out.")) router.push("/auth")
  }

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Activity className="size-5 text-primary" aria-hidden />
          SKACE Markets
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <p className="hidden truncate text-sm text-muted-foreground sm:block">
            {session.name}, {ROLE_LABEL[session.role]}
          </p>
          <Button variant="ghost" size="sm" onClick={() => void signOut()} disabled={pending}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </div>
    </header>
  )
}

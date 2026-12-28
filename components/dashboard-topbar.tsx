"use client"

import { LogOut } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { useAction } from "@/hooks/use-action"
import type { SessionUser } from "@/lib/types"

const ROLE_LABEL = { freelancer: "Worker", employer: "Employer", admin: "Admin" }

/** The bar on every page. Pass null for someone who has not signed in. */
export function DashboardTopbar({ session }: { session: SessionUser | null }) {
  const router = useRouter()
  const { run, pending } = useAction()

  const signOut = async () => {
    if (await run("/api/auth/logout", {}, "You are signed out.")) router.push("/auth")
  }

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link
          href="/"
          className="mr-auto flex items-center gap-2 rounded-md font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {/* Money held between two people. */}
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
            <rect width="4" height="20" rx="1.5" className="fill-primary" />
            <circle cx="10" cy="10" r="3" className="fill-held" />
            <rect x="16" width="4" height="20" rx="1.5" className="fill-primary" />
          </svg>
          <span>SKACE<span className="hidden sm:inline"> Markets</span></span>
        </Link>
        {session && (
          <p className="hidden truncate text-sm text-muted-foreground md:block">
            {session.name}, {ROLE_LABEL[session.role]}
          </p>
        )}
        <Button variant="ghost" size="sm" asChild>
          <Link href="/forum">Forum</Link>
        </Button>
        {session ? (
          <>
            <Button variant="ghost" size="sm" asChild>
              <Link href={session.dashboardPath}>Your work</Link>
            </Button>
            <Button variant="ghost" size="sm" aria-label="Sign out" onClick={() => void signOut()} disabled={pending}>
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </>
        ) : (
          <Button size="sm" asChild>
            <Link href="/auth">Sign in</Link>
          </Button>
        )}
      </div>
    </header>
  )
}

import { ChevronLeft } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { DashboardTopbar } from "@/components/dashboard-topbar"
import type { SessionUser } from "@/lib/types"

export function ForumPage({
  session,
  title,
  hint,
  back,
  children,
}: {
  session: SessionUser | null
  title: string
  hint?: string
  back?: { href: string; label: string }
  children: ReactNode
}) {
  return (
    <>
      <DashboardTopbar session={session} />
      <main className="mx-auto grid w-full max-w-4xl gap-6 px-4 py-8 sm:px-6">
        <div>
          {back && (
            <Link href={back.href} className="mb-2 inline-flex items-center gap-1 rounded text-sm text-muted-foreground hover:text-foreground">
              <ChevronLeft className="size-4" aria-hidden />
              {back.label}
            </Link>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-balance break-words sm:text-3xl">{title}</h1>
          {hint && <p className="mt-1 text-muted-foreground">{hint}</p>}
        </div>
        {children}
      </main>
    </>
  )
}

export function Pages({ page, pages, href }: { page: number; pages: number; href: string }) {
  if (pages === 1) return null
  const link = "rounded-md border px-3 py-1.5 hover:bg-secondary"

  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4 text-sm">
      {page > 1 ? <Link className={link} href={`${href}?page=${page - 1}`}>Previous page</Link> : <span />}
      <span className="text-muted-foreground tabular-nums">Page {page} of {pages}</span>
      {page < pages ? <Link className={link} href={`${href}?page=${page + 1}`}>Next page</Link> : <span />}
    </nav>
  )
}

export function SignInToPost() {
  return (
    <p className="rounded-xl border border-dashed p-5 text-sm">
      <Link href="/auth" className="font-medium text-primary underline underline-offset-4">Sign in</Link> to post here.
    </p>
  )
}

export function readPage(value: string | string[] | undefined) {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 && page < 100_000 ? page : 1
}

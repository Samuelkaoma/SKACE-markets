import { redirect } from "next/navigation"

import { AuthPanel } from "@/components/auth/auth-panel"
import { DashboardTopbar } from "@/components/dashboard-topbar"
import { getCurrentSessionUser } from "@/lib/server/auth"
import { listDemoAccounts } from "@/lib/server/marketplace-repository"

export default async function AuthPage() {
  const session = await getCurrentSessionUser()
  if (session) redirect(session.dashboardPath)

  return (
    <>
      <DashboardTopbar session={null} />
      <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Join SKACE Markets</h1>
        <AuthPanel accounts={listDemoAccounts()} />
      </main>
    </>
  )
}

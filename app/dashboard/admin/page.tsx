import { AdminDashboardView } from "@/components/dashboard/admin-dashboard-view"
import { getAccountProfile } from "@/lib/server/account-service"
import { requireRole } from "@/lib/server/auth"
import { getAdminDashboardSnapshot } from "@/lib/server/dashboard-service"

export default async function AdminDashboardPage() {
  const session = await requireRole("admin")
  return <AdminDashboardView data={getAdminDashboardSnapshot()} account={getAccountProfile(session.id)} session={session} />
}

import { ensure } from "@/lib/domain/errors"
import { ok, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { getEmployerDashboardSnapshot, getFreelancerDashboardSnapshot } from "@/lib/server/dashboard-service"

/** Everything the phone app shows. The account always comes from the session, never from the request. */
export async function GET() {
  return withErrorBoundary(async () => {
    const { id, role, name } = await requireApiSession()
    ensure(role !== "admin", "forbidden", "Admins use the website.")

    return ok({
      user: { id, role, name },
      dashboard: role === "employer" ? getEmployerDashboardSnapshot(id) : getFreelancerDashboardSnapshot(id),
    })
  })
}

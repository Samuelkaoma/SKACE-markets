import { NearbyWorkersQuerySchema } from "@/lib/contracts/api"
import { ok, parseQuery, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { findNearbyWorkers } from "@/lib/server/quick-task-service"

export async function GET(request: Request) {
  return withErrorBoundary(async () => {
    await requireApiSession("employer")
    return ok(findNearbyWorkers(parseQuery(request, NearbyWorkersQuerySchema)))
  })
}

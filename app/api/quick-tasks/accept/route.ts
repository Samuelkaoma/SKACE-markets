import { QuickTaskActionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { acceptQuickTask } from "@/lib/server/quick-task-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const { taskId } = await parseBody(request, QuickTaskActionSchema)

    return ok(acceptQuickTask({ taskId, freelancerId: session.id }), 201)
  })
}

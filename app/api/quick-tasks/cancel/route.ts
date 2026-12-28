import { QuickTaskActionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { cancelQuickTask } from "@/lib/server/quick-task-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const { taskId } = await parseBody(request, QuickTaskActionSchema)

    return ok(cancelQuickTask({ taskId, employerId: session.id }))
  })
}

import { isSeriousRisk } from "@/lib/ai/scamDetector"
import { QuickTaskCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { postQuickTask } from "@/lib/server/quick-task-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const payload = await parseBody(request, QuickTaskCreateSchema)
    const { id, scamCheck } = postQuickTask({ ...payload, employerId: session.id })

    return ok({ id, flagged: isSeriousRisk(scamCheck.level) }, 201)
  })
}

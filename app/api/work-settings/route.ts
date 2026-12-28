import { WorkSettingsSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { updateWorkSettings } from "@/lib/server/quick-task-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const settings = await parseBody(request, WorkSettingsSchema)

    return ok(updateWorkSettings(session.id, settings))
  })
}

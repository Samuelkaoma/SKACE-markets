import { FindingActionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { askAdminAboutFinding } from "@/lib/server/bug-hunt-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const input = await parseBody(request, FindingActionSchema)

    return ok(askAdminAboutFinding({ ...input, finderId: session.id }))
  })
}

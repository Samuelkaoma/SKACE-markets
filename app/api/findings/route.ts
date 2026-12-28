import { FindingCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { submitFinding } from "@/lib/server/bug-hunt-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const input = await parseBody(request, FindingCreateSchema)

    return ok(submitFinding({ ...input, finderId: session.id }), 201)
  })
}

import { HireActionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { leaveHire } from "@/lib/server/marketplace-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const input = await parseBody(request, HireActionSchema)

    return ok(leaveHire({ ...input, userId: session.id }))
  })
}

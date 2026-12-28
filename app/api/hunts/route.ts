import { HuntCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { openHunt } from "@/lib/server/bug-hunt-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const input = await parseBody(request, HuntCreateSchema)

    return ok(openHunt({ ...input, ownerId: session.id }), 201)
  })
}

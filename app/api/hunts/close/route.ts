import { HuntActionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { closeHunt } from "@/lib/server/bug-hunt-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const input = await parseBody(request, HuntActionSchema)

    return ok(closeHunt({ ...input, ownerId: session.id }))
  })
}

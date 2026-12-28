import { ThanksSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { thankPost } from "@/lib/server/forum-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const input = await parseBody(request, ThanksSchema)

    return ok(thankPost({ ...input, userId: session.id }), 201)
  })
}

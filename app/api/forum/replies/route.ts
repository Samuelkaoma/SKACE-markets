import { ReplyCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { replyToTopic } from "@/lib/server/forum-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const input = await parseBody(request, ReplyCreateSchema)

    return ok(replyToTopic({ ...input, author: session }), 201)
  })
}

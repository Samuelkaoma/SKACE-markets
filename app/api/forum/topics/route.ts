import { TopicCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { createTopic } from "@/lib/server/forum-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const input = await parseBody(request, TopicCreateSchema)

    return ok(createTopic({ ...input, author: session }), 201)
  })
}

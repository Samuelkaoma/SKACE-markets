import { ReportSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { reportPost } from "@/lib/server/moderation-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const input = await parseBody(request, ReportSchema)

    return ok(reportPost({ ...input, reporterId: session.id }), 201)
  })
}

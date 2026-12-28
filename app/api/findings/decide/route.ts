import { FindingDecisionSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { decideFinding, settleAppeal } from "@/lib/server/bug-hunt-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const { findingId, ...decision } = await parseBody(request, FindingDecisionSchema)

    return ok(
      session.role === "admin"
        ? settleAppeal({ findingId, decision })
        : decideFinding({ findingId, decision, ownerId: session.id }),
    )
  })
}

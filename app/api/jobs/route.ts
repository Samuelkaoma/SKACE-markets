import { isSeriousRisk } from "@/lib/ai/scamDetector"
import { JobCreateSchema } from "@/lib/contracts/api"
import { createMarketplaceJob } from "@/lib/server/marketplace-service"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const payload = await parseBody(request, JobCreateSchema)
    const { job, scamCheck } = createMarketplaceJob({
      employerId: session.id,
      ...payload,
    })

    // The author learns that a check is due, not which words set it off.
    return ok({ job, flagged: isSeriousRisk(scamCheck.level) }, 201)
  })
}

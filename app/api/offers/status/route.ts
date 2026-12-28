import { OfferStatusSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { setOfferActive } from "@/lib/server/offer-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const input = await parseBody(request, OfferStatusSchema)

    return ok(setOfferActive({ ...input, workerId: session.id }))
  })
}

import { OfferCreateSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { createOffer } from "@/lib/server/offer-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const input = await parseBody(request, OfferCreateSchema)

    return ok(createOffer({ ...input, workerId: session.id }), 201)
  })
}

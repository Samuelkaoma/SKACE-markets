import { OfferOrderSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { orderOffer } from "@/lib/server/offer-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("employer")
    const input = await parseBody(request, OfferOrderSchema)

    return ok(orderOffer({ ...input, employerId: session.id }), 201)
  })
}

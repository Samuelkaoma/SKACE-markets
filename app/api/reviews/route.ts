import { ReviewCreateSchema, ReviewsQuerySchema } from "@/lib/contracts/api"
import { listPublicReviews } from "@/lib/server/marketplace-repository"
import { submitMarketplaceReview } from "@/lib/server/marketplace-service"
import { ok, parseBody, parseQuery, requireApiSession, withErrorBoundary } from "@/lib/server/api"

export async function GET(request: Request) {
  return withErrorBoundary(async () => {
    await requireApiSession()
    return ok(listPublicReviews(parseQuery(request, ReviewsQuerySchema).userId))
  })
}

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const payload = await parseBody(request, ReviewCreateSchema)
    const review = submitMarketplaceReview({
      authorUserId: session.id,
      ...payload,
    })

    return ok(review, 201)
  })
}

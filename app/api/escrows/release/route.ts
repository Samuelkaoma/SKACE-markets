import { HireActionSchema } from "@/lib/contracts/api"
import { releaseHireEscrow } from "@/lib/server/marketplace-service"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    const payload = await parseBody(request, HireActionSchema)
    const escrow = releaseHireEscrow({
      actor: session,
      ...payload,
    })

    return ok(escrow)
  })
}

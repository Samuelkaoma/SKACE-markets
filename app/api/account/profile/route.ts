import { ProfileSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { updateProfile } from "@/lib/server/account-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession()
    return ok(updateProfile(session, await parseBody(request, ProfileSchema)))
  })
}

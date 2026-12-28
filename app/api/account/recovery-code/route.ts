import { RecoveryCodeSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { createRecoveryCode } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const user = await requireApiSession()
    const { password } = await parseBody(request, RecoveryCodeSchema)
    return ok({ code: await createRecoveryCode({ userId: user.id, password }) }, 201)
  })
}

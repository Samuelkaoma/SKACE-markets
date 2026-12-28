import { PasswordRecoverySchema } from "@/lib/contracts/api"
import { clientAddress, ok, parseBody, withErrorBoundary } from "@/lib/server/api"
import { attachSessionCookie, recoverAccount } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const input = await parseBody(request, PasswordRecoverySchema)
    const session = await recoverAccount({ ...input, address: clientAddress(request) })

    return attachSessionCookie(ok({ user: session.user }), session.sessionId, session.expiresAt)
  })
}

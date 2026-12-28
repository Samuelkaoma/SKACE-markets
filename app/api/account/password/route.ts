import { PasswordChangeSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { attachSessionCookie, changePassword } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const user = await requireApiSession()
    const input = await parseBody(request, PasswordChangeSchema)
    const session = await changePassword({ ...input, userId: user.id })

    return attachSessionCookie(ok({ changed: true }), session.sessionId, session.expiresAt)
  })
}

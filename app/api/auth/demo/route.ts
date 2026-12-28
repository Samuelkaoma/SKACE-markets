import { DemoLoginSchema } from "@/lib/contracts/api"
import { ok, parseBody, withErrorBoundary } from "@/lib/server/api"
import { attachSessionCookie, createSessionForDemoUser } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const { userId, demoCode } = await parseBody(request, DemoLoginSchema)
    const session = createSessionForDemoUser(userId, demoCode)

    return attachSessionCookie(ok({ user: session.user }), session.sessionId, session.expiresAt)
  })
}

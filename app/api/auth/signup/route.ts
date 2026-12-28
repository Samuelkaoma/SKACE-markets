import { SignUpSchema } from "@/lib/contracts/api"
import { clientAddress, ok, parseBody, withErrorBoundary } from "@/lib/server/api"
import { signUp } from "@/lib/server/account-service"
import { attachSessionCookie, startSessionFor } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const input = await parseBody(request, SignUpSchema)
    const session = startSessionFor(await signUp({ ...input, address: clientAddress(request) }))

    return attachSessionCookie(ok({ user: session.user }, 201), session.sessionId, session.expiresAt)
  })
}

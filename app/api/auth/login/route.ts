import { SignInSchema } from "@/lib/contracts/api"
import { clientAddress, ok, parseBody, withErrorBoundary } from "@/lib/server/api"
import { attachSessionCookie, signIn } from "@/lib/server/auth"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const input = await parseBody(request, SignInSchema)
    const session = await signIn({ ...input, address: clientAddress(request) })

    return attachSessionCookie(ok({ user: session.user }), session.sessionId, session.expiresAt)
  })
}

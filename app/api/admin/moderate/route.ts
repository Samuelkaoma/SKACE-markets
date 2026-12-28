import { ModerationSchema } from "@/lib/contracts/api"
import { ok, parseBody, requireApiSession, withErrorBoundary } from "@/lib/server/api"
import { dismissFlag, restoreAccount, suspendAccount, takeDown } from "@/lib/server/moderation-service"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("admin")
    const input = { ...(await parseBody(request, ModerationSchema)), adminId: session.id }

    switch (input.action) {
      case "take-down":
        return ok(takeDown(input))
      case "suspend":
        return ok(suspendAccount(input))
      case "restore":
        return ok(restoreAccount(input))
      case "dismiss-flag":
        return ok(dismissFlag(input))
    }
  })
}

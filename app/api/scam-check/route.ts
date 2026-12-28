import { ScamCheckRequestSchema } from "@/lib/contracts/api"
import { analyzeContentForScam } from "@/lib/ai/scamDetector"
import { clientAddress, ok, parseBody, withErrorBoundary } from "@/lib/server/api"
import { limitRate } from "@/lib/server/rate-limit"

export async function POST(request: Request) {
  return withErrorBoundary(async () => {
    limitRate(`scam-check:${clientAddress(request)}`, 60, 10)
    const { content } = await parseBody(request, ScamCheckRequestSchema)
    const result = analyzeContentForScam(content)

    return ok(result)
  })
}

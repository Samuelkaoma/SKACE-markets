import { RecommendationQuerySchema } from "@/lib/contracts/api"
import { isSeriousRisk, scanJob } from "@/lib/ai/scamDetector"
import { rankJobsForUser } from "@/lib/ai/recommendationEngine"
import { getFreelancerById, listOpenJobs } from "@/lib/server/marketplace-repository"
import type { JobMatch } from "@/lib/types"
import { invariant, ok, parseQuery, withErrorBoundary } from "@/lib/server/api"

export async function GET(request: Request) {
  return withErrorBoundary(async () => {
    const { userId } = parseQuery(request, RecommendationQuerySchema)
    const freelancer = getFreelancerById(userId)

    invariant(freelancer, 404, "USER_NOT_FOUND", "Freelancer profile was not found.")

    const recommendations = rankJobsForUser(
      freelancer.skills,
      freelancer.location,
      listOpenJobs().filter((job) => !isSeriousRisk(scanJob(job).level)),
      freelancer.trustScore,
    )

    // Public route: never send whole jobs, which list who applied.
    return ok(
      recommendations.map(
        ({ id, title, company, budgetMin, budgetMax, matchScore, reasons }): JobMatch => ({
          id,
          title,
          company,
          budgetMin,
          budgetMax,
          matchScore,
          reasons,
        }),
      ),
    )
  })
}

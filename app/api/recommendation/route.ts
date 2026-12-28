import { isSeriousRisk, scanJob } from "@/lib/ai/scamDetector"
import { rankJobsForUser } from "@/lib/ai/recommendationEngine"
import { getFreelancerById, listOpenJobs } from "@/lib/server/marketplace-repository"
import type { JobMatch } from "@/lib/types"
import { invariant, ok, requireApiSession, withErrorBoundary } from "@/lib/server/api"

export async function GET() {
  return withErrorBoundary(async () => {
    const session = await requireApiSession("freelancer")
    const freelancer = getFreelancerById(session.id)

    invariant(freelancer, 404, "USER_NOT_FOUND", "Freelancer profile was not found.")

    const recommendations = rankJobsForUser(
      freelancer.skills,
      freelancer.location,
      listOpenJobs().filter((job) => !isSeriousRisk(scanJob(job).level)),
      freelancer.trustScore,
    )

    // Never send whole jobs, which list who applied.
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

import type { Job, RecommendedJob } from "@/lib/types"

const normalize = (value: string) => value.trim().toLowerCase()

export const rankJobsForUser = (
  userSkills: string[],
  userLocation: string,
  jobs: Job[],
  trustScore = 75,
): RecommendedJob[] => {
  const normalizedSkills = userSkills.map(normalize)
  const normalizedLocation = normalize(userLocation)

  return jobs
    .map((job) => {
      const normalizedTags = job.tags.map(normalize)
      const matchedTags = normalizedTags.filter((tag) =>
        normalizedSkills.some((skill) => skill.includes(tag) || tag.includes(skill)),
      )
      const matchedCertifications = job.certifications.filter((certification) =>
        normalizedSkills.some((skill) =>
          normalize(certification).includes(skill) || skill.includes(normalize(certification)),
        ),
      )
      const matchedTools = job.tools.filter((tool) =>
        normalizedSkills.some((skill) =>
          normalize(tool).includes(skill) || skill.includes(normalize(tool)),
        ),
      )

      let score = matchedTags.length * 22
      const reasons = matchedTags.map((tag) => `Matches ${tag}`)

      if (matchedCertifications.length > 0) {
        score += Math.min(matchedCertifications.length * 10, 20)
        reasons.push("Your skills fit the certificates it asks for")
      }

      if (matchedTools.length > 0) {
        score += Math.min(matchedTools.length * 6, 12)
        reasons.push("You know the tools")
      }

      if (normalize(job.location) === normalizedLocation) {
        score += 12
        reasons.push("Near you")
      } else if (job.remote) {
        score += 8
        reasons.push("Can be done remotely")
      } else if (job.workMode === "onsite") {
        score += 4
        reasons.push("Work is on site")
      }

      if (trustScore >= 85) {
        score += 10
        reasons.push("Your trust score is strong")
      } else if (trustScore >= 70) {
        score += 5
        reasons.push("Your trust score is good")
      }

      return {
        ...job,
        matchScore: Math.min(score, 100),
        reasons: reasons.slice(0, 3),
      }
    })
    .sort((a, b) => b.matchScore - a.matchScore)
}

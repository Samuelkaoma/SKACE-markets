import type { WorkSettings } from "@/lib/matching/nearest"
import type { PlaceId } from "@/lib/matching/places"
import type { ServiceId } from "@/lib/matching/services"
import { kwacha } from "@/lib/money"
import type { FreelancerProfile } from "@/lib/types"

/** Made-up workers for jobs done in person, plus one house designer. */
function localWorker(
  number: string,
  name: string,
  details: Pick<FreelancerProfile, "headline" | "bio" | "location" | "skills" | "tools" | "completedProjects"> & {
    metrics: FreelancerProfile["metrics"]
    online?: boolean
  },
): FreelancerProfile & { demoCode: string } {
  const { online, ...profile } = details
  const firstName = name.split(" ")[0]

  return {
    ...profile,
    id: `freelancer-${number}`,
    role: "freelancer",
    email: `${firstName.toLowerCase()}@skace.demo`,
    demoCode: `${firstName.toUpperCase()}123`,
    name,
    currency: "ZMW",
    trustScore: 0, // The seed works it out from the metrics.
    walletBalance: kwacha(0),
    specialties: [],
    certifications: [],
    jobCategories: [online ? "digital" : "trade"],
    preferredWorkModes: [online ? "remote" : "onsite"],
    availability: "open",
    hourlyRate: kwacha(35),
    trustHistory: [],
    earningsHistory: [],
    recentActivity: [],
    achievements: [],
    verification: { identity: "review", skills: "review", payments: "verified" },
    totalEarnings: kwacha(0),
    averageReview: profile.metrics.peerReviewAvg,
    averageResponseHours: Math.round(profile.metrics.responseTimeMin / 60),
  }
}

export const localWorkerSeeds = [
  localWorker("007", "Mutale Bwalya", {
    headline: "Plumber and water tank cleaner",
    bio: "Fixes leaks and geysers, and cleans water tanks.",
    location: "Lusaka",
    skills: ["Plumbing", "Tank cleaning"],
    tools: ["Pipe wrench", "Pressure washer"],
    completedProjects: 21,
    metrics: { completionRate: 0.95, peerReviewAvg: 4.7, forumActivity: 4, responseTimeMin: 25, reportCount: 0 },
  }),
  localWorker("008", "Bupe Sakala", {
    headline: "Tank and house cleaner",
    bio: "Cleans homes, offices and water tanks.",
    location: "Lusaka",
    skills: ["Tank cleaning", "House cleaning"],
    tools: ["Pressure washer"],
    completedProjects: 9,
    metrics: { completionRate: 0.9, peerReviewAvg: 4.4, forumActivity: 1, responseTimeMin: 40, reportCount: 0 },
  }),
  localWorker("009", "Lweendo Hamoonga", {
    headline: "Plumber and handyperson",
    bio: "Plumbing, painting and small repairs.",
    location: "Lusaka",
    skills: ["Plumbing", "Painting"],
    tools: ["Pipe wrench"],
    completedProjects: 5,
    metrics: { completionRate: 0.86, peerReviewAvg: 4.2, forumActivity: 0, responseTimeMin: 60, reportCount: 0 },
  }),
  localWorker("010", "Namakau Sitali", {
    headline: "House plans and 3D drawings",
    bio: "Draws house plans ready for a builder to price.",
    location: "Livingstone",
    skills: ["House design", "3D drawing"],
    tools: ["CAD"],
    completedProjects: 14,
    online: true,
    metrics: { completionRate: 0.94, peerReviewAvg: 4.8, forumActivity: 3, responseTimeMin: 90, reportCount: 0 },
  }),
]

const settings = (areaId: PlaceId, travelKm: number, ...services: ServiceId[]): WorkSettings => ({
  areaId,
  travelKm,
  available: true,
  services,
})

export const workSettingsSeeds: Record<string, WorkSettings> = {
  "freelancer-001": settings("lusaka-roma", 10, "data-entry", "translation"),
  "freelancer-002": settings("ndola", 10, "programming"),
  "freelancer-003": settings("kitwe", 10, "graphic-design", "writing-feedback"),
  "freelancer-004": settings("chongwe", 20, "data-entry", "programming"),
  "freelancer-005": settings("kabwe", 40, "electrical", "welding"),
  "freelancer-006": settings("lusaka-matero", 25, "delivery", "moving"),
  "freelancer-007": settings("lusaka-chilenje", 15, "plumbing", "tank-cleaning"),
  "freelancer-008": settings("lusaka-kalingalinga", 10, "tank-cleaning", "house-cleaning"),
  "freelancer-009": settings("lusaka-matero", 8, "plumbing", "painting"),
  "freelancer-010": settings("livingstone", 10, "house-design"),
}

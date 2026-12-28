import { analyzeContentForScam, isSeriousRisk, scanJob } from "@/lib/ai/scamDetector"
import { getTrustBreakdown, getTrustRiskLevel } from "@/lib/ai/trustScore"
import { rankJobsForUser } from "@/lib/ai/recommendationEngine"
import {
  getApplicantsForEmployer,
  getEmployerById,
  getFreelancerById,
  getJobsForEmployer,
  getPlatformSignals,
  getWalletSnapshot,
  listApplicationsForEmployer,
  listApplicationsForFreelancer,
  listDisputes,
  listFraudFlags,
  listFreelancers,
  listHiresForEmployer,
  listHiresForFreelancer,
  listJobs,
  listOpenJobs,
  listCustomerRatings,
  listReviewedHireIds,
  listReviewsForUser,
  type ApplicationRecord,
  type HireRecord,
} from "@/lib/server/marketplace-repository"
import { formatMoney, sumMoney, toKwacha, type Ngwee } from "@/lib/money"
import type { WorkSettings } from "@/lib/matching/nearest"
import { getAccountProfile, type AccountProfile } from "@/lib/server/account-service"
import {
  listAppeals,
  listFindingsByFinder,
  listFindingsForOwner,
  listOpenHunts,
  listOwnHunts,
  type FindingView,
  type ListedHunt,
} from "@/lib/server/bug-hunt-service"
import { isDemoMode } from "@/lib/server/demo-mode"
import { listAdminActions, listSuspended } from "@/lib/server/moderation-service"
import {
  listOffers,
  listOrderDirections,
  listOwnOffers,
  type ListedOffer,
  type Offer,
} from "@/lib/server/offer-service"
import { isSuspended } from "@/lib/server/suspensions"
import { getWorkSettings, listQuickTasks } from "@/lib/server/quick-task-repository"
import {
  listPostedQuickTasks,
  listTasksNear,
  type NearbyTask,
  type PostedQuickTask,
} from "@/lib/server/quick-task-service"
import type { AchievementItem, RiskLevel, ScamResult } from "@/lib/types"

export interface DashboardMetric {
  label: string
  value: string
  change: string
  changeType: "positive" | "negative" | "neutral"
}

export interface ReceivedReview {
  id: string
  rating: number
  comment: string
  jobTitle: string
  authorName: string
}

export type HireView = HireRecord & { reviewed: boolean; directions: string | null }

export interface AdminDashboardSnapshot {
  stats: DashboardMetric[]
  platformTrustTrend: { month: string; index: number }[]
  fraudDetectionMetrics: { month: string; detected: number; blocked: number; missed: number }[]
  growthData: { month: string; freelancers: number; employers: number; transactions: number }[]
  decisionMetrics: { metric: string; value: number }[]
  riskHeatmapData: { region: string; low: number; medium: number; high: number; critical: number }[]
  recentFlags: ReturnType<typeof listFraudFlags>
  disputes: ReturnType<typeof listDisputes>
  appeals: FindingView[]
  suspended: ReturnType<typeof listSuspended>
  actions: ReturnType<typeof listAdminActions>
  demo: boolean
  modelMetrics: {
    label: string
    value: string
    sub: string
    icon: "target" | "zap" | "activity" | "brain"
  }[]
}

export interface EmployerDashboardSnapshot {
  profile: {
    name: string
    company: string
    availableBalance: string
    heldBalance: string
  }
  stats: DashboardMetric[]
  applicationTrend: { week: string; apps: number }[]
  verificationBreakdown: { name: string; value: number; color: string }[]
  jobPostAnalytics: { name: string; views: number; applications: number; interviews: number }[]
  applicants: {
    id: string
    name: string
    role: string
    trust: number
    rating: number
    risk: RiskLevel
    rate: string
    verified: boolean
  }[]
  jobs: ReturnType<typeof getJobsForEmployer>
  applications: (ApplicationRecord & { scamCheck: ScamResult })[]
  quickTasks: PostedQuickTask[]
  account: AccountProfile
  offers: ListedOffer[]
  hunts: ListedHunt[]
  findings: FindingView[]
  hires: HireView[]
  reviews: ReceivedReview[]
}

export interface FreelancerDashboardSnapshot {
  profile: {
    name: string
    headline: string
    walletBalance: string
    protectedPipeline: string
    certifications: string[]
    tools: string[]
  }
  stats: DashboardMetric[]
  trustScore: number
  /** Null until the first finished job, when there is nothing to judge yet. */
  trustReasons: { drivers: string[]; cautions: string[] } | null
  trustHistory: { month: string; score: number }[]
  earningsData: { month: string; amount: number }[]
  jobRecommendations: {
    id: string
    title: string
    description: string
    customerId: string
    company: string
    customerRating: number
    budgetMin: Ngwee
    budgetMax: Ngwee
    budget: string
    match: number
    posted: string
    workMode: string
    category: string
    reasons: string[]
    scamCheck: ScamResult
  }[]
  recentActivity: { id: string; action: string; detail: string; time: string }[]
  achievements: { title: string; desc: string; icon: AchievementItem["icon"] }[]
  applications: ReturnType<typeof listApplicationsForFreelancer>
  workSettings: WorkSettings | null
  account: AccountProfile
  offers: Offer[]
  hunts: ListedHunt[]
  findings: FindingView[]
  nearbyTasks: NearbyTask[]
  hires: HireView[]
  reviews: ReceivedReview[]
}

export interface HomeOverview {
  featuredFreelancers: {
    id: string
    name: string
    headline: string
    location: string
    trustScore: number
    jobsDone: number
  }[]
  featuredJobs: {
    id: string
    title: string
    company: string
    location: string
    budget: string
    tags: string[]
  }[]
}

function withReviewState(hires: HireRecord[], userId: string): HireView[] {
  const reviewed = listReviewedHireIds(userId)
  const quickTasks = listQuickTasks()
  const orders = listOrderDirections()

  return hires.map((hire) => ({
    ...hire,
    reviewed: reviewed.has(hire.id),
    // Needed during the work. Hidden once it is over, or once there is a dispute.
    directions:
      (hire.status === "active" || hire.status === "submitted") && hire.escrow?.status === "LOCKED"
        ? (quickTasks.get(hire.jobId)?.directions ?? orders.get(hire.jobId) ?? null)
        : null,
  }))
}

function receivedReviews(hires: HireRecord[], userId: string): ReceivedReview[] {
  const hiresById = new Map(hires.map((hire) => [hire.id, hire]))

  return listReviewsForUser(userId).flatMap((review) => {
    const hire = hiresById.get(review.hireId)
    if (!hire) return []

    return {
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      jobTitle: hire.jobTitle,
      authorName: review.authorUserId === hire.employerId ? hire.company : hire.freelancerName,
    }
  })
}

function formatHourlyRate(amount: Ngwee) {
  return `${formatMoney(amount)}/hr`
}

export function getAdminDashboardSnapshot(): AdminDashboardSnapshot {
  const freelancers = listFreelancers()
  const flags = listFraudFlags()
  const disputes = listDisputes()
  const openJobs = listOpenJobs()
  const hires = freelancers.flatMap((freelancer) => listHiresForFreelancer(freelancer.id))
  const averageTrust =
    freelancers.reduce((sum, freelancer) => sum + freelancer.trustScore, 0) /
    Math.max(freelancers.length, 1)

  return {
    stats: [
      {
        label: "Platform Trust Index",
        value: averageTrust.toFixed(1),
        change: `${freelancers.filter((freelancer) => freelancer.trustScore >= 85).length} elite-ready freelancers`,
        changeType: "positive",
      },
      {
        label: "Active Protected Jobs",
        value: `${hires.filter((hire) => hire.escrow?.status === "LOCKED").length}`,
        change: `${disputes.filter((dispute) => dispute.status !== "RESOLVED").length} disputes need attention`,
        changeType: disputes.some((dispute) => dispute.status !== "RESOLVED") ? "negative" : "positive",
      },
      {
        label: "Open Jobs",
        value: `${openJobs.length}`,
        change: `${flags.length} flagged accounts on watch`,
        changeType: "neutral",
      },
      {
        label: "Fraud Flags",
        value: `${flags.length}`,
        change: disputes.length === 0 ? "No unresolved disputes" : `${disputes.length} total disputes logged`,
        changeType: flags.length > 2 ? "negative" : "neutral",
      },
    ],
    platformTrustTrend: getPlatformSignals().trustTrend,
    fraudDetectionMetrics: getPlatformSignals().fraudDetectionMetrics,
    growthData: getPlatformSignals().growthData,
    decisionMetrics: getPlatformSignals().decisionMetrics,
    riskHeatmapData: getPlatformSignals().riskHeatmapData,
    recentFlags: flags,
    disputes,
    appeals: listAppeals(),
    suspended: listSuspended(),
    actions: listAdminActions(),
    demo: isDemoMode(),
    modelMetrics: [
      {
        icon: "target",
        label: "Open Disputes",
        value: `${disputes.filter((dispute) => dispute.status !== "RESOLVED").length}`,
        sub: "Cases that still need operator action",
      },
      {
        icon: "zap",
        label: "Protected Escrows",
        value: `${hires.filter((hire) => hire.escrow).length}`,
        sub: "Live hires with escrow state attached",
      },
      {
        icon: "activity",
        label: "Live Applications",
        value: `${openJobs.reduce((sum, job) => sum + job.applications, 0)}`,
        sub: "Current pipeline across employers",
      },
      {
        icon: "brain",
        label: "Decision Signals",
        value: `${getPlatformSignals().decisionMetrics.length}`,
        sub: "Sample marketplace measures",
      },
    ],
  }
}

export function getEmployerDashboardSnapshot(
  employerId = "employer-001",
): EmployerDashboardSnapshot | null {
  const employer = getEmployerById(employerId)
  if (!employer) return null

  const jobs = getJobsForEmployer(employerId)
  const applicants = getApplicantsForEmployer(employerId)
  const applications = listApplicationsForEmployer(employerId).map((application) => ({
    ...application,
    scamCheck: analyzeContentForScam(application.coverLetter),
  }))
  const hires = withReviewState(listHiresForEmployer(employerId), employerId)
  const wallet = getWalletSnapshot(employerId)
  const avgTrust =
    applicants.reduce((sum, applicant) => sum + applicant.trustScore, 0) /
    Math.max(applicants.length, 1)

  return {
    profile: {
      name: employer.contactName,
      company: employer.company,
      availableBalance: formatMoney(wallet.availableBalance),
      heldBalance: formatMoney(wallet.heldBalance),
    },
    stats: [
      {
        label: "Open jobs",
        value: `${jobs.filter((job) => job.status === "open").length}`,
        change: `${jobs.filter((job) => job.category !== "digital").length} in trade, field or operations`,
        changeType: "neutral",
      },
      {
        label: "Applications",
        value: `${applications.length}`,
        change: `${hires.length} hired so far`,
        changeType: "positive",
      },
      {
        label: "Average applicant trust",
        value: applicants.length === 0 ? "None yet" : avgTrust.toFixed(1),
        change: applicants.length === 0 ? "No one has applied" : "Out of 100",
        changeType: "positive",
      },
      {
        label: "Held in escrow",
        value: formatMoney(wallet.heldBalance),
        change: hires.some((hire) => hire.escrow?.status === "DISPUTED")
          ? "One is in dispute"
          : "No disputes",
        changeType: hires.some((hire) => hire.escrow?.status === "DISPUTED")
          ? "negative"
          : "positive",
      },
    ],
    applicationTrend: employer.weeklyApplications.map((apps, index) => ({
      week: `W${index + 1}`,
      apps,
    })),
    verificationBreakdown: [
      {
        name: "Verified",
        value: applicants.filter((applicant) => applicant.verification.identity === "verified").length,
        color: "#34d399",
      },
      {
        name: "Under Review",
        value: applicants.filter((applicant) => applicant.verification.skills === "review").length,
        color: "#fbbf24",
      },
      {
        name: "Field Ready",
        value: applicants.filter((applicant) => applicant.jobCategories.includes("field")).length,
        color: "#60a5fa",
      },
      {
        name: "Flagged",
        value: applicants.filter((applicant) => applicant.metrics.reportCount > 0).length,
        color: "#ef4444",
      },
    ],
    jobPostAnalytics: jobs.map((job) => ({
      name: job.title,
      views: job.views,
      applications: job.applications,
      interviews: job.interviews,
    })),
    applicants: applicants.map((applicant) => ({
      id: applicant.id,
      name: applicant.name,
      role: applicant.headline,
      trust: applicant.trustScore,
      rating: applicant.averageReview,
      risk: getTrustRiskLevel(applicant.trustScore),
      rate: formatHourlyRate(applicant.hourlyRate),
      verified:
        applicant.verification.identity === "verified" &&
        applicant.verification.skills === "verified",
    })),
    jobs,
    applications,
    quickTasks: listPostedQuickTasks(employerId),
    account: getAccountProfile(employerId),
    offers: listOffers(),
    hunts: listOwnHunts(employerId),
    findings: listFindingsForOwner(employerId),
    hires,
    reviews: receivedReviews(hires, employerId),
  }
}

export function getFreelancerDashboardSnapshot(
  freelancerId = "freelancer-001",
): FreelancerDashboardSnapshot | null {
  const freelancer = getFreelancerById(freelancerId)
  if (!freelancer) return null

  const wallet = getWalletSnapshot(freelancerId)
  const applications = listApplicationsForFreelancer(freelancerId)
  const hires = withReviewState(listHiresForFreelancer(freelancerId), freelancerId)
  const activeHires = hires.filter((hire) => hire.status === "active" || hire.status === "submitted")
  const recommendations = rankJobsForUser(
    freelancer.skills,
    freelancer.location,
    listOpenJobs(),
    freelancer.trustScore,
  )
    .filter((job) => !applications.some((application) => application.jobId === job.id))
    .map((job) => ({ ...job, scamCheck: scanJob(job) }))
    // A good skills match must not push a likely scam to the top of the list.
    .sort((a, b) => Number(isSeriousRisk(a.scamCheck.level)) - Number(isSeriousRisk(b.scamCheck.level)))
    .slice(0, 6)

  const trustBreakdown = getTrustBreakdown(freelancer.metrics)
  const customerRatings = listCustomerRatings()

  return {
    profile: {
      name: freelancer.name,
      headline: freelancer.headline,
      walletBalance: formatMoney(wallet.availableBalance),
      protectedPipeline: formatMoney(wallet.heldBalance),
      certifications: freelancer.certifications,
      tools: freelancer.tools,
    },
    stats: [
      {
        label: "Trust Score",
        value: freelancer.completedProjects === 0 ? "New" : `${freelancer.trustScore}/100`,
        change: freelancer.completedProjects === 0 ? "Starts with your first job" : `Level: ${trustBreakdown.level}`,
        changeType: "positive",
      },
      {
        label: "Jobs in progress",
        value: `${activeHires.length}`,
        change: `${applications.filter((application) => application.status === "applied").length} applications waiting`,
        changeType: "neutral",
      },
      {
        label: "Total earned",
        value: formatMoney(freelancer.totalEarnings),
        change: `${formatMoney(wallet.availableBalance)} available now`,
        changeType: "positive",
      },
      {
        label: "Certificates and tools",
        value: `${freelancer.certifications.length + freelancer.tools.length}`,
        change: `Works ${freelancer.preferredWorkModes.join(", ")}`,
        changeType: "positive",
      },
    ],
    trustScore: freelancer.trustScore,
    trustReasons:
      freelancer.completedProjects === 0
        ? null
        : { drivers: trustBreakdown.drivers, cautions: trustBreakdown.cautions },
    trustHistory: freelancer.trustHistory.map((point) => ({
      month: point.period,
      score: point.score,
    })),
    earningsData: freelancer.earningsHistory.map((point) => ({
      month: point.period,
      amount: toKwacha(point.amount),
    })),
    jobRecommendations: recommendations.map((job) => ({
      id: job.id,
      title: job.title,
      description: job.description,
      customerId: job.employerId,
      company: job.company,
      customerRating: customerRatings.get(job.employerId) ?? 0,
      budgetMin: job.budgetMin,
      budgetMax: job.budgetMax,
      budget: `${formatMoney(job.budgetMin)} - ${formatMoney(job.budgetMax)}`,
      match: job.matchScore,
      posted: job.postedLabel,
      workMode: job.workMode,
      category: job.category,
      reasons: job.reasons,
      scamCheck: job.scamCheck,
    })),
    recentActivity: freelancer.recentActivity.map((activity) => ({
      id: activity.id,
      action: activity.action,
      detail: activity.detail,
      time: activity.timeLabel,
    })),
    achievements: freelancer.achievements.map((achievement) => ({
      title: achievement.title,
      desc: achievement.description,
      icon: achievement.icon,
    })),
    applications,
    workSettings: getWorkSettings(freelancerId),
    account: getAccountProfile(freelancerId),
    offers: listOwnOffers(freelancerId),
    hunts: listOpenHunts(),
    findings: listFindingsByFinder(freelancerId),
    nearbyTasks: listTasksNear(freelancerId),
    hires,
    reviews: receivedReviews(hires, freelancerId),
  }
}

export function getHomeOverview(): HomeOverview {
  const freelancers = listFreelancers().filter((freelancer) => !isSuspended(freelancer.id))
  const jobs = listOpenJobs().filter((job) => !isSeriousRisk(scanJob(job).level))

  return {
    featuredFreelancers: freelancers.slice(0, 3).map((freelancer) => ({
      id: freelancer.id,
      name: freelancer.name,
      headline: freelancer.headline,
      location: freelancer.location,
      trustScore: freelancer.trustScore,
      jobsDone: freelancer.completedProjects,
    })),
    featuredJobs: jobs.slice(0, 3).map((job) => ({
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.remote ? `${job.location} / Remote` : job.location,
      budget: `${formatMoney(job.budgetMin)} - ${formatMoney(job.budgetMax)}`,
      tags: job.tags.slice(0, 3),
    })),
  }
}

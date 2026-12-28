import { format } from "date-fns"

import { rankJobsForUser } from "@/lib/ai/recommendationEngine"
import { analyzeContentForScam, isSeriousRisk, scanJob } from "@/lib/ai/scamDetector"
import { calculateTrustScore } from "@/lib/ai/trustScore"
import { ensure } from "@/lib/domain/errors"
import { createEscrowHold } from "@/lib/finance/escrowEngine"
import { formatMoney, sumMoney, type Ngwee } from "@/lib/money"
import { inTransaction } from "@/lib/server/database"
import { isSuspended } from "@/lib/server/suspensions"
import {
  addActivityLog,
  addTrustEvent,
  closeDispute,
  createApplication,
  createDispute,
  createEscrow,
  createHire,
  createJob,
  createReview,
  creditWallet,
  getApplicationById,
  getDisputeById,
  getEmployerById,
  getEscrowByHireId,
  getFreelancerById,
  getHireById,
  getJobById,
  getReviewCount,
  listReviewsForUser,
  raiseFraudFlag,
  transitionEscrow,
  tryDebitWallet,
  updateApplicationStatus,
  updateEmployerSignals,
  updateFreelancerProfileState,
  updateHireStatus,
  updateJobStatus,
  type HireRecord,
  type NewApplicationInput,
  type NewJobInput,
} from "@/lib/server/marketplace-repository"
import type {
  EarningsPoint,
  EscrowRecord,
  EscrowStatus,
  Job,
  PostKind,
  ScamResult,
  TrustMetrics,
  TrustTimelinePoint,
  UserRole,
} from "@/lib/types"

export interface Actor {
  id: string
  role: UserRole
}

const HISTORY_LENGTH = 6

function currentMonthLabel() {
  return format(new Date(), "MMM")
}

function recordTrustPoint(history: TrustTimelinePoint[], score: number) {
  const period = currentMonthLabel()
  const last = history.at(-1)

  return last?.period === period
    ? [...history.slice(0, -1), { period, score }]
    : [...history, { period, score }].slice(-HISTORY_LENGTH)
}

function recordEarnings(history: EarningsPoint[], amount: Ngwee) {
  const period = currentMonthLabel()
  const last = history.at(-1)

  return last?.period === period
    ? [...history.slice(0, -1), { period, amount: sumMoney([last.amount, amount]) }]
    : [...history, { period, amount }].slice(-HISTORY_LENGTH)
}

function incrementWeeklyApplications(weeklyApplications: number[]) {
  return weeklyApplications.length === 0
    ? [1]
    : [...weeklyApplications.slice(0, -1), weeklyApplications[weeklyApplications.length - 1] + 1]
}

/**
 * The only place a freelancer's reputation changes. The score always comes from the
 * metrics, so it can be explained, and the trust event records the real movement.
 */
export function recordFreelancerOutcome(
  freelancerId: string,
  outcome: {
    event: string
    note: string
    earned?: Ngwee
    /** More money for work that was already counted. */
    topUp?: boolean
    rating?: number
    reported?: boolean
    thanked?: boolean
  },
) {
  const freelancer = getFreelancerById(freelancerId)
  ensure(freelancer, "not_found", "Freelancer profile was not found.")

  const completed = outcome.earned !== undefined && !outcome.topUp
  const previousProjects = freelancer.completedProjects
  const completedProjects = previousProjects + (completed ? 1 : 0)

  // Only rated jobs count, so a finished job without a review never lowers the average.
  const reviewCount = getReviewCount(freelancerId)
  const averageReview =
    outcome.rating === undefined
      ? freelancer.averageReview
      : (freelancer.averageReview * reviewCount + outcome.rating) / (reviewCount + 1)

  const metrics: TrustMetrics = {
    ...freelancer.metrics,
    completionRate: completed
      ? (freelancer.metrics.completionRate * previousProjects + 1) / completedProjects
      : freelancer.metrics.completionRate,
    peerReviewAvg: outcome.rating === undefined ? freelancer.metrics.peerReviewAvg : averageReview,
    reportCount: freelancer.metrics.reportCount + (outcome.reported ? 1 : 0),
    forumActivity: freelancer.metrics.forumActivity + (outcome.thanked ? 1 : 0),
  }

  const trustScore = calculateTrustScore(metrics)

  updateFreelancerProfileState(freelancerId, {
    trustScore,
    metrics,
    totalEarnings: outcome.earned
      ? sumMoney([freelancer.totalEarnings, outcome.earned])
      : freelancer.totalEarnings,
    completedProjects,
    averageReview,
    reviewCount: reviewCount + (outcome.rating === undefined ? 0 : 1),
    averageResponseHours: freelancer.averageResponseHours,
    trustHistory: recordTrustPoint(freelancer.trustHistory, trustScore),
    earningsHistory: outcome.earned
      ? recordEarnings(freelancer.earningsHistory, outcome.earned)
      : freelancer.earningsHistory,
  })

  addTrustEvent(freelancerId, outcome.event, trustScore - freelancer.trustScore, outcome.note)
}

function requireHire(hireId: string) {
  const hire = getHireById(hireId)
  ensure(hire, "not_found", "Hire record was not found.")
  return hire
}

function requireEscrow(hireId: string) {
  const escrow = getEscrowByHireId(hireId)
  ensure(escrow, "not_found", "This hire has no funded escrow.")
  return escrow
}

/** Moves the escrow only if it is still in the state we expect, so it can settle once. */
function moveEscrow(
  escrow: EscrowRecord,
  from: EscrowStatus,
  to: EscrowStatus,
  disputeReason?: string,
) {
  ensure(
    transitionEscrow(escrow.id, from, to, disputeReason),
    "conflict",
    `This escrow is ${escrow.status.toLowerCase()}, so that action is no longer possible.`,
  )
}

function payFreelancer(hire: HireRecord, escrow: EscrowRecord, from: EscrowStatus, event: string, note: string) {
  moveEscrow(escrow, from, "RELEASED")
  creditWallet(hire.freelancerId, escrow.amount)
  updateHireStatus(hire.id, "completed")
  updateJobStatus(hire.jobId, "completed")
  recordFreelancerOutcome(hire.freelancerId, { event, note, earned: escrow.amount })

  addActivityLog(
    hire.freelancerId,
    "Escrow released",
    `${formatMoney(escrow.amount)} settled for ${hire.jobTitle}`,
    "ESCROW",
  )
  addActivityLog(
    hire.employerId,
    "Released protected funds",
    `Completed payout for ${hire.jobTitle}`,
    "ESCROW",
  )
}

/** Reopening a quick task or an order would let someone take the money without asking the customer. */
function endJob(jobId: string) {
  const job = getJobById(jobId)
  const reopen = job?.kind === "job" && !isSuspended(job.employerId)
  updateJobStatus(jobId, reopen ? "open" : "cancelled")
}

function refundEmployer(hire: HireRecord, escrow: EscrowRecord, note: string) {
  moveEscrow(escrow, "DISPUTED", "REFUNDED")
  creditWallet(hire.employerId, escrow.amount)
  updateHireStatus(hire.id, "cancelled")
  endJob(hire.jobId)
  recordFreelancerOutcome(hire.freelancerId, { event: "DISPUTE_REFUND", note, reported: true })

  for (const userId of [hire.employerId, hire.freelancerId]) {
    addActivityLog(
      userId,
      "Escrow refunded",
      `${formatMoney(escrow.amount)} returned to the employer for ${hire.jobTitle}`,
      "ESCROW",
    )
  }
}

/** The post still goes through: rules make mistakes, so a person decides what happens next. */
export function reportSeriousRisk(
  scamCheck: ScamResult,
  author: { id: string; name: string },
  where: string,
  target?: { kind: PostKind; id: string },
) {
  if (!isSeriousRisk(scamCheck.level)) return

  raiseFraudFlag({
    account: author.name,
    accountId: author.id,
    type: "Scam wording",
    severity: scamCheck.level,
    confidence: scamCheck.score,
    reason: `${where}. ${scamCheck.reason}`,
    target,
  })
}

export function createMarketplaceJob(input: NewJobInput) {
  return inTransaction(() => {
    const employer = getEmployerById(input.employerId)
    ensure(employer, "not_found", "Employer profile was not found.")

    const job = createJob(input)
    ensure(job, "not_found", "Job could not be read back after saving.")

    const scamCheck = scanJob(job)
    reportSeriousRisk(
      scamCheck,
      { id: employer.id, name: employer.company },
      `Job post "${job.title}"`,
      { kind: "job", id: job.id },
    )

    addActivityLog(
      input.employerId,
      "Posted a new role",
      `${input.title} is now live on the marketplace`,
      "HIRING",
    )

    return { job, scamCheck }
  })
}

export function applyToMarketplaceJob(
  input: Omit<NewApplicationInput, "employerId" | "fitScore" | "rateType">,
) {
  return inTransaction(() => {
    const freelancer = getFreelancerById(input.freelancerId)
    const job = getJobById(input.jobId)

    ensure(freelancer, "not_found", "Freelancer profile was not found.")
    ensure(job, "not_found", "Job was not found.")
    ensure(job.kind === "job", "conflict", "This work does not take applications.")
    ensure(job.status === "open", "conflict", "Only open jobs can receive new applications.")
    ensure(
      !job.applicantIds.includes(freelancer.id),
      "conflict",
      "You have already applied to this job.",
    )

    const [ranked] = rankJobsForUser(
      freelancer.skills,
      freelancer.location,
      [job],
      freelancer.trustScore,
    )

    const application = createApplication({
      ...input,
      employerId: job.employerId,
      rateType: job.rateType,
      fitScore: ranked.matchScore,
    })
    ensure(application, "not_found", "Application could not be read back after saving.")

    const scamCheck = analyzeContentForScam(input.coverLetter)
    reportSeriousRisk(scamCheck, freelancer, `Application for "${job.title}"`)

    const employer = getEmployerById(job.employerId)
    ensure(employer, "not_found", "Employer profile was not found.")

    updateEmployerSignals(employer.id, {
      weeklyApplications: incrementWeeklyApplications(employer.weeklyApplications),
    })
    addActivityLog(
      employer.id,
      "Received a new application",
      `${freelancer.name} applied to ${job.title}`,
      "HIRING",
    )
    addActivityLog(
      freelancer.id,
      "Applied to a role",
      `Submitted a proposal for ${job.title}`,
      "APPLICATION",
    )

    return { application, scamCheck }
  })
}

export function hireMarketplaceApplication(input: {
  applicationId: string
  employerId: string
  agreedAmount: Ngwee
  scopeSummary: string
}) {
  return inTransaction(() => {
    const application = getApplicationById(input.applicationId)
    ensure(application, "not_found", "Application was not found.")
    ensure(
      application.employerId === input.employerId,
      "forbidden",
      "Only the owning employer can hire from this application.",
    )
    ensure(
      application.status === "applied" || application.status === "shortlisted",
      "conflict",
      `This application is already ${application.status}.`,
    )

    const job = getJobById(application.jobId)
    const employer = getEmployerById(input.employerId)
    ensure(job, "not_found", "Job was not found.")
    ensure(employer, "not_found", "Employer profile was not found.")
    ensure(job.status === "open", "conflict", "This job is no longer open for hiring.")
    ensure(!isSuspended(application.freelancerId), "conflict", "This worker's account is suspended.")

    const hire = createHire({
      jobId: job.id,
      applicationId: application.id,
      employerId: employer.id,
      freelancerId: application.freelancerId,
      amount: input.agreedAmount,
      currency: job.currency,
      scopeSummary: input.scopeSummary,
    })

    updateApplicationStatus(application.id, "hired")
    updateJobStatus(job.id, "in_progress")
    updateEmployerSignals(employer.id, { hiresThisQuarter: employer.hiresThisQuarter + 1 })

    addActivityLog(
      employer.id,
      "Created a hire",
      `Moved ${application.freelancerName} into an active hire for ${job.title}`,
      "HIRING",
    )
    addActivityLog(application.freelancerId, "Won a job", `Accepted for ${job.title}`, "HIRING")

    return hire
  })
}

/** Moves the agreed amount from the employer's wallet into escrow. Call it inside a transaction. */
export function holdMoney(hire: HireRecord) {
  ensure(!getEscrowByHireId(hire.id), "conflict", "Escrow is already funded for this hire.")
  ensure(
    tryDebitWallet(hire.employerId, hire.amount),
    "rejected",
    "Insufficient Kwacha balance in SKACE Wallet.",
  )

  const hold = createEscrowHold(hire.amount)
  const escrow = createEscrow({
    hireId: hire.id,
    jobId: hire.jobId,
    employerId: hire.employerId,
    freelancerId: hire.freelancerId,
    amount: hire.amount,
    currency: hire.currency,
    ...hold,
  })

  addActivityLog(
    hire.employerId,
    "Funded escrow",
    `${hold.holdReference} is now protecting ${hire.jobTitle}`,
    "ESCROW",
  )
  addActivityLog(
    hire.freelancerId,
    "Escrow funded",
    `Protected funds are now locked for ${hire.jobTitle}`,
    "ESCROW",
  )

  return escrow
}

/** For work with an agreed price: hires the worker and holds the money. Call it inside a transaction. */
export function startPaidWork(job: Job, workerId: string, note: string) {
  const employer = getEmployerById(job.employerId)
  ensure(employer, "not_found", "Employer profile was not found.")

  const application = createApplication({
    jobId: job.id,
    employerId: employer.id,
    freelancerId: workerId,
    coverLetter: note,
    proposedRate: job.budgetMax,
    rateType: "fixed",
    estimatedDays: 1,
    fitScore: 100,
  })
  ensure(application, "not_found", "The work could not be read back after saving.")
  updateApplicationStatus(application.id, "hired")
  updateJobStatus(job.id, "in_progress")

  const hire = createHire({
    jobId: job.id,
    applicationId: application.id,
    employerId: employer.id,
    freelancerId: workerId,
    amount: job.budgetMax,
    currency: job.currency,
    scopeSummary: job.description,
  })
  ensure(hire, "not_found", "The work could not be read back after saving.")
  updateEmployerSignals(employer.id, { hiresThisQuarter: employer.hiresThisQuarter + 1 })
  holdMoney(hire)

  return hire
}

/**
 * Either side can walk away before any money is held. After that only the worker can,
 * because it sends the money back. A customer who is unhappy reports a problem instead.
 */
export function leaveHire(input: { hireId: string; userId: string }) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    const byWorker = hire.freelancerId === input.userId

    ensure(byWorker || hire.employerId === input.userId, "forbidden", "This is not your job.")
    ensure(
      hire.status === "active" || hire.status === "submitted",
      "conflict",
      "This job is already over.",
    )

    if (hire.escrow) {
      ensure(byWorker, "forbidden", "The money is held. Report a problem and an admin will decide.")
      moveEscrow(hire.escrow, "LOCKED", "REFUNDED")
      creditWallet(hire.employerId, hire.escrow.amount)
    }

    updateHireStatus(hire.id, "cancelled")
    updateApplicationStatus(hire.applicationId, byWorker ? "withdrawn" : "rejected")
    endJob(hire.jobId)

    for (const userId of [hire.employerId, hire.freelancerId]) {
      addActivityLog(
        userId,
        "Job cancelled",
        `${byWorker ? hire.freelancerName : hire.company} cancelled ${hire.jobTitle}`,
        "HIRING",
      )
    }

    return { cancelled: true }
  })
}

export function fundHireEscrow(input: { hireId: string; employerId: string }) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    ensure(
      hire.employerId === input.employerId,
      "forbidden",
      "Only the hiring employer can fund this escrow.",
    )
    ensure(
      hire.status === "active" || hire.status === "submitted",
      "conflict",
      `This hire is ${hire.status} and cannot be funded.`,
    )

    return holdMoney(hire)
  })
}

export function submitHireWork(input: {
  hireId: string
  freelancerId: string
  completionSummary: string
}) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    ensure(
      hire.freelancerId === input.freelancerId,
      "forbidden",
      "Only the assigned freelancer can submit this work.",
    )
    ensure(hire.status === "active", "conflict", "Only active hires can be submitted for approval.")

    const updated = updateHireStatus(hire.id, "submitted", input.completionSummary)

    addActivityLog(
      hire.freelancerId,
      "Submitted work",
      `Sent completion proof for ${hire.jobTitle}`,
      "DELIVERY",
    )
    addActivityLog(
      hire.employerId,
      "Work submitted for review",
      `${hire.freelancerName} submitted work for ${hire.jobTitle}`,
      "DELIVERY",
    )

    return updated
  })
}

/** Normal payout. A disputed escrow can only be settled by resolving its dispute. */
export function releaseHireEscrow(input: { hireId: string; actor: Actor }) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    ensure(
      input.actor.role === "admin" || hire.employerId === input.actor.id,
      "forbidden",
      "Only the employer or an admin can release this escrow.",
    )

    payFreelancer(
      hire,
      requireEscrow(hire.id),
      "LOCKED",
      "ESCROW_RELEASED",
      `Escrow released for ${hire.jobTitle}`,
    )

    return getEscrowByHireId(hire.id)
  })
}

export function openHireDispute(input: { hireId: string; openedByUserId: string; reason: string }) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    ensure(
      input.openedByUserId === hire.employerId || input.openedByUserId === hire.freelancerId,
      "forbidden",
      "Only participants in the hire can open a dispute.",
    )

    const escrow = requireEscrow(hire.id)
    moveEscrow(escrow, "LOCKED", "DISPUTED", input.reason)

    // An open dispute is only a claim. Reputation changes when an admin decides it.
    const dispute = createDispute({
      escrowId: escrow.id,
      hireId: hire.id,
      openedByUserId: input.openedByUserId,
      reason: input.reason,
    })

    for (const userId of [hire.employerId, hire.freelancerId]) {
      addActivityLog(
        userId,
        "Escrow dispute opened",
        `Dispute raised on ${hire.jobTitle}`,
        "DISPUTE",
      )
    }

    return dispute
  })
}

export function resolveMarketplaceDispute(input: {
  disputeId: string
  actor: Actor
  action: "release" | "refund"
  resolution: string
}) {
  return inTransaction(() => {
    ensure(input.actor.role === "admin", "forbidden", "Only admin users can resolve disputes.")

    const dispute = getDisputeById(input.disputeId)
    ensure(dispute, "not_found", "Dispute was not found.")
    ensure(
      closeDispute(dispute.id, input.resolution),
      "conflict",
      "This dispute has already been resolved.",
    )

    const hire = requireHire(dispute.hireId)
    const escrow = requireEscrow(hire.id)

    if (input.action === "release") {
      payFreelancer(hire, escrow, "DISPUTED", "DISPUTE_RESOLVED", input.resolution)
    } else {
      refundEmployer(hire, escrow, input.resolution)
    }

    return getDisputeById(dispute.id)
  })
}

export function submitMarketplaceReview(input: {
  hireId: string
  authorUserId: string
  rating: number
  comment: string
}) {
  return inTransaction(() => {
    const hire = requireHire(input.hireId)
    const byEmployer = input.authorUserId === hire.employerId

    ensure(
      byEmployer || input.authorUserId === hire.freelancerId,
      "forbidden",
      "Only participants in the hire can leave a review.",
    )
    ensure(
      hire.status === "completed",
      "conflict",
      "Reviews can only be left after a completed hire.",
    )

    const subjectUserId = byEmployer ? hire.freelancerId : hire.employerId
    ensure(
      !listReviewsForUser(subjectUserId).some((review) => review.hireId === hire.id),
      "conflict",
      "A review has already been submitted for this hire.",
    )

    const review = createReview({ ...input, jobId: hire.jobId, subjectUserId })

    if (byEmployer) {
      recordFreelancerOutcome(hire.freelancerId, {
        event: "REVIEW_RECEIVED",
        note: `Received a ${input.rating}-star review for ${hire.jobTitle}`,
        rating: input.rating,
      })
    }

    return review
  })
}

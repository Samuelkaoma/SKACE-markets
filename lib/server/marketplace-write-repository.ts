import { getDatabase, createId, nowIso, toSqlBoolean } from "@/lib/server/database"
import { getApplicationById, getEmployerById, getEscrowByHireId, getDisputeById, getHireById, getJobById, listReviewsForUser } from "@/lib/server/marketplace-read-repository"
import { DomainError } from "@/lib/domain/errors"
import type { Ngwee } from "@/lib/money"
import type {
  ApplicationStatus,
  EarningsPoint,
  EscrowStatus,
  HireStatus,
  Job,
  PostKind,
  RateType,
  RiskLevel,
  TrustMetrics,
  TrustTimelinePoint,
  WorkMode,
} from "@/lib/types"

export interface NewJobInput {
  employerId: string
  title: string
  category: Job["category"]
  tags: string[]
  location: string
  workMode: WorkMode
  rateType: RateType
  budgetMin: Ngwee
  budgetMax: Ngwee
  currency: string
  description: string
  shiftHours: number | null
  requiresTransport: boolean
  requiresEquipment: boolean
  certifications: string[]
  tools: string[]
  experienceLevel: Job["experienceLevel"]
}

export interface NewApplicationInput {
  jobId: string
  employerId: string
  freelancerId: string
  coverLetter: string
  proposedRate: Ngwee
  rateType: RateType
  estimatedDays: number
  fitScore: number
}

export interface NewHireInput {
  jobId: string
  applicationId: string
  employerId: string
  freelancerId: string
  amount: Ngwee
  currency: string
  scopeSummary: string
}

export interface NewEscrowInput {
  hireId: string
  jobId: string
  employerId: string
  freelancerId: string
  amount: Ngwee
  currency: string
  holdReference: string
  releaseEta: string
  message: string
}

export interface NewDisputeInput {
  escrowId: string
  hireId: string
  openedByUserId: string
  reason: string
}

export interface NewReviewInput {
  hireId: string
  jobId: string
  authorUserId: string
  subjectUserId: string
  rating: number
  comment: string
}

export function createJob(input: NewJobInput) {
  const employer = getEmployerById(input.employerId)
  if (!employer) throw new DomainError("not_found", "Employer account was not found.")

  const id = createId("job")
  const createdAt = nowIso()

  getDatabase()
    .prepare(
      `
        INSERT INTO jobs (
          id, employer_id, title, company, category, tags_json, location, work_mode, remote,
          rate_type, status, budget_min_ngwee, budget_max_ngwee, currency, description, posted_at, views,
          applications, interviews, hires, shift_hours, requires_transport, requires_equipment,
          certifications_json, tools_json, experience_level, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      id,
      input.employerId,
      input.title,
      employer.company,
      input.category,
      JSON.stringify(input.tags),
      input.location,
      input.workMode,
      toSqlBoolean(input.workMode === "remote"),
      input.rateType,
      input.budgetMin,
      input.budgetMax,
      input.currency,
      input.description,
      createdAt,
      input.shiftHours,
      toSqlBoolean(input.requiresTransport),
      toSqlBoolean(input.requiresEquipment),
      JSON.stringify(input.certifications),
      JSON.stringify(input.tools),
      input.experienceLevel,
      createdAt,
      createdAt,
    )

  return getJobById(id)
}

export function createApplication(input: NewApplicationInput) {
  const id = createId("application")
  const createdAt = nowIso()

  getDatabase()
    .prepare(
      `
        INSERT INTO applications (
          id, job_id, employer_id, freelancer_id, status, cover_letter, proposed_rate_ngwee,
          rate_type, estimated_days, fit_score, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'applied', ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      id,
      input.jobId,
      input.employerId,
      input.freelancerId,
      input.coverLetter,
      input.proposedRate,
      input.rateType,
      input.estimatedDays,
      input.fitScore,
      createdAt,
      createdAt,
    )

  return getApplicationById(id)
}

export function updateJobStatus(id: string, status: Job["status"]) {
  getDatabase()
    .prepare("UPDATE jobs SET status = ?, updated_at = ? WHERE id = ?")
    .run(status, nowIso(), id)

  return getJobById(id)
}

export function updateApplicationStatus(id: string, status: ApplicationStatus) {
  getDatabase()
    .prepare("UPDATE applications SET status = ?, updated_at = ? WHERE id = ?")
    .run(status, nowIso(), id)

  return getApplicationById(id)
}

export function createHire(input: NewHireInput) {
  const id = createId("hire")
  const createdAt = nowIso()

  getDatabase()
    .prepare(
      `
        INSERT INTO hires (
          id, job_id, application_id, employer_id, freelancer_id, status, amount_ngwee, currency,
          scope_summary, completion_summary, start_date, submitted_at, completed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, NULL, ?, NULL, NULL, ?, ?)
      `,
    )
    .run(
      id,
      input.jobId,
      input.applicationId,
      input.employerId,
      input.freelancerId,
      input.amount,
      input.currency,
      input.scopeSummary,
      createdAt,
      createdAt,
      createdAt,
    )

  return getHireById(id)
}

export function updateHireStatus(id: string, status: HireStatus, completionSummary?: string | null) {
  const timestamp = nowIso()
  const submittedAt = status === "submitted" ? timestamp : null
  const completedAt = status === "completed" ? timestamp : null

  getDatabase()
    .prepare(
      `
        UPDATE hires
        SET status = ?,
            completion_summary = COALESCE(?, completion_summary),
            submitted_at = COALESCE(?, submitted_at),
            completed_at = COALESCE(?, completed_at),
            updated_at = ?
        WHERE id = ?
      `,
    )
    .run(status, completionSummary ?? null, submittedAt, completedAt, timestamp, id)

  return getHireById(id)
}

export function createEscrow(input: NewEscrowInput) {
  const id = createId("escrow")
  const createdAt = nowIso()

  getDatabase()
    .prepare(
      `
        INSERT INTO escrows (
          id, hire_id, job_id, employer_id, freelancer_id, amount_ngwee, currency, status,
          hold_reference, release_eta, message, dispute_reason, created_at, updated_at, released_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'LOCKED', ?, ?, ?, NULL, ?, ?, NULL)
      `,
    )
    .run(
      id,
      input.hireId,
      input.jobId,
      input.employerId,
      input.freelancerId,
      input.amount,
      input.currency,
      input.holdReference,
      input.releaseEta,
      input.message,
      createdAt,
      createdAt,
    )

  return getEscrowByHireId(input.hireId)
}

/** Returns false when the escrow was not in the `from` state, so nothing was changed. */
export function transitionEscrow(
  id: string,
  from: EscrowStatus,
  to: EscrowStatus,
  disputeReason?: string,
) {
  const timestamp = nowIso()
  const settledAt = to === "RELEASED" || to === "REFUNDED" ? timestamp : null

  const { changes } = getDatabase()
    .prepare(
      `
        UPDATE escrows
        SET status = ?,
            dispute_reason = COALESCE(?, dispute_reason),
            updated_at = ?,
            released_at = COALESCE(?, released_at)
        WHERE id = ? AND status = ?
      `,
    )
    .run(to, disputeReason ?? null, timestamp, settledAt, id, from)

  return changes === 1
}

export function createDispute(input: NewDisputeInput) {
  const id = createId("dispute")
  const createdAt = nowIso()

  getDatabase()
    .prepare(
      `
        INSERT INTO disputes (
          id, escrow_id, hire_id, opened_by_user_id, reason, status, resolution, created_at, resolved_at
        ) VALUES (?, ?, ?, ?, ?, 'OPEN', NULL, ?, NULL)
      `,
    )
    .run(id, input.escrowId, input.hireId, input.openedByUserId, input.reason, createdAt)

  return getDisputeById(id)
}

/** Returns false when the dispute was already resolved. */
export function closeDispute(disputeId: string, resolution: string) {
  const { changes } = getDatabase()
    .prepare(
      `
        UPDATE disputes
        SET status = 'RESOLVED',
            resolution = ?,
            resolved_at = ?
        WHERE id = ? AND status <> 'RESOLVED'
      `,
    )
    .run(resolution, nowIso(), disputeId)

  return changes === 1
}

export function createReview(input: NewReviewInput) {
  const id = createId("review")

  getDatabase()
    .prepare(
      `
        INSERT INTO reviews (
          id, hire_id, job_id, author_user_id, subject_user_id, rating, comment, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      id,
      input.hireId,
      input.jobId,
      input.authorUserId,
      input.subjectUserId,
      input.rating,
      input.comment,
      nowIso(),
    )

  return listReviewsForUser(input.subjectUserId).find((review) => review.id === id) ?? null
}

export function addActivityLog(userId: string, title: string, detail: string, kind = "MARKETPLACE") {
  getDatabase()
    .prepare(
      `
        INSERT INTO activity_logs (id, user_id, kind, title, detail, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
    )
    .run(createId("activity"), userId, kind, title, detail, nowIso())
}

export function raiseFraudFlag(input: {
  account: string
  accountId: string
  type: string
  severity: RiskLevel
  confidence: number
  reason: string
  target?: { kind: PostKind; id: string }
  reporterId?: string
}) {
  const id = createId("flag")
  getDatabase()
    .prepare(
      `
        INSERT INTO fraud_flags (
          id, account, account_id, type, severity, confidence, detected_at, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      id,
      input.account,
      input.accountId,
      input.type,
      input.severity,
      input.confidence,
      nowIso(),
      input.reason,
    )

  if (input.target) {
    getDatabase()
      .prepare("INSERT INTO flag_targets (flag_id, kind, target_id, reporter_id) VALUES (?, ?, ?, ?)")
      .run(id, input.target.kind, input.target.id, input.reporterId ?? null)
  }
}

export function addTrustEvent(userId: string, type: string, effect: number, note: string) {
  getDatabase()
    .prepare(
      `
        INSERT INTO trust_events (id, user_id, type, effect, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
    )
    .run(createId("trust"), userId, type, effect, note, nowIso())
}

export function creditWallet(userId: string, amount: Ngwee) {
  const { changes } = getDatabase()
    .prepare(
      "UPDATE users SET wallet_balance_ngwee = wallet_balance_ngwee + ?, updated_at = ? WHERE id = ?",
    )
    .run(amount, nowIso(), userId)

  if (changes !== 1) throw new DomainError("not_found", "Wallet was not found.")
}

/** Returns false, and takes nothing, when the balance is too low. */
export function tryDebitWallet(userId: string, amount: Ngwee) {
  const { changes } = getDatabase()
    .prepare(
      `
        UPDATE users
        SET wallet_balance_ngwee = wallet_balance_ngwee - ?, updated_at = ?
        WHERE id = ? AND wallet_balance_ngwee >= ?
      `,
    )
    .run(amount, nowIso(), userId, amount)

  return changes === 1
}

export function updateEmployerSignals(
  employerId: string,
  updates: {
    weeklyApplications?: number[]
    hiresThisQuarter?: number
    disputeRate?: number
  },
) {
  const row = getDatabase().prepare("SELECT * FROM users WHERE id = ?").get(employerId) as any
  if (!row) return

  getDatabase()
    .prepare(
      `
        UPDATE users
        SET weekly_applications_json = ?,
            hires_this_quarter = ?,
            dispute_rate = ?,
            updated_at = ?
        WHERE id = ?
      `,
    )
    .run(
      JSON.stringify(updates.weeklyApplications ?? JSON.parse(row.weekly_applications_json ?? "[]")),
      updates.hiresThisQuarter ?? row.hires_this_quarter,
      updates.disputeRate ?? row.dispute_rate,
      nowIso(),
      employerId,
    )
}

export function updateFreelancerProfileState(
  freelancerId: string,
  state: {
    trustScore: number
    metrics: TrustMetrics
    totalEarnings: Ngwee
    completedProjects: number
    averageReview: number
    reviewCount: number
    averageResponseHours: number
    trustHistory: TrustTimelinePoint[]
    earningsHistory: EarningsPoint[]
  },
) {
  getDatabase()
    .prepare(
      `
        UPDATE users
        SET trust_score = ?,
            total_earnings_ngwee = ?,
            completed_projects = ?,
            average_review = ?,
            review_count = ?,
            average_response_hours = ?,
            completion_rate = ?,
            peer_review_avg = ?,
            forum_activity = ?,
            response_time_min = ?,
            report_count = ?,
            trust_history_json = ?,
            earnings_history_json = ?,
            updated_at = ?
        WHERE id = ?
      `,
    )
    .run(
      state.trustScore,
      state.totalEarnings,
      state.completedProjects,
      state.averageReview,
      state.reviewCount,
      state.averageResponseHours,
      state.metrics.completionRate,
      state.metrics.peerReviewAvg,
      state.metrics.forumActivity,
      state.metrics.responseTimeMin,
      state.metrics.reportCount,
      JSON.stringify(state.trustHistory),
      JSON.stringify(state.earningsHistory),
      nowIso(),
      freelancerId,
    )
}

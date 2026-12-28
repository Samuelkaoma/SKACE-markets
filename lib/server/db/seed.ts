import type { DatabaseSync } from "node:sqlite"

import { calculateTrustScore } from "@/lib/ai/trustScore"
import { workSettingsSeeds } from "@/lib/data/demo-local-work"
import { adminSeeds, employerProfiles, freelancerSeeds } from "@/lib/data/demo-users"
import {
  activityLogSeeds,
  applicationSeeds,
  disputeSeeds,
  escrowSeeds,
  fraudFlags,
  hireSeeds,
  jobPostings,
  reviewSeeds,
  trustEventSeeds,
} from "@/lib/data/demo-workflows"

const SEED_TIMESTAMP = "2026-04-06T08:30:00.000Z"

function toJson(value: unknown) {
  return JSON.stringify(value)
}

function seedUsers(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT OR IGNORE INTO users (
      id, role, email, demo_code, name, company, contact_name, headline, bio, industry,
      location, currency, trust_score, wallet_balance_ngwee, availability, hourly_rate_ngwee,
      monthly_hiring_budget_ngwee, hires_this_quarter, dispute_rate, total_earnings_ngwee,
      completed_projects, average_review, review_count, average_response_hours, completion_rate,
      peer_review_avg, forum_activity, response_time_min, report_count,
      identity_verification, skills_verification, payments_verification,
      business_verification, compliance_verification, skills_json, specialties_json,
      certifications_json, tools_json, job_categories_json, preferred_work_modes_json,
      trust_history_json, earnings_history_json, achievements_json, weekly_applications_json,
      created_at, updated_at
    ) VALUES (
      :id, :role, :email, :demoCode, :name, :company, :contactName, :headline, :bio, :industry,
      :location, :currency, :trustScore, :walletBalance, :availability, :hourlyRate,
      :monthlyHiringBudget, :hiresThisQuarter, :disputeRate, :totalEarnings,
      :completedProjects, :averageReview, :reviewCount, :averageResponseHours, :completionRate,
      :peerReviewAvg, :forumActivity, :responseTimeMin, :reportCount,
      :identityVerification, :skillsVerification, :paymentsVerification,
      :businessVerification, :complianceVerification, :skillsJson, :specialtiesJson,
      :certificationsJson, :toolsJson, :jobCategoriesJson, :preferredWorkModesJson,
      :trustHistoryJson, :earningsHistoryJson, :achievementsJson, :weeklyApplicationsJson,
      :createdAt, :updatedAt
    )
  `)

  for (const freelancer of freelancerSeeds) {
    insert.run({
      id: freelancer.id,
      role: freelancer.role,
      email: freelancer.email,
      demoCode: freelancer.demoCode,
      name: freelancer.name,
      company: null,
      contactName: null,
      headline: freelancer.headline,
      bio: freelancer.bio,
      industry: null,
      location: freelancer.location,
      currency: freelancer.currency,
      trustScore: calculateTrustScore(freelancer.metrics),
      walletBalance: freelancer.walletBalance,
      availability: freelancer.availability,
      hourlyRate: freelancer.hourlyRate,
      monthlyHiringBudget: null,
      hiresThisQuarter: 0,
      disputeRate: 0,
      totalEarnings: freelancer.totalEarnings,
      completedProjects: freelancer.completedProjects,
      averageReview: freelancer.averageReview,
      reviewCount: freelancer.completedProjects,
      averageResponseHours: freelancer.averageResponseHours,
      completionRate: freelancer.metrics.completionRate,
      peerReviewAvg: freelancer.metrics.peerReviewAvg,
      forumActivity: freelancer.metrics.forumActivity,
      responseTimeMin: freelancer.metrics.responseTimeMin,
      reportCount: freelancer.metrics.reportCount,
      identityVerification: freelancer.verification.identity,
      skillsVerification: freelancer.verification.skills,
      paymentsVerification: freelancer.verification.payments,
      businessVerification: null,
      complianceVerification: null,
      skillsJson: toJson(freelancer.skills),
      specialtiesJson: toJson(freelancer.specialties),
      certificationsJson: toJson(freelancer.certifications),
      toolsJson: toJson(freelancer.tools),
      jobCategoriesJson: toJson(freelancer.jobCategories),
      preferredWorkModesJson: toJson(freelancer.preferredWorkModes),
      trustHistoryJson: toJson(freelancer.trustHistory),
      earningsHistoryJson: toJson(freelancer.earningsHistory),
      achievementsJson: toJson(freelancer.achievements),
      weeklyApplicationsJson: toJson([]),
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    })
  }

  for (const employer of employerProfiles) {
    insert.run({
      id: employer.id,
      role: employer.role,
      email: employer.email,
      demoCode: employer.demoCode,
      name: employer.name,
      company: employer.company,
      contactName: employer.contactName,
      headline: null,
      bio: null,
      industry: employer.industry,
      location: employer.location,
      currency: employer.currency,
      trustScore: employer.trustScore,
      walletBalance: employer.walletBalance,
      availability: null,
      hourlyRate: null,
      monthlyHiringBudget: employer.monthlyHiringBudget,
      hiresThisQuarter: employer.hiresThisQuarter,
      disputeRate: employer.disputeRate,
      totalEarnings: 0,
      completedProjects: 0,
      averageReview: 0,
      reviewCount: 0,
      averageResponseHours: 0,
      completionRate: 0,
      peerReviewAvg: 0,
      forumActivity: 0,
      responseTimeMin: 0,
      reportCount: 0,
      identityVerification: null,
      skillsVerification: null,
      paymentsVerification: employer.verification.payments,
      businessVerification: employer.verification.business,
      complianceVerification: employer.verification.compliance,
      skillsJson: toJson([]),
      specialtiesJson: toJson([]),
      certificationsJson: toJson([]),
      toolsJson: toJson([]),
      jobCategoriesJson: toJson([]),
      preferredWorkModesJson: toJson([]),
      trustHistoryJson: toJson([]),
      earningsHistoryJson: toJson([]),
      achievementsJson: toJson([]),
      weeklyApplicationsJson: toJson(employer.weeklyApplications),
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    })
  }

  for (const admin of adminSeeds) {
    insert.run({
      id: admin.id,
      role: admin.role,
      email: admin.email,
      demoCode: admin.demoCode,
      name: admin.name,
      company: "SKACE Markets",
      contactName: admin.name,
      headline: admin.headline,
      bio: admin.headline,
      industry: "Platform Operations",
      location: admin.location,
      currency: admin.currency,
      trustScore: admin.trustScore,
      walletBalance: admin.walletBalance,
      availability: null,
      hourlyRate: null,
      monthlyHiringBudget: null,
      hiresThisQuarter: 0,
      disputeRate: 0,
      totalEarnings: 0,
      completedProjects: 0,
      averageReview: 0,
      reviewCount: 0,
      averageResponseHours: 0,
      completionRate: 0,
      peerReviewAvg: 0,
      forumActivity: 0,
      responseTimeMin: 0,
      reportCount: 0,
      identityVerification: "verified",
      skillsVerification: "verified",
      paymentsVerification: "verified",
      businessVerification: "verified",
      complianceVerification: "verified",
      skillsJson: toJson([]),
      specialtiesJson: toJson([]),
      certificationsJson: toJson([]),
      toolsJson: toJson([]),
      jobCategoriesJson: toJson([]),
      preferredWorkModesJson: toJson([]),
      trustHistoryJson: toJson([]),
      earningsHistoryJson: toJson([]),
      achievementsJson: toJson([]),
      weeklyApplicationsJson: toJson([]),
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    })
  }
}

function seedJobs(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO jobs (
      id, employer_id, title, company, category, tags_json, location, work_mode, remote,
      rate_type, status, budget_min_ngwee, budget_max_ngwee, currency, description, posted_at, views,
      applications, interviews, hires, shift_hours, requires_transport, requires_equipment,
      certifications_json, tools_json, experience_level, created_at, updated_at
    ) VALUES (
      :id, :employerId, :title, :company, :category, :tagsJson, :location, :workMode, :remote,
      :rateType, :status, :budgetMin, :budgetMax, :currency, :description, :postedAt, :views,
      :applications, :interviews, :hires, :shiftHours, :requiresTransport, :requiresEquipment,
      :certificationsJson, :toolsJson, :experienceLevel, :createdAt, :updatedAt
    )
  `)

  for (const job of jobPostings) {
    insert.run({
      id: job.id,
      employerId: job.employerId,
      title: job.title,
      company: job.company,
      category: job.category,
      tagsJson: toJson(job.tags),
      location: job.location,
      workMode: job.workMode,
      remote: job.remote ? 1 : 0,
      rateType: job.rateType,
      status: job.status,
      budgetMin: job.budgetMin,
      budgetMax: job.budgetMax,
      currency: job.currency,
      description: job.description,
      postedAt: job.postedAt,
      views: job.views,
      applications: job.applications,
      interviews: job.interviews,
      hires: job.hires,
      shiftHours: job.shiftHours,
      requiresTransport: job.requiresTransport ? 1 : 0,
      requiresEquipment: job.requiresEquipment ? 1 : 0,
      certificationsJson: toJson(job.certifications),
      toolsJson: toJson(job.tools),
      experienceLevel: job.experienceLevel,
      createdAt: job.postedAt,
      updatedAt: job.postedAt,
    })
  }
}

function seedApplications(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO applications (
      id, job_id, employer_id, freelancer_id, status, cover_letter, proposed_rate_ngwee,
      rate_type, estimated_days, fit_score, created_at, updated_at
    ) VALUES (
      :id, :jobId, :employerId, :freelancerId, :status, :coverLetter, :proposedRate,
      :rateType, :estimatedDays, :fitScore, :createdAt, :updatedAt
    )
  `)

  for (const application of applicationSeeds) {
    insert.run({
      id: application.id,
      jobId: application.jobId,
      employerId: application.employerId,
      freelancerId: application.freelancerId,
      status: application.status,
      coverLetter: application.coverLetter,
      proposedRate: application.proposedRate,
      rateType: application.rateType,
      estimatedDays: application.estimatedDays,
      fitScore: application.fitScore,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
    })
  }
}

function seedHires(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO hires (
      id, job_id, application_id, employer_id, freelancer_id, status, amount_ngwee, currency,
      scope_summary, completion_summary, start_date, submitted_at, completed_at,
      created_at, updated_at
    ) VALUES (
      :id, :jobId, :applicationId, :employerId, :freelancerId, :status, :amount, :currency,
      :scopeSummary, :completionSummary, :startDate, :submittedAt, :completedAt,
      :createdAt, :updatedAt
    )
  `)

  for (const hire of hireSeeds) {
    insert.run({
      id: hire.id,
      jobId: hire.jobId,
      applicationId: hire.applicationId,
      employerId: hire.employerId,
      freelancerId: hire.freelancerId,
      status: hire.status,
      amount: hire.amount,
      currency: hire.currency,
      scopeSummary: hire.scopeSummary,
      completionSummary: hire.completionSummary,
      startDate: hire.startDate,
      submittedAt: hire.submittedAt,
      completedAt: hire.completedAt,
      createdAt: hire.createdAt,
      updatedAt: hire.updatedAt,
    })
  }
}

function seedEscrows(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO escrows (
      id, hire_id, job_id, employer_id, freelancer_id, amount_ngwee, currency, status,
      hold_reference, release_eta, message, dispute_reason, created_at, updated_at, released_at
    ) VALUES (
      :id, :hireId, :jobId, :employerId, :freelancerId, :amount, :currency, :status,
      :holdReference, :releaseEta, :message, :disputeReason, :createdAt, :updatedAt, :releasedAt
    )
  `)

  for (const escrow of escrowSeeds) {
    insert.run({
      id: escrow.id,
      hireId: escrow.hireId,
      jobId: escrow.jobId,
      employerId: escrow.employerId,
      freelancerId: escrow.freelancerId,
      amount: escrow.amount,
      currency: escrow.currency,
      status: escrow.status,
      holdReference: escrow.holdReference,
      releaseEta: escrow.releaseEta,
      message: escrow.message,
      disputeReason: escrow.disputeReason,
      createdAt: escrow.createdAt,
      updatedAt: escrow.updatedAt,
      releasedAt: escrow.releasedAt,
    })
  }
}

function seedReviews(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO reviews (
      id, hire_id, job_id, author_user_id, subject_user_id, rating, comment, created_at
    ) VALUES (
      :id, :hireId, :jobId, :authorUserId, :subjectUserId, :rating, :comment, :createdAt
    )
  `)

  for (const review of reviewSeeds) {
    insert.run({
      id: review.id,
      hireId: review.hireId,
      jobId: review.jobId,
      authorUserId: review.authorUserId,
      subjectUserId: review.subjectUserId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    })
  }
}

function seedDisputes(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO disputes (
      id, escrow_id, hire_id, opened_by_user_id, reason, status, resolution, created_at, resolved_at
    ) VALUES (
      :id, :escrowId, :hireId, :openedByUserId, :reason, :status, :resolution, :createdAt, :resolvedAt
    )
  `)

  for (const dispute of disputeSeeds) {
    insert.run({
      id: dispute.id,
      escrowId: dispute.escrowId,
      hireId: dispute.hireId,
      openedByUserId: dispute.openedByUserId,
      reason: dispute.reason,
      status: dispute.status,
      resolution: dispute.resolution,
      createdAt: dispute.createdAt,
      resolvedAt: dispute.resolvedAt,
    })
  }
}

function seedFlags(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO fraud_flags (
      id, account, account_id, type, severity, confidence, detected_at, reason
    ) VALUES (
      :id, :account, :accountId, :type, :severity, :confidence, :detectedAt, :reason
    )
  `)

  for (const flag of fraudFlags) {
    insert.run({
      id: flag.id,
      account: flag.account,
      accountId: flag.accountId,
      type: flag.type,
      severity: flag.severity,
      confidence: flag.confidence,
      detectedAt: flag.detectedAt,
      reason: flag.reason,
    })
  }
}

function seedTrustEvents(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO trust_events (id, user_id, type, effect, note, created_at)
    VALUES (:id, :userId, :type, :effect, :note, :createdAt)
  `)

  for (const event of trustEventSeeds) {
    insert.run({
      id: event.id,
      userId: event.userId,
      type: event.type,
      effect: event.effect,
      note: event.note,
      createdAt: event.createdAt,
    })
  }
}

function seedActivityLogs(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT INTO activity_logs (id, user_id, kind, title, detail, created_at)
    VALUES (:id, :userId, :kind, :title, :detail, :createdAt)
  `)

  for (const log of activityLogSeeds) {
    insert.run({
      id: log.id,
      userId: log.userId,
      kind: log.kind,
      title: log.title,
      detail: log.detail,
      createdAt: log.createdAt,
    })
  }
}

/** Brings a demo database made before quick tasks up to date, without touching what is in it. */
export function seedLocalWork(database: DatabaseSync) {
  seedUsers(database)
  seedWorkSettings(database)
}

function seedWorkSettings(database: DatabaseSync) {
  const insert = database.prepare(`
    INSERT OR IGNORE INTO work_settings (user_id, area_id, travel_km, available, services_json, updated_at)
    SELECT id, ?, ?, ?, ?, ? FROM users WHERE id = ?
  `)

  for (const [userId, settings] of Object.entries(workSettingsSeeds)) {
    insert.run(
      settings.areaId,
      settings.travelKm,
      settings.available ? 1 : 0,
      toJson(settings.services),
      SEED_TIMESTAMP,
      userId,
    )
  }
}

export function seedDatabase(database: DatabaseSync) {
  seedUsers(database)
  seedWorkSettings(database)
  seedJobs(database)
  seedApplications(database)
  seedHires(database)
  seedEscrows(database)
  seedReviews(database)
  seedDisputes(database)
  seedFlags(database)
  seedTrustEvents(database)
  seedActivityLogs(database)
}

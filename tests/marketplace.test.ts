import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { calculateTrustScore } from "@/lib/ai/trustScore"
import { HireCreateSchema } from "@/lib/contracts/api"
import { DomainError, type DomainErrorKind } from "@/lib/domain/errors"
import { kwacha, type Ngwee } from "@/lib/money"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import {
  getDisputeById,
  getEscrowByHireId,
  getFreelancerById,
  getHireById,
  getJobById,
  getWalletSnapshot,
  listFraudFlags,
  listTrustEventsForUser,
} from "@/lib/server/marketplace-repository"
import {
  getEmployerDashboardSnapshot,
  getFreelancerDashboardSnapshot,
  getHomeOverview,
} from "@/lib/server/dashboard-service"
import {
  applyToMarketplaceJob,
  createMarketplaceJob,
  fundHireEscrow,
  hireMarketplaceApplication,
  openHireDispute,
  releaseHireEscrow,
  resolveMarketplaceDispute,
  submitHireWork,
  submitMarketplaceReview,
} from "@/lib/server/marketplace-service"

const EMPLOYER = "employer-001"
const FREELANCER = "freelancer-001"
const OUTSIDER = "freelancer-002"
const admin = { id: "any-admin", role: "admin" } as const
const employer = { id: EMPLOYER, role: "employer" } as const

beforeEach(() => clearAndReseedDatabase())

function refused(kind: DomainErrorKind, action: () => unknown) {
  assert.throws(action, (error) => error instanceof DomainError && error.kind === kind)
}

function postJob(description = "A job that exists only inside this test.") {
  return createMarketplaceJob({
    employerId: EMPLOYER,
    title: "Build a test storefront",
    category: "digital",
    tags: ["React"],
    location: "Lusaka",
    workMode: "remote",
    rateType: "fixed",
    budgetMin: kwacha(1000),
    budgetMax: kwacha(2000),
    currency: "ZMW",
    description,
    shiftHours: null,
    requiresTransport: false,
    requiresEquipment: false,
    certifications: [],
    tools: [],
    experienceLevel: "mid",
  }).job
}

function apply(jobId: string, freelancerId = FREELANCER, coverLetter = "I can do this well.") {
  return applyToMarketplaceJob({
    jobId,
    freelancerId,
    coverLetter,
    proposedRate: kwacha(1500),
    estimatedDays: 5,
  }).application
}

function hire(applicationId: string, agreedAmount: Ngwee = kwacha(1500.55)) {
  return hireMarketplaceApplication({
    applicationId,
    employerId: EMPLOYER,
    agreedAmount,
    scopeSummary: "Build and hand over.",
  })!
}

function fundedHire() {
  const created = hire(apply(postJob().id).id)
  fundHireEscrow({ hireId: created.id, employerId: EMPLOYER })
  return created
}

function dispute(hireId: string) {
  return openHireDispute({ hireId, openedByUserId: EMPLOYER, reason: "The work is not right." })!
}

const wallet = (id: string) => getWalletSnapshot(id).availableBalance

/** Every wallet plus everything held in escrow. No action may ever change this. */
function moneyInSystem() {
  const row = getDatabase()
    .prepare(
      `SELECT (SELECT SUM(wallet_balance_ngwee) FROM users) +
              (SELECT COALESCE(SUM(amount_ngwee), 0) FROM escrows
               WHERE status IN ('LOCKED', 'DISPUTED')) AS total`,
    )
    .get() as { total: number }
  return row.total
}

test("a normal hire pays the freelancer once, to the ngwee", () => {
  const total = moneyInSystem()
  const [paidBy, paidTo] = [wallet(EMPLOYER), wallet(FREELANCER)]
  const { id, jobId } = fundedHire()

  assert.equal(wallet(EMPLOYER), paidBy - 150055)
  assert.equal(getWalletSnapshot(EMPLOYER).heldBalance, 150055)

  submitHireWork({ hireId: id, freelancerId: FREELANCER, completionSummary: "All done." })
  releaseHireEscrow({ hireId: id, actor: employer })

  assert.equal(wallet(FREELANCER), paidTo + 150055)
  assert.equal(getHireById(id)!.status, "completed")
  assert.equal(getJobById(jobId)!.status, "completed")
  refused("conflict", () => releaseHireEscrow({ hireId: id, actor: employer }))
  assert.equal(moneyInSystem(), total)
})

test("a paid escrow cannot be disputed and paid again", () => {
  const { id } = fundedHire()
  releaseHireEscrow({ hireId: id, actor: employer })
  const balance = wallet(FREELANCER)

  refused("conflict", () => dispute(id))
  assert.equal(wallet(FREELANCER), balance)
})

for (const first of ["release", "refund"] as const) {
  test(`a dispute settled by ${first} cannot be settled again`, () => {
    const total = moneyInSystem()
    const { id } = fundedHire()
    const opened = dispute(id)
    const settle = (action: "release" | "refund") =>
      resolveMarketplaceDispute({
        disputeId: opened.id,
        actor: admin,
        action,
        resolution: "Reviewed the evidence.",
      })

    settle(first)
    refused("conflict", () => settle("release"))
    refused("conflict", () => settle("refund"))

    assert.equal(getDisputeById(opened.id)!.status, "RESOLVED")
    assert.equal(getEscrowByHireId(id)!.status, first === "release" ? "RELEASED" : "REFUNDED")
    assert.equal(moneyInSystem(), total)
  })
}

test("an employer cannot release disputed money around the admin", () => {
  const { id } = fundedHire()
  dispute(id)
  refused("conflict", () => releaseHireEscrow({ hireId: id, actor: employer }))
})

test("only an admin can resolve a dispute", () => {
  const opened = dispute(fundedHire().id)
  refused("forbidden", () =>
    resolveMarketplaceDispute({
      disputeId: opened.id,
      actor: employer,
      action: "refund",
      resolution: "I decide for myself.",
    }),
  )
  assert.notEqual(getDisputeById(opened.id)!.status, "RESOLVED")
})

test("funding is refused, and takes nothing, when the wallet is short", () => {
  const { id } = hire(apply(postJob().id).id, kwacha(999_999))
  const before = wallet(EMPLOYER)

  refused("rejected", () => fundHireEscrow({ hireId: id, employerId: EMPLOYER }))
  assert.equal(wallet(EMPLOYER), before)
  assert.equal(getEscrowByHireId(id), null)
})

test("a job takes one application per freelancer and one hire", () => {
  const job = postJob()
  const first = apply(job.id)
  const second = apply(job.id, OUTSIDER)

  refused("conflict", () => apply(job.id))
  hire(first.id)
  refused("conflict", () => hire(first.id))
  refused("conflict", () => hire(second.id))
})

test("trust moves on decided outcomes, not on applying or being accused", () => {
  const score = () => getFreelancerById(FREELANCER)!.trustScore
  const start = score()
  const opened = dispute(fundedHire().id)
  assert.equal(score(), start)

  resolveMarketplaceDispute({
    disputeId: opened.id,
    actor: admin,
    action: "refund",
    resolution: "The work was not delivered.",
  })

  const after = getFreelancerById(FREELANCER)!
  assert.ok(after.trustScore < start)
  assert.equal(after.trustScore, calculateTrustScore(after.metrics))
  assert.equal(listTrustEventsForUser(FREELANCER)[0].effect, after.trustScore - start)
})

test("only the two people in a hire can review it, once", () => {
  const { id } = fundedHire()
  releaseHireEscrow({ hireId: id, actor: employer })
  const review = (authorUserId: string) =>
    submitMarketplaceReview({ hireId: id, authorUserId, rating: 5, comment: "Great to work with." })

  refused("forbidden", () => review(OUTSIDER))
  review(EMPLOYER)
  refused("conflict", () => review(EMPLOYER))
  review(FREELANCER)
})

test("only the people in a hire can act on it", () => {
  const application = apply(postJob().id)
  refused("forbidden", () =>
    hireMarketplaceApplication({
      applicationId: application.id,
      employerId: "employer-002",
      agreedAmount: kwacha(10),
      scopeSummary: "Not my applicant.",
    }),
  )

  const { id } = hire(application.id)
  refused("forbidden", () => fundHireEscrow({ hireId: id, employerId: "employer-002" }))
  fundHireEscrow({ hireId: id, employerId: EMPLOYER })

  refused("forbidden", () =>
    submitHireWork({ hireId: id, freelancerId: OUTSIDER, completionSummary: "Not my work." }),
  )
  refused("forbidden", () =>
    openHireDispute({ hireId: id, openedByUserId: OUTSIDER, reason: "Not my hire." }),
  )
  for (const actor of [
    { id: "employer-002", role: "employer" },
    { id: FREELANCER, role: "freelancer" },
  ] as const) {
    refused("forbidden", () => releaseHireEscrow({ hireId: id, actor }))
  }
  assert.equal(getEscrowByHireId(id)!.status, "LOCKED")
})

const SCAM = "Urgent. Move to WhatsApp and send a small security deposit before you start."

test("a scam job post is flagged to the admin and kept off the home page", () => {
  const flagsBefore = listFraudFlags().length
  const job = postJob(SCAM)
  const [flag] = listFraudFlags()

  assert.equal(listFraudFlags().length, flagsBefore + 1)
  assert.equal(flag.accountId, EMPLOYER)
  assert.match(flag.reason, /security deposit/)
  assert.ok(!getHomeOverview().featuredJobs.some(({ id }) => id === job.id))

  const seen = getFreelancerDashboardSnapshot(FREELANCER)!.jobRecommendations
  const shown = seen.findIndex(({ id }) => id === job.id)
  if (shown !== -1) {
    assert.equal(seen[shown].scamCheck.level, "high")
    assert.equal(shown, seen.length - 1)
  }
})

test("a scam application is flagged and the employer sees the warning", () => {
  const flagsBefore = listFraudFlags().length
  const { id } = apply(postJob().id, FREELANCER, SCAM)

  assert.equal(listFraudFlags().length, flagsBefore + 1)
  const shown = getEmployerDashboardSnapshot(EMPLOYER)!.applications.find((item) => item.id === id)!
  assert.equal(shown.scamCheck.level, "high")
})

test("normal posts raise no flag", () => {
  const flagsBefore = listFraudFlags().length
  apply(postJob().id)
  assert.equal(listFraudFlags().length, flagsBefore)
})

test("a finished hire can be reviewed from the dashboard, and the review shows up", () => {
  const { id } = fundedHire()
  releaseHireEscrow({ hireId: id, actor: employer })
  const hireView = () => getEmployerDashboardSnapshot(EMPLOYER)!.hires.find((item) => item.id === id)!

  assert.equal(hireView().reviewed, false)
  submitMarketplaceReview({ hireId: id, authorUserId: EMPLOYER, rating: 4, comment: "Clear and on time." })
  assert.equal(hireView().reviewed, true)
  assert.equal(getFreelancerDashboardSnapshot(FREELANCER)!.reviews[0].rating, 4)
})

test("the API takes kwacha and refuses fractions of a ngwee", () => {
  const { agreedAmount } = HireCreateSchema.shape
  assert.equal(agreedAmount.parse(19.99), 1999)
  assert.equal(agreedAmount.safeParse(19.999).success, false)
  assert.equal(agreedAmount.safeParse(0).success, false)
})

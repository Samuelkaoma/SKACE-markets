import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { QuickTaskCreateSchema } from "@/lib/contracts/api"
import { DomainError, type DomainErrorKind } from "@/lib/domain/errors"
import { distanceKm } from "@/lib/matching/places"
import { kwacha } from "@/lib/money"
import {
  getAdminDashboardSnapshot,
  getEmployerDashboardSnapshot,
  getFreelancerDashboardSnapshot,
  getHomeOverview,
} from "@/lib/server/dashboard-service"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import { seedLocalWork } from "@/lib/server/db/seed"
import {
  getEscrowByHireId,
  getHireById,
  getJobById,
  getWalletSnapshot,
  listFraudFlags,
  listOpenJobs,
} from "@/lib/server/marketplace-repository"
import {
  applyToMarketplaceJob,
  openHireDispute,
  releaseHireEscrow,
  resolveMarketplaceDispute,
  submitHireWork,
} from "@/lib/server/marketplace-service"
import {
  acceptQuickTask,
  cancelQuickTask,
  findNearbyWorkers,
  listTasksNear,
  postQuickTask,
  updateWorkSettings,
} from "@/lib/server/quick-task-service"
import { getWorkSettings } from "@/lib/server/quick-task-repository"

const CUSTOMER = "employer-001"
const CHILENJE = "freelancer-007" // plumbing, tank cleaning
const KALINGALINGA = "freelancer-008" // tank cleaning, house cleaning
const MATERO = "freelancer-009" // plumbing, painting

beforeEach(() => clearAndReseedDatabase())

function refused(kind: DomainErrorKind, action: () => unknown) {
  assert.throws(action, (error) => error instanceof DomainError && error.kind === kind)
}

function post(changes: Partial<Parameters<typeof postQuickTask>[0]> = {}) {
  return postQuickTask({
    employerId: CUSTOMER,
    title: "Clean a water tank",
    description: "Empty it, scrub it and fill it again.",
    serviceId: "tank-cleaning",
    areaId: "lusaka-kabulonga",
    directions: "House 1, by the test school",
    price: kwacha(350.5),
    offeredTo: null,
    ...changes,
  }).id
}

const accept = (taskId: string, freelancerId = KALINGALINGA) => acceptQuickTask({ taskId, freelancerId })
const wallet = (id: string) => getWalletSnapshot(id).availableBalance
const sees = (workerId: string, taskId: string) => listTasksNear(workerId).some(({ id }) => id === taskId)

function moneyInSystem() {
  return getDatabase()
    .prepare(
      `SELECT (SELECT SUM(wallet_balance_ngwee) FROM users) +
              (SELECT SUM(amount_ngwee) FROM escrows WHERE status IN ('LOCKED', 'DISPUTED')) AS total`,
    )
    .get()!.total
}

test("distances are about right", () => {
  assert.equal(distanceKm("ndola", "ndola"), 0)
  assert.equal(distanceKm("ndola", "kitwe"), distanceKm("kitwe", "ndola"))
  assert.ok(Math.abs(distanceKm("ndola", "kitwe") - 49) <= 5)
  assert.ok(Math.abs(distanceKm("lusaka-cbd", "livingstone") - 375) <= 20)
})

test("the closest free worker who does the job comes first", () => {
  const find = () => findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "lusaka-kabulonga" })
  assert.deepEqual(find().map(({ id }) => id), [KALINGALINGA, CHILENJE])

  updateWorkSettings(KALINGALINGA, { ...getWorkSettings(KALINGALINGA)!, available: false })
  assert.deepEqual(find().map(({ id }) => id), [CHILENJE])
})

test("workers are not offered work beyond the distance they chose", () => {
  assert.deepEqual(findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "ndola" }), [])

  const task = post({ serviceId: "plumbing", areaId: "lusaka-chalala" })
  assert.ok(sees(CHILENJE, task))
  assert.ok(!sees(MATERO, task))
  refused("rejected", () => accept(task, MATERO))
})

test("equal distances, and online work, go to the higher trust score", () => {
  updateWorkSettings(CHILENJE, { ...getWorkSettings(CHILENJE)!, areaId: "lusaka-kalingalinga" })
  const nearby = findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "lusaka-kabulonga" })
  assert.equal(nearby[0].withinKm, nearby[1].withinKm)
  assert.ok(nearby[0].trustScore > nearby[1].trustScore)

  const online = findNearbyWorkers({ serviceId: "programming", areaId: null })
  assert.ok(online.length > 1)
  assert.ok(online.every((worker) => worker.withinKm === null))
  assert.ok(online[0].trustScore >= online[1].trustScore)
})

test("a quick task goes from accepted to paid, and no money is lost", () => {
  const total = moneyInSystem()
  const before = wallet(CUSTOMER)
  const task = post()
  assert.equal(wallet(CUSTOMER), before)

  const { hireId } = accept(task)
  assert.equal(wallet(CUSTOMER), before - 35050)
  assert.equal(getEscrowByHireId(hireId)!.status, "LOCKED")
  assert.equal(moneyInSystem(), total)

  submitHireWork({ hireId, freelancerId: KALINGALINGA, completionSummary: "Tank is clean and full." })
  releaseHireEscrow({ hireId, actor: { id: CUSTOMER, role: "employer" } })
  assert.equal(wallet(KALINGALINGA), 35050)
  assert.equal(getHireById(hireId)!.status, "completed")
  assert.equal(moneyInSystem(), total)
})

test("only the first worker gets the task", () => {
  const task = post()
  accept(task)
  const held = wallet(CUSTOMER)

  refused("conflict", () => accept(task, CHILENJE))
  refused("conflict", () => accept(task))
  assert.equal(wallet(CUSTOMER), held)
  assert.ok(!sees(CHILENJE, task))
})

test("a worker takes one quick task at a time", () => {
  const { hireId } = accept(post())
  const second = post()

  assert.deepEqual(listTasksNear(KALINGALINGA), [])
  refused("conflict", () => accept(second))
  assert.ok(!findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "lusaka-kabulonga" }).some(({ id }) => id === KALINGALINGA))

  submitHireWork({ hireId, freelancerId: KALINGALINGA, completionSummary: "Tank is clean and full." })
  accept(second)
})

test("a task offered to one worker is hidden from the others", () => {
  const task = post({ offeredTo: CHILENJE })

  assert.ok(!sees(KALINGALINGA, task))
  refused("forbidden", () => accept(task))
  assert.equal(listTasksNear(CHILENJE)[0].offeredToYou, true)
  accept(task, CHILENJE)
  refused("conflict", () => post({ offeredTo: MATERO }))
})

test("only the worker who accepts sees the directions", () => {
  const task = post()
  assert.ok(sees(KALINGALINGA, task))
  assert.doesNotMatch(JSON.stringify(getFreelancerDashboardSnapshot(KALINGALINGA)), /test school/)

  const { hireId } = accept(task)
  const shown = () => getFreelancerDashboardSnapshot(KALINGALINGA)!.hires.find(({ id }) => id === hireId)!
  assert.match(shown().directions!, /test school/)
  assert.doesNotMatch(JSON.stringify(getFreelancerDashboardSnapshot(CHILENJE)), /test school/)

  releaseHireEscrow({ hireId, actor: { id: CUSTOMER, role: "employer" } })
  assert.equal(shown().directions, null)
})

test("a dispute hides the directions and frees the worker", () => {
  const { hireId } = accept(post())
  openHireDispute({ hireId, openedByUserId: CUSTOMER, reason: "They were rude at the gate." })

  assert.doesNotMatch(JSON.stringify(getFreelancerDashboardSnapshot(KALINGALINGA)), /test school/)
  assert.doesNotMatch(JSON.stringify(getAdminDashboardSnapshot()), /test school/)
  accept(post())
})

test("customers get a distance band and never the worker's area", () => {
  const [first] = findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "lusaka-kalingalinga" })
  assert.equal(first.id, KALINGALINGA)
  assert.equal(first.withinKm, 5)
  assert.doesNotMatch(JSON.stringify(first), /areaId|lusaka-|distanceKm/)
})

test("taking a quick task does not count as applying", () => {
  const before = getEmployerDashboardSnapshot(CUSTOMER)!.applications.length
  accept(post())
  assert.equal(getEmployerDashboardSnapshot(CUSTOMER)!.applications.length, before)
  assert.deepEqual(getFreelancerDashboardSnapshot(KALINGALINGA)!.applications, [])
})

test("a demo database from before quick tasks is brought up to date", () => {
  const database = getDatabase()
  database.exec(`
    DELETE FROM work_settings;
    DELETE FROM users WHERE id IN ('freelancer-007', 'freelancer-008');
    UPDATE users SET wallet_balance_ngwee = 123 WHERE id = 'freelancer-001';
  `)
  seedLocalWork(database)

  assert.equal(findNearbyWorkers({ serviceId: "tank-cleaning", areaId: "lusaka-cbd" }).length, 2)
  assert.equal(wallet("freelancer-001"), 123)
})

test("customers cannot promise more than they have", () => {
  const available = wallet(CUSTOMER)
  const drain = () =>
    getDatabase().prepare("UPDATE users SET wallet_balance_ngwee = 40000 WHERE id = ?").run(CUSTOMER)
  assert.ok(available > 40000)

  const task = post()
  drain()
  refused("rejected", () => post())

  getDatabase().prepare("UPDATE users SET wallet_balance_ngwee = 100 WHERE id = ?").run(CUSTOMER)
  assert.ok(!sees(KALINGALINGA, task))
  assert.equal(getEmployerDashboardSnapshot(CUSTOMER)!.quickTasks[0].covered, false)
  refused("conflict", () => accept(task))
  assert.equal(wallet(CUSTOMER), 100)
  assert.equal(getJobById(task)!.status, "open")
})

test("only the owner can cancel, and only before it is taken", () => {
  const task = post()
  refused("forbidden", () => cancelQuickTask({ taskId: task, employerId: "employer-002" }))
  cancelQuickTask({ taskId: task, employerId: CUSTOMER })
  refused("conflict", () => accept(task))

  const taken = post()
  accept(taken)
  refused("conflict", () => cancelQuickTask({ taskId: taken, employerId: CUSTOMER }))
})

test("a refunded quick task is closed, not offered again", () => {
  const total = moneyInSystem()
  const before = wallet(CUSTOMER)
  const task = post()
  const { hireId } = accept(task)
  const dispute = openHireDispute({ hireId, openedByUserId: CUSTOMER, reason: "Nobody came." })!
  resolveMarketplaceDispute({
    disputeId: dispute.id,
    actor: { id: "admin-001", role: "admin" },
    action: "refund",
    resolution: "The worker did not arrive.",
  })

  assert.equal(getJobById(task)!.status, "cancelled")
  assert.equal(wallet(CUSTOMER), before)
  assert.equal(moneyInSystem(), total)
  assert.ok(!sees(CHILENJE, task))
})

test("quick tasks stay out of the normal job lists and cannot be applied to", () => {
  const task = post()
  assert.ok(!listOpenJobs().some(({ id }) => id === task))
  assert.ok(!getHomeOverview().featuredJobs.some(({ id }) => id === task))
  refused("conflict", () =>
    applyToMarketplaceJob({
      jobId: task,
      freelancerId: CHILENJE,
      coverLetter: "Let me apply instead.",
      proposedRate: kwacha(900),
      estimatedDays: 1,
    }),
  )
})

test("a risky quick task is flagged, warned about and listed last", () => {
  const flags = listFraudFlags().length
  const risky = post({ directions: "WhatsApp me and pay a security deposit" })
  post()

  assert.equal(listFraudFlags().length, flags + 1)
  const listed = listTasksNear(KALINGALINGA)
  assert.equal(listed.at(-1)!.id, risky)
  assert.equal(listed.at(-1)!.scamCheck.level, "high")
})

test("the price limit is checked at the edge", () => {
  const { price } = QuickTaskCreateSchema.shape
  assert.equal(price.parse(5000), 500000)
  assert.equal(price.safeParse(5000.01).success, false)
  assert.equal(price.safeParse(0).success, false)
})

import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { kwacha } from "@/lib/money"
import {
  askAdminAboutFinding, closeHunt, decideFinding, listAppeals, listFindingsByFinder, listOpenHunts,
  openHunt, settleAppeal, submitFinding,
} from "@/lib/server/bug-hunt-service"
import { getEmployerDashboardSnapshot, getFreelancerDashboardSnapshot } from "@/lib/server/dashboard-service"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import { getFreelancerById } from "@/lib/server/marketplace-repository"
import { leaveHire, openHireDispute, releaseHireEscrow, submitHireWork } from "@/lib/server/marketplace-service"
import { suspendAccount, takeDown } from "@/lib/server/moderation-service"
import { createOffer, listOffers, orderOffer, setOfferActive } from "@/lib/server/offer-service"
import { updateWorkSettings } from "@/lib/server/quick-task-service"
import { ADMIN, allMoney, EMPLOYER, listOffer, order, OTHER_WORKER, refused, wallet, WORKER } from "@/tests/helpers"

let start = 0
beforeEach(() => {
  clearAndReseedDatabase()
  start = allMoney()
})

test("an ordered service holds the price, then pays the worker once", () => {
  const before = wallet(WORKER)
  const hireId = order(listOffer())
  assert.equal(allMoney(), start)
  assert.equal(wallet(WORKER), before)

  submitHireWork({ hireId, freelancerId: WORKER, completionSummary: "All three pages are finished." })
  releaseHireEscrow({ hireId, actor: { id: EMPLOYER, role: "employer" } })
  assert.equal(wallet(WORKER), before + kwacha(500))
  assert.equal(allMoney(), start)
  refused("conflict", () => releaseHireEscrow({ hireId, actor: { id: EMPLOYER, role: "employer" } }))
  refused("conflict", () => leaveHire({ hireId, userId: WORKER }))
})

test("a worker who hands a job back sends the money back, once", () => {
  const before = wallet(EMPLOYER)
  const hireId = order(listOffer())
  refused("forbidden", () => leaveHire({ hireId, userId: EMPLOYER }))
  refused("forbidden", () => leaveHire({ hireId, userId: OTHER_WORKER }))
  leaveHire({ hireId, userId: WORKER })
  assert.equal(wallet(EMPLOYER), before)
  refused("conflict", () => leaveHire({ hireId, userId: WORKER }))
  assert.equal(allMoney(), start)
})

test("a job in dispute cannot be handed back around the admin", () => {
  const hireId = order(listOffer())
  openHireDispute({ hireId, openedByUserId: EMPLOYER, reason: "The work never arrived at all." })
  refused("conflict", () => leaveHire({ hireId, userId: WORKER }))
  assert.equal(allMoney(), start)
})

test("a service cannot be ordered when it is paused, repriced or too expensive", () => {
  const offerId = listOffer()
  getDatabase().prepare("UPDATE offers SET price_ngwee = 60000 WHERE id = ?").run(offerId)
  refused("conflict", () => order(offerId))
  getDatabase().prepare("UPDATE offers SET price_ngwee = 50000 WHERE id = ?").run(offerId)

  refused("not_found", () => setOfferActive({ offerId, workerId: OTHER_WORKER, active: false }))
  setOfferActive({ offerId, workerId: WORKER, active: false })
  assert.equal(listOffers().length, 0)
  refused("not_found", () => order(offerId))
  setOfferActive({ offerId, workerId: WORKER, active: true })

  getDatabase().prepare("UPDATE users SET wallet_balance_ngwee = 100 WHERE id = ?").run(EMPLOYER)
  refused("rejected", () => order(offerId))
})

test("work in person is only ordered where the worker travels, and only they see the directions", () => {
  updateWorkSettings(WORKER, { areaId: "lusaka-cbd", travelKm: 10, available: true, services: ["plumbing"] })
  const { id: offerId } = createOffer({
    workerId: WORKER, serviceId: "plumbing", title: "Fix a leaking tap",
    description: "Parts for one tap are included in this price.", price: kwacha(500), deliveryDays: 1,
  })
  const book = (areaId: "ndola" | "lusaka-cbd") =>
    orderOffer({ offerId, employerId: EMPLOYER, price: kwacha(500), brief: "The kitchen tap is leaking.", directions: "Blue gate, test street", areaId })
  refused("rejected", () => book("ndola"))
  const { hireId } = book("lusaka-cbd")

  const mine = getFreelancerDashboardSnapshot(WORKER)!.hires.find((hire) => hire.id === hireId)!
  assert.equal(mine.directions, "Blue gate, test street")
  leaveHire({ hireId, userId: WORKER })
  const after = getFreelancerDashboardSnapshot(WORKER)!.hires.find((hire) => hire.id === hireId)!
  assert.equal(after.directions, null)
})

const hunt = (pot = 600) =>
  openHunt({
    ownerId: EMPLOYER, title: "Test shop checkout", scope: "The checkout page of a shop that exists only here.",
    outOfScope: "Nothing else", low: kwacha(50), medium: kwacha(100), high: kwacha(300), pot: kwacha(pot),
  }).id

const report = (huntId: string, severity: "low" | "medium" | "high" = "high", finderId = WORKER) =>
  submitFinding({
    huntId, finderId, severity, title: "Total is wrong", steps: "Add two items, remove one, then open the checkout page.",
    expected: "The total goes down", actual: "The total stays the same", proof: "Response body showed 200 instead of 100",
  }).id

const no = (reason: "not-real" | "duplicate" = "not-real") =>
  ({ accept: false, reason, reply: "We followed every step and could not see it." }) as const
const later = (id: string, days: number) =>
  getDatabase()
    .prepare("UPDATE findings SET created_at = ?, decided_at = CASE WHEN decided_at IS NULL THEN NULL ELSE ? END WHERE id = ?")
    .run(...(Array(2).fill(new Date(Date.now() - days * 86_400_000).toISOString()) as [string, string]), id)

test("a real problem is paid from the pot, once, and the rest comes back", () => {
  const before = { owner: wallet(EMPLOYER), finder: wallet(WORKER) }
  const huntId = hunt()
  assert.equal(wallet(EMPLOYER), before.owner - kwacha(600))
  const findingId = report(huntId, "medium")

  const yes = { findingId, ownerId: EMPLOYER, decision: { accept: true, severity: "medium" } } as const
  refused("forbidden", () => decideFinding({ ...yes, ownerId: "employer-002" }))
  decideFinding(yes)
  refused("conflict", () => decideFinding(yes))
  refused("forbidden", () => closeHunt({ huntId, ownerId: "employer-002" }))
  closeHunt({ huntId, ownerId: EMPLOYER })

  assert.equal(wallet(WORKER), before.finder + kwacha(100))
  assert.equal(wallet(EMPLOYER), before.owner - kwacha(100))
  assert.equal(allMoney(), start)
})

test("the pot is never promised twice", () => {
  const huntId = hunt(500)
  report(huntId, "high")
  refused("conflict", () => report(huntId, "high", OTHER_WORKER))
  const small = report(huntId, "low", OTHER_WORKER)
  refused("rejected", () => decideFinding({ findingId: small, ownerId: EMPLOYER, decision: { accept: true, severity: "high" } }))
  assert.equal(listOpenHunts()[0].free, kwacha(150))
})

test("a refused finder can ask an admin, who can still pay", () => {
  const huntId = hunt()
  const findingId = report(huntId)
  refused("conflict", () => askAdminAboutFinding({ findingId, finderId: WORKER }))
  decideFinding({ findingId, ownerId: EMPLOYER, decision: no() })
  // The owner cannot take back the reward before the finder has had time to object.
  assert.equal(closeHunt({ huntId, ownerId: EMPLOYER }).returned, kwacha(300))
  refused("conflict", () => closeHunt({ huntId, ownerId: EMPLOYER }))
  refused("forbidden", () => askAdminAboutFinding({ findingId, finderId: OTHER_WORKER }))
  refused("conflict", () => settleAppeal({ findingId, decision: no() }))

  askAdminAboutFinding({ findingId, finderId: WORKER })
  assert.equal(listAppeals().length, 1)
  settleAppeal({ findingId, decision: { accept: true, severity: "high" } })
  assert.equal(listFindingsByFinder(WORKER)[0].paid, kwacha(300))
  assert.equal(allMoney(), start)
})

test("a refusal is final after the time to object, and silence can go to an admin", () => {
  const huntId = hunt()
  const refusedId = report(huntId, "low")
  decideFinding({ findingId: refusedId, ownerId: EMPLOYER, decision: no("duplicate") })
  later(refusedId, 4)
  refused("conflict", () => askAdminAboutFinding({ findingId: refusedId, finderId: WORKER }))

  const ignored = report(huntId, "low")
  later(ignored, 8)
  askAdminAboutFinding({ findingId: ignored, finderId: WORKER })
  settleAppeal({ findingId: ignored, decision: no() })
  closeHunt({ huntId, ownerId: EMPLOYER })
  refused("conflict", () => report(huntId, "low"))
  assert.equal(allMoney(), start)
})

test("closing stops new reports at once, and the rest comes back when the last one is settled", () => {
  const before = wallet(EMPLOYER)
  const huntId = hunt()
  const waiting = report(huntId, "medium")
  const old = report(huntId, "low")
  decideFinding({ findingId: old, ownerId: EMPLOYER, decision: no("duplicate") })

  assert.equal(closeHunt({ huntId, ownerId: EMPLOYER }).returned, kwacha(450))
  refused("conflict", () => report(huntId, "low", OTHER_WORKER))
  assert.equal(listOpenHunts().length, 0)
  later(old, 4)
  assert.equal(closeHunt({ huntId, ownerId: EMPLOYER }).returned, kwacha(50))
  decideFinding({ findingId: waiting, ownerId: EMPLOYER, decision: { accept: true, severity: "low" } })
  assert.equal(wallet(EMPLOYER), before - kwacha(100))
  later(waiting, 4)
  closeHunt({ huntId, ownerId: EMPLOYER })
  assert.equal(wallet(EMPLOYER), before - kwacha(50))
  assert.equal(allMoney(), start)
})

test("a finder paid for a lower level can ask an admin for the difference", () => {
  const before = wallet(WORKER)
  const jobs = getFreelancerById(WORKER)!.completedProjects
  const huntId = hunt()
  const lower = (findingId: string) => {
    decideFinding({ findingId, ownerId: EMPLOYER, decision: { accept: true, severity: "low" } })
    askAdminAboutFinding({ findingId, finderId: WORKER })
  }

  const first = report(huntId)
  lower(first)
  assert.equal(wallet(WORKER), before + kwacha(50))
  settleAppeal({ findingId: first, decision: { accept: true, severity: "high" } })
  assert.equal(wallet(WORKER), before + kwacha(300))
  assert.equal(getFreelancerById(WORKER)!.completedProjects, jobs + 1)
  refused("conflict", () => askAdminAboutFinding({ findingId: first, finderId: WORKER }))

  const second = report(huntId)
  lower(second)
  settleAppeal({ findingId: second, decision: no() })
  const [kept] = listFindingsByFinder(WORKER).filter((finding) => finding.id === second)
  assert.equal(kept.status, "accepted")
  assert.equal(kept.paid, kwacha(50))
  assert.equal(kept.canAskAdmin, false)
  closeHunt({ huntId, ownerId: EMPLOYER })
  assert.equal(wallet(WORKER), before + kwacha(350))
  assert.equal(allMoney(), start)
})

test("an admin can settle for a suspended owner, and leftovers of a removed hunt can be taken back", () => {
  const before = wallet(EMPLOYER)
  const huntId = hunt()
  const waiting = report(huntId, "high")
  const refusedId = report(huntId, "low")
  decideFinding({ findingId: refusedId, ownerId: EMPLOYER, decision: no() })
  takeDown({ kind: "hunt", id: huntId, reason: "Not theirs to test", adminId: ADMIN })
  suspendAccount({ id: EMPLOYER, reason: "Not theirs to test", adminId: ADMIN })

  later(waiting, 8)
  askAdminAboutFinding({ findingId: waiting, finderId: WORKER })
  settleAppeal({ findingId: waiting, decision: { accept: true, severity: "high" } })
  assert.equal(wallet(EMPLOYER), before - kwacha(350))

  later(refusedId, 4)
  assert.equal(closeHunt({ huntId, ownerId: EMPLOYER }).returned, kwacha(50))
  assert.equal(allMoney(), start)
})

test("an owner can pay a higher level than the finder asked for, and that is final", () => {
  const before = wallet(WORKER)
  const huntId = hunt()
  const findingId = report(huntId, "low")
  decideFinding({ findingId, ownerId: EMPLOYER, decision: { accept: true, severity: "high" } })
  assert.equal(wallet(WORKER), before + kwacha(300))
  refused("conflict", () => askAdminAboutFinding({ findingId, finderId: WORKER }))
  assert.equal(closeHunt({ huntId, ownerId: EMPLOYER }).returned, kwacha(300))
  assert.equal(allMoney(), start)
})

test("made-up reports and floods are stopped", () => {
  const huntId = hunt(3000)
  for (let i = 0; i < 3; i++) report(huntId, "low")
  refused("conflict", () => report(huntId, "low"))
  for (const finding of listFindingsByFinder(WORKER).slice(0, 2)) {
    decideFinding({ findingId: finding.id, ownerId: EMPLOYER, decision: no() })
  }
  refused("forbidden", () => report(huntId, "low"))
  report(huntId, "low", OTHER_WORKER)
})

test("reports stay between the finder and the owner until an admin is asked", () => {
  report(hunt())
  assert.equal(getEmployerDashboardSnapshot(EMPLOYER)!.findings.length, 1)
  assert.equal(getEmployerDashboardSnapshot("employer-002")!.findings.length, 0)
  assert.equal(getFreelancerDashboardSnapshot(OTHER_WORKER)!.findings.length, 0)
  assert.equal(listAppeals().length, 0)
})

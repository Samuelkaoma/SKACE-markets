import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import * as anomaly from "@/app/api/anomaly-detect/route"
import * as moderate from "@/app/api/admin/moderate/route"
import * as calculator from "@/app/api/escrow/route"
import * as askAdmin from "@/app/api/findings/ask-admin/route"
import * as decide from "@/app/api/findings/decide/route"
import * as findings from "@/app/api/findings/route"
import * as replies from "@/app/api/forum/replies/route"
import * as thanks from "@/app/api/forum/thanks/route"
import * as topics from "@/app/api/forum/topics/route"
import * as leave from "@/app/api/hires/leave/route"
import * as closeHuntRoute from "@/app/api/hunts/close/route"
import * as hunts from "@/app/api/hunts/route"
import * as orderRoute from "@/app/api/offers/order/route"
import * as offers from "@/app/api/offers/route"
import * as offerStatus from "@/app/api/offers/status/route"
import * as reports from "@/app/api/reports/route"
import * as trust from "@/app/api/trust/route"
import { kwacha } from "@/lib/money"
import { decideFinding, listOpenHunts, openHunt, submitFinding } from "@/lib/server/bug-hunt-service"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import { createTopic, getTopic, listTopics, replyToTopic, thankPost } from "@/lib/server/forum-service"
import { getHomeOverview } from "@/lib/server/dashboard-service"
import { getFreelancerById, getJobById, listFraudFlags, listOpenJobs } from "@/lib/server/marketplace-repository"
import { applyToMarketplaceJob, createMarketplaceJob, hireMarketplaceApplication, leaveHire, releaseHireEscrow } from "@/lib/server/marketplace-service"
import {
  dismissFlag, listAdminActions, listSuspended, reportPost, restoreAccount, suspendAccount, takeDown,
} from "@/lib/server/moderation-service"
import { listOffers } from "@/lib/server/offer-service"
import type { SessionUser, UserRole } from "@/lib/types"
import { ADMIN, allMoney, EMPLOYER, listOffer, order, refused, send, signInAs, wallet, WORKER } from "@/tests/helpers"

const user = (id: string, role: UserRole): SessionUser => ({
  id, role, name: `Name of ${id}`, email: "x@example.test", dashboardPath: "/", summary: "",
})
const worker = user(WORKER, "freelancer")
const employer = user(EMPLOYER, "employer")
const topic = () =>
  createTopic({ boardId: "general", author: worker, title: "Cleaning a tall tank", body: "How do you get in safely?" }).id
const why = { reason: "Checked in a test", adminId: ADMIN }

beforeEach(() => {
  clearAndReseedDatabase()
  signInAs(null)
})

test("every new route refuses people who are signed out or in the wrong role", async () => {
  const rules: [{ POST: (request: Request) => Promise<Response> }, string[]][] = [
    [offers, [EMPLOYER, ADMIN]], [offerStatus, [EMPLOYER, ADMIN]], [orderRoute, [WORKER, ADMIN]],
    [hunts, [WORKER, ADMIN]], [closeHuntRoute, [WORKER, ADMIN]],
    [findings, [EMPLOYER, ADMIN]], [askAdmin, [EMPLOYER, ADMIN]],
    [moderate, [WORKER, EMPLOYER]],
    [decide, []], [leave, []], [topics, []], [replies, []], [thanks, []], [reports, []],
    [trust, []], [anomaly, []], [calculator, []],
  ]
  for (const [route, wrong] of rules) {
    signInAs(null)
    assert.equal((await send(route.POST, {})).status, 401)
    for (const id of wrong) {
      signInAs(id)
      assert.equal((await send(route.POST, {})).status, 403)
    }
  }
})

test("a worker cannot decide on their own report through the route", async () => {
  const { id: huntId } = openHunt({
    ownerId: EMPLOYER, title: "Test shop", scope: "A page that exists only in this test, nothing more.",
    outOfScope: "None", low: kwacha(10), medium: kwacha(20), high: kwacha(30), pot: kwacha(100),
  })
  const { id: findingId } = submitFinding({
    huntId, finderId: WORKER, title: "Broken button", severity: "low", steps: "Open it", expected: "Works", actual: "Fails", proof: "Log",
  })
  signInAs(WORKER)
  assert.equal((await send(decide.POST, { findingId, accept: true, severity: "high" })).status, 403)
  signInAs(ADMIN)
  assert.equal((await send(decide.POST, { findingId, accept: true, severity: "high" })).status, 409)
})

test("a topic can be opened, answered and read by anyone", () => {
  const id = topic()
  for (let i = 0; i < 26; i++) replyToTopic({ topicId: id, author: i % 2 ? employer : worker, body: `Reply ${i}` })
  const [listed] = listTopics("general", 1).topics
  assert.equal(listed.replies, 26)

  const first = getTopic(id, 1, null)!
  assert.equal(first.pages, 2)
  assert.equal(first.posts[0].body, "How do you get in safely?")
  assert.equal(getTopic(id, 2, null)!.posts.at(-1)!.body, "Reply 25")
  assert.doesNotMatch(JSON.stringify(first), /@example|employer-0|freelancer-0/)
})

test("only the first thanks from someone with finished work counts for trust", () => {
  const id = topic()
  replyToTopic({ topicId: id, author: worker, body: "One more thing" })
  const [one, two] = getTopic(id, 1, null)!.posts
  const activity = () => getFreelancerById(WORKER)!.metrics.forumActivity
  const before = activity()

  refused("rejected", () => thankPost({ postId: one.id, userId: WORKER }))
  thankPost({ postId: one.id, userId: "employer-003" })
  assert.equal(activity(), before)

  releaseHireEscrow({ hireId: order(listOffer()), actor: { id: EMPLOYER, role: "employer" } })
  thankPost({ postId: one.id, userId: EMPLOYER })
  assert.equal(activity(), before + 1)
  thankPost({ postId: two.id, userId: EMPLOYER })
  assert.equal(activity(), before + 1)
  refused("conflict", () => thankPost({ postId: two.id, userId: EMPLOYER }))
})

test("a removed post hides its words, and a removed first post hides the topic", () => {
  const id = topic()
  replyToTopic({ topicId: id, author: employer, body: "Something rude" })
  const [first, second] = getTopic(id, 1, null)!.posts
  takeDown({ kind: "post", id: second.id, ...why })
  assert.equal(getTopic(id, 1, null)!.posts[1].body, null)
  refused("not_found", () => thankPost({ postId: second.id, userId: WORKER }))

  takeDown({ kind: "post", id: first.id, ...why })
  assert.equal(getTopic(id, 1, null), null)
  refused("not_found", () => replyToTopic({ topicId: id, author: employer, body: "Hello again" }))
  assert.equal(listAdminActions().length, 2)
})

test("scam wording in a post is flagged and an admin can act on it", () => {
  const { id, flagged } = createTopic({
    boardId: "general", author: worker, title: "Guaranteed work for you",
    body: "Pay a registration fee first and send your PIN on WhatsApp to get the job.",
  })
  assert.equal(flagged, true)
  const flag = listFraudFlags().find((item) => item.target?.kind === "post")!
  assert.equal(flag.canSuspend, true)
  takeDown({ ...flag.target!, ...why })
  assert.equal(getTopic(id, 1, null), null)
  assert.ok(!listFraudFlags().some((item) => item.id === flag.id))
})

test("members report a post once, and never their own", () => {
  const offerId = listOffer()
  const about = { kind: "offer", id: offerId, reason: "This looks copied" } as const
  refused("rejected", () => reportPost({ ...about, reporterId: WORKER }))
  reportPost({ ...about, reporterId: EMPLOYER })
  refused("conflict", () => reportPost({ ...about, reporterId: EMPLOYER }))
  refused("not_found", () => reportPost({ ...about, id: "nothing", reporterId: EMPLOYER }))

  const flag = listFraudFlags().find((item) => item.target?.id === offerId)!
  dismissFlag({ id: flag.id, ...why })
  refused("not_found", () => dismissFlag({ id: flag.id, ...why }))
  assert.equal(listOffers().length, 1)
})

test("taking down a bug hunt gives the pot back", () => {
  const before = wallet(EMPLOYER)
  const total = allMoney()
  const { id } = openHunt({
    ownerId: EMPLOYER, title: "Someone else's bank", scope: "A site the owner has no right to have tested.",
    outOfScope: "None", low: kwacha(10), medium: kwacha(20), high: kwacha(30), pot: kwacha(100),
  })
  takeDown({ kind: "hunt", id, ...why })
  assert.equal(wallet(EMPLOYER), before)
  assert.equal(allMoney(), total)
  assert.equal(listOpenHunts().length, 0)
})

test("a bug hunt can be taken down while a report is waiting, and the finder can still be paid", () => {
  const before = wallet(EMPLOYER)
  const total = allMoney()
  const open = () =>
    openHunt({
      ownerId: EMPLOYER, title: "Someone else's bank", scope: "A site the owner has no right to have tested.",
      outOfScope: "None", low: kwacha(10), medium: kwacha(20), high: kwacha(30), pot: kwacha(100),
    }).id
  const report = (huntId: string) =>
    submitFinding({
      huntId, finderId: WORKER, title: "Broken button", severity: "high", steps: "Open it", expected: "Works", actual: "Fails", proof: "Log",
    }).id
  const id = open()
  const findingId = report(id)

  takeDown({ kind: "hunt", id, ...why })
  assert.equal(listOpenHunts().length, 0)
  assert.equal(wallet(EMPLOYER), before - kwacha(30))
  refused("conflict", () => report(id))
  decideFinding({ findingId, ownerId: EMPLOYER, decision: { accept: true, severity: "high" } })
  assert.equal(allMoney(), total)

  const other = open()
  suspendAccount({ id: EMPLOYER, ...why })
  refused("conflict", () => report(other))
})

test("a suspended customer's job does not come back when the worker leaves", () => {
  const start = () => {
    const { job } = createMarketplaceJob({
      employerId: EMPLOYER, title: "A plain test job", category: "digital", tags: ["Test"], location: "Lusaka",
      workMode: "remote", rateType: "fixed", budgetMin: kwacha(10), budgetMax: kwacha(20), currency: "ZMW",
      description: "A job that exists only inside this test.", shiftHours: null, requiresTransport: false,
      requiresEquipment: false, certifications: [], tools: [], experienceLevel: "mid",
    })
    const { application } = applyToMarketplaceJob({
      jobId: job.id, freelancerId: WORKER, coverLetter: "I can do this work well.", proposedRate: kwacha(10), estimatedDays: 1,
    })
    const hire = hireMarketplaceApplication({
      applicationId: application.id, employerId: EMPLOYER, agreedAmount: kwacha(10), scopeSummary: "One small thing for a test.",
    })!
    return { jobId: job.id, hireId: hire.id }
  }

  const cancelled = start()
  leaveHire({ hireId: cancelled.hireId, userId: EMPLOYER })
  assert.equal(getJobById(cancelled.jobId)!.status, "open")

  const running = start()
  suspendAccount({ id: EMPLOYER, ...why })
  leaveHire({ hireId: running.hireId, userId: WORKER })
  assert.equal(getJobById(running.jobId)!.status, "cancelled")
})

test("suspended workers are not shown on the home page", () => {
  const [first] = getHomeOverview().featuredFreelancers
  suspendAccount({ id: first.id, ...why })
  assert.ok(!getHomeOverview().featuredFreelancers.some((worker) => worker.id === first.id))
})

test("suspending hides what someone offers and leaves held money alone", () => {
  const offerId = listOffer()
  const hireId = order(offerId)
  const total = allMoney()

  suspendAccount({ id: WORKER, ...why })
  assert.equal(listOffers().length, 0)
  refused("not_found", () => order(offerId))
  assert.equal(allMoney(), total)
  const { status } = getDatabase().prepare("SELECT status FROM escrows WHERE hire_id = ?").get(hireId)!
  assert.equal(status, "LOCKED")
  refused("conflict", () => suspendAccount({ id: WORKER, ...why }))
  assert.equal(listSuspended().length, 1)

  suspendAccount({ id: EMPLOYER, ...why })
  assert.ok(!listOpenJobs().some((job) => job.employerId === EMPLOYER))
  restoreAccount({ id: WORKER, ...why })
  assert.equal(listOffers().length, 1)
})

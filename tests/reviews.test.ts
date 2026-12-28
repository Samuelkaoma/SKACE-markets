import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { GET as reviewsRoute } from "@/app/api/reviews/route"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import { initializeSchema } from "@/lib/server/db/schema"
import { getFreelancerDashboardSnapshot } from "@/lib/server/dashboard-service"
import { signUp } from "@/lib/server/account-service"
import { getFreelancerById, listCustomerRatings } from "@/lib/server/marketplace-repository"
import { releaseHireEscrow, submitMarketplaceReview } from "@/lib/server/marketplace-service"
import { EMPLOYER, listOffer, OTHER_WORKER, order, refused, signInAs, WORKER } from "@/tests/helpers"

const employer = { id: EMPLOYER, role: "employer" } as const

function finishedJob(workerId = WORKER) {
  const hireId = order(listOffer(workerId))
  releaseHireEscrow({ hireId, actor: employer })
  return hireId
}

const review = (hireId: string, authorUserId: string, rating: number) =>
  submitMarketplaceReview({ hireId, authorUserId, rating, comment: "Written inside a test." })

beforeEach(() => clearAndReseedDatabase())

test("customers get a rating that goes up and down with their reviews", () => {
  assert.equal(listCustomerRatings().get(EMPLOYER), undefined)
  review(finishedJob(), WORKER, 5)
  assert.equal(listCustomerRatings().get(EMPLOYER), 5)
  review(finishedJob(OTHER_WORKER), OTHER_WORKER, 2)
  assert.equal(listCustomerRatings().get(EMPLOYER), 3.5)

  const shown = getFreelancerDashboardSnapshot("freelancer-003")!.jobRecommendations
  for (const job of shown.filter((item) => item.customerId === EMPLOYER)) {
    assert.equal(job.customerRating, 3.5)
  }
})

test("a new worker's average only counts jobs that were reviewed", async () => {
  const id = await signUp({
    role: "freelancer", name: "New Worker", company: "", email: "new@example.test",
    password: "four plain test words", areaId: "lusaka-cbd", address: "test",
  })
  finishedJob(id)
  finishedJob(id)
  assert.equal(getFreelancerById(id)!.averageReview, 0)
  review(finishedJob(id), EMPLOYER, 5)
  assert.equal(getFreelancerById(id)!.averageReview, 5)
  review(finishedJob(id), EMPLOYER, 3)
  assert.equal(getFreelancerById(id)!.averageReview, 4)
})

test("one review each per job, and only from the two people in it", () => {
  const hireId = finishedJob()
  review(hireId, EMPLOYER, 4)
  review(hireId, WORKER, 4)
  refused("conflict", () => review(hireId, EMPLOYER, 1))
  refused("conflict", () => review(hireId, WORKER, 1))
  refused("forbidden", () => review(hireId, OTHER_WORKER, 1))
})

test("the database refuses to change, remove or replace a review", () => {
  review(finishedJob(), EMPLOYER, 4)
  const database = getDatabase()
  const all = () => JSON.stringify(database.prepare("SELECT * FROM reviews ORDER BY id").all())
  const before = all()

  for (const sql of [
    "UPDATE reviews SET rating = 5",
    "UPDATE reviews SET comment = 'Better'",
    "DELETE FROM reviews",
    "INSERT OR REPLACE INTO reviews SELECT id, hire_id, job_id, author_user_id, subject_user_id, 1, comment, created_at FROM reviews",
    "INSERT INTO reviews SELECT id || 'b', hire_id, job_id, author_user_id, subject_user_id, 1, comment, created_at FROM reviews",
    // Removing the people or the job would take the review with it.
    "DELETE FROM hires",
    "DELETE FROM jobs",
    "DELETE FROM users",
  ]) {
    assert.throws(() => database.exec(sql), /review/i, sql)
  }
  assert.equal(all(), before)

  clearAndReseedDatabase()
  assert.throws(() => database.exec("DELETE FROM reviews"), /cannot be deleted/)
})

test("an older database gets the review count without losing ratings", () => {
  const database = getDatabase()
  // The tables and the column that the last released version did not have.
  database.exec(`
    DROP TABLE findings; DROP TABLE bug_hunts; DROP TABLE thanks; DROP TABLE posts; DROP TABLE topics;
    DROP TABLE service_orders; DROP TABLE offers; DROP TABLE admin_actions; DROP TABLE flag_targets;
    DROP TABLE suspensions; DROP TABLE rate_events; DROP TABLE credentials; DROP TABLE recovery_codes;
    DROP TRIGGER reviews_only_once; DROP TRIGGER reviews_no_update; DROP TRIGGER reviews_no_delete;
    ALTER TABLE users DROP COLUMN review_count;
  `)
  initializeSchema(database)
  const row = database.prepare("SELECT review_count AS n, completed_projects AS jobs FROM users WHERE id = ?").get(WORKER)!
  assert.equal(row.n, row.jobs)

  review(finishedJob(), EMPLOYER, 4)
  assert.throws(() => database.exec("UPDATE reviews SET rating = 5"), /cannot be changed/)
  assert.ok(getFreelancerDashboardSnapshot(WORKER))
})

test("members can read reviews, and they carry no emails or ids of the writer", async () => {
  review(finishedJob(), EMPLOYER, 4)
  const read = () => reviewsRoute(new Request(`http://test.localhost/?userId=${WORKER}`))
  signInAs(null)
  assert.equal((await read()).status, 401)
  signInAs(OTHER_WORKER)
  const response = await read()
  assert.equal(response.status, 200)
  const text = await response.text()
  assert.match(text, /Written inside a test/)
  assert.doesNotMatch(text, /@|employer-0|hire-/)
})

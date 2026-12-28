import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { GET as me } from "@/app/api/me/route"
import { GET as start } from "@/app/api/start/route"
import { clearAndReseedDatabase } from "@/lib/server/database"
import { ADMIN, EMPLOYER, listOffer, order, OTHER_WORKER, signInAs, WORKER } from "@/tests/helpers"

beforeEach(() => {
  clearAndReseedDatabase()
  signInAs(null)
})

const data = async (response: Response) => ((await response.json()) as { data: any }).data

test("the phone app gets nothing without a session, and admins are sent to the website", async () => {
  assert.equal((await me()).status, 401)
  signInAs(ADMIN)
  assert.equal((await me()).status, 403)
})

test("each person only gets their own work", async () => {
  order(listOffer(WORKER))

  signInAs(WORKER)
  const worker = await data(await me())
  assert.equal(worker.user.id, WORKER)
  assert.ok(worker.dashboard.hires.length > 0)
  assert.ok(worker.dashboard.hires.every((hire: any) => hire.freelancerId === WORKER))

  signInAs(OTHER_WORKER)
  const other = await data(await me())
  assert.ok(other.dashboard.hires.every((hire: any) => hire.freelancerId === OTHER_WORKER))

  signInAs(EMPLOYER)
  const employer = await data(await me())
  assert.equal(employer.user.role, "employer")
  assert.ok(employer.dashboard.hires.every((hire: any) => hire.employerId === EMPLOYER))
})

test("the phone app never gets another member's email", async () => {
  for (const id of [WORKER, EMPLOYER]) {
    signInAs(id)
    assert.doesNotMatch(await (await me()).text(), /@[a-z0-9-]+\.[a-z]/i)
  }
})

test("demo accounts are only listed in demo mode", async (t) => {
  assert.ok((await data(await start())).demoAccounts.length > 0)
  const env = process.env as Record<string, string | undefined>
  const before = env.NODE_ENV
  t.after(() => (env.NODE_ENV = before))
  env.NODE_ENV = "production"
  const live = await data(await start())
  assert.deepEqual(live.demoAccounts, [])
  assert.ok(live.places.length > 10 && live.services.length > 10)
})

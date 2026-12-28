import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { POST as applyRoute } from "@/app/api/applications/route"
import { POST as resetRoute } from "@/app/api/auth/reset/route"
import { POST as resolveRoute } from "@/app/api/disputes/resolve/route"
import { POST as fundRoute } from "@/app/api/escrows/fund/route"
import { POST as hireRoute } from "@/app/api/hires/route"
import { POST as submitRoute } from "@/app/api/hires/submit/route"
import { POST as jobRoute } from "@/app/api/jobs/route"
import { POST as acceptTaskRoute } from "@/app/api/quick-tasks/accept/route"
import { POST as cancelTaskRoute } from "@/app/api/quick-tasks/cancel/route"
import { POST as quickTaskRoute } from "@/app/api/quick-tasks/route"
import { POST as workSettingsRoute } from "@/app/api/work-settings/route"
import { GET as nearbyRoute } from "@/app/api/workers/nearby/route"
import { GET as recommendationRoute } from "@/app/api/recommendation/route"
import { createSessionForDemoUser } from "@/lib/server/auth"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"

const session = globalThis as typeof globalThis & { testSessionId?: string }

function signIn(userId: string | null) {
  if (!userId) {
    session.testSessionId = undefined
    return
  }

  const row = getDatabase().prepare("SELECT demo_code FROM users WHERE id = ?").get(userId)
  session.testSessionId = createSessionForDemoUser(userId, String(row!.demo_code)).sessionId
}

const post = (route: (request: Request) => Promise<Response>) =>
  route(new Request("http://test.localhost", { method: "POST", body: "{}" }))

beforeEach(() => {
  clearAndReseedDatabase()
  signIn(null)
})

test("only a signed-in admin can reset the data", async () => {
  const reset = () => resetRoute()

  assert.equal((await reset()).status, 401)
  signIn("employer-001")
  assert.equal((await reset()).status, 403)
  signIn("admin-001")
  assert.equal((await reset()).status, 200)
})

test("each action is refused to people who are signed out or in the wrong role", async () => {
  const rules = [
    { route: jobRoute, wrongRole: "freelancer-001" },
    { route: hireRoute, wrongRole: "freelancer-001" },
    { route: fundRoute, wrongRole: "freelancer-001" },
    { route: applyRoute, wrongRole: "employer-001" },
    { route: submitRoute, wrongRole: "employer-001" },
    { route: resolveRoute, wrongRole: "employer-001" },
    { route: quickTaskRoute, wrongRole: "freelancer-001" },
    { route: cancelTaskRoute, wrongRole: "freelancer-001" },
    { route: nearbyRoute, wrongRole: "freelancer-001" },
    { route: acceptTaskRoute, wrongRole: "employer-001" },
    { route: workSettingsRoute, wrongRole: "employer-001" },
  ]

  for (const { route, wrongRole } of rules) {
    signIn(null)
    assert.equal((await post(route)).status, 401)
    signIn(wrongRole)
    assert.equal((await post(route)).status, 403)
  }
})

const send = (route: (request: Request) => Promise<Response>, body: object) =>
  route(new Request("http://test.localhost", { method: "POST", body: JSON.stringify(body) }))

test("a quick task can be posted, found and accepted through the routes", async () => {
  signIn("employer-001")
  const nearby = await nearbyRoute(
    new Request("http://test.localhost/?serviceId=tank-cleaning&areaId=lusaka-kabulonga"),
  )
  assert.equal((await nearby.json()).data[0].id, "freelancer-008")

  const task = {
    title: "Clean a water tank",
    description: "Empty it, scrub it and fill it again.",
    serviceId: "tank-cleaning",
    areaId: "lusaka-kabulonga",
    directions: "House 1, by the test school",
    price: 350.5,
  }
  assert.equal((await send(quickTaskRoute, { ...task, price: 350.555 })).status, 400)
  const posted = await send(quickTaskRoute, task)
  assert.equal(posted.status, 201)
  const { id, flagged } = (await posted.json()).data
  assert.equal(flagged, false)

  signIn("freelancer-008")
  const settings = { areaId: "lusaka-roma", travelKm: 20, available: true, services: ["tank-cleaning"] }
  assert.equal((await send(workSettingsRoute, settings)).status, 200)
  assert.equal((await send(acceptTaskRoute, { taskId: id })).status, 201)

  signIn("employer-001")
  assert.equal((await send(cancelTaskRoute, { taskId: id })).status, 409)
})

test("job matches are only for the signed-in worker and do not reveal who applied", async () => {
  assert.equal((await recommendationRoute()).status, 401)
  signIn("employer-001")
  assert.equal((await recommendationRoute()).status, 403)
  signIn("freelancer-001")
  const response = await recommendationRoute()
  const body = await response.text()

  assert.equal(response.status, 200)
  assert.match(body, /matchScore/)
  assert.doesNotMatch(body, /applicant|employer-0/i)
})

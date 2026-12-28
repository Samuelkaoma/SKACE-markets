import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"

import { POST as passwordRoute } from "@/app/api/account/password/route"
import { POST as profileRoute } from "@/app/api/account/profile/route"
import { POST as demoRoute } from "@/app/api/auth/demo/route"
import { POST as moderateRoute } from "@/app/api/admin/moderate/route"
import { POST as loginRoute } from "@/app/api/auth/login/route"
import { POST as resetRoute } from "@/app/api/auth/reset/route"
import { POST as signUpRoute } from "@/app/api/auth/signup/route"
import { POST as scamRoute } from "@/app/api/scam-check/route"
import { clearAndReseedDatabase, getDatabase } from "@/lib/server/database"
import { createFirstAdmin } from "@/lib/server/db/first-admin"
import { clientAddress } from "@/lib/server/api"
import { limitRate } from "@/lib/server/rate-limit"
import { suspendAccount } from "@/lib/server/moderation-service"
import { proxy } from "@/proxy"
import { ADMIN, EMPLOYER, refused, send, signInAs, useSession } from "@/tests/helpers"

const account = {
  role: "freelancer",
  name: "Test Worker",
  email: "Worker@Example.test",
  password: "four plain test words",
  areaId: "lusaka-cbd",
}

const tokenFrom = (response: Response) =>
  /skace_session=([^;]*)/.exec(response.headers.get("set-cookie") ?? "")?.[1]
const login = (password = account.password, headers?: Record<string, string>) =>
  send(loginRoute, { email: account.email, password }, headers)

beforeEach(() => {
  clearAndReseedDatabase()
  useSession(undefined)
})

test("someone can sign up, sign out and sign in again, whatever case the email is in", async () => {
  const created = await send(signUpRoute, account)
  assert.equal(created.status, 201)
  assert.match(created.headers.get("set-cookie")!, /HttpOnly/i)
  assert.match(created.headers.get("set-cookie")!, /SameSite=lax/i)

  assert.equal((await login()).status, 200)
  assert.equal((await login("not the password")).status, 401)
  assert.equal((await send(signUpRoute, { ...account, email: "worker@example.test" })).status, 409)
})

test("nobody can sign up as an admin or with a short password", async () => {
  assert.equal((await send(signUpRoute, { ...account, role: "admin" })).status, 400)
  assert.equal((await send(signUpRoute, { ...account, password: "short" })).status, 400)
})

test("the database never holds a usable password or session token", async () => {
  const response = await send(signUpRoute, account)
  const token = tokenFrom(response)!
  const stored = JSON.stringify([
    getDatabase().prepare("SELECT * FROM credentials").all(),
    getDatabase().prepare("SELECT * FROM sessions").all(),
  ])

  assert.ok(token.length > 30)
  assert.ok(!stored.includes(token))
  assert.ok(!stored.includes(account.password))
  assert.ok(!(await response.text()).includes("password"))
})

test("guessing passwords is stopped, and does not lock the owner out", async () => {
  await send(signUpRoute, account)
  // The caller changes the part they control. The last address is the one the proxy saw.
  const from = (i: number) => ({ "x-forwarded-for": `10.0.0.${i}, 10.9.9.9` })
  for (let i = 0; i < 10; i++) assert.equal((await login("a wrong password", from(i))).status, 401)
  assert.equal((await login(account.password, from(11))).status, 429)
  assert.equal((await login(account.password, { "x-forwarded-for": "10.0.1.1" })).status, 200)
})

test("guessing one account from many addresses is stopped too", async () => {
  await send(signUpRoute, account)
  for (let i = 0; i < 50; i++) limitRate("login:worker@example.test", 50, 15)
  assert.equal((await login(account.password, { "x-forwarded-for": "10.0.1.1" })).status, 429)
})

test("demo accounts cannot be reached with a password", async () => {
  const { email } = getDatabase().prepare("SELECT email FROM users WHERE id = ?").get(EMPLOYER)!
  for (const password of ["", "null", "undefined"]) {
    assert.notEqual((await send(loginRoute, { email, password })).status, 200)
  }
})

test("changing a password ends every other session", async () => {
  const old = tokenFrom(await send(signUpRoute, account))
  useSession(old)
  const next = "another set of plain words"
  assert.equal((await send(passwordRoute, { current: "wrong password", next })).status, 422)

  const changed = await send(passwordRoute, { current: account.password, next })
  assert.equal(changed.status, 200)
  useSession(old)
  assert.equal((await send(profileRoute, { name: "Old session" })).status, 401)
  useSession(tokenFrom(changed))
  assert.equal((await send(profileRoute, { name: "New session" })).status, 200)
  assert.equal((await login()).status, 401)
  assert.equal((await login(next)).status, 200)
})

test("a suspended member is signed out and cannot come back", async () => {
  const response = await send(signUpRoute, account)
  const { id } = getDatabase().prepare("SELECT id FROM users WHERE email = ?").get("worker@example.test")!
  suspendAccount({ id: String(id), reason: "Testing a suspension", adminId: ADMIN })

  useSession(tokenFrom(response))
  assert.equal((await send(profileRoute, { name: "Still here" })).status, 401)
  assert.equal((await login()).status, 403)
  refused("forbidden", () => suspendAccount({ id: ADMIN, reason: "Not allowed", adminId: ADMIN }))
})

test("demo sign-in and the reset are off on a live server", async (t) => {
  signInAs(ADMIN)
  const { demo_code: demoCode } = getDatabase().prepare("SELECT demo_code FROM users WHERE id = ?").get(ADMIN)!
  const env = process.env as Record<string, string | undefined>
  const before = env.NODE_ENV
  env.NODE_ENV = "production"
  t.after(() => {
    if (before === undefined) delete env.NODE_ENV
    else env.NODE_ENV = before
  })

  assert.equal((await send(demoRoute, { userId: ADMIN, demoCode })).status, 404)
  // The admin session from before the switch is no longer worth anything.
  assert.equal((await resetRoute()).status, 401)
  assert.equal((await send(moderateRoute, {})).status, 401)
  assert.equal((await send(signUpRoute, { ...account, role: "employer" })).status, 201)
  const made = getDatabase().prepare("SELECT wallet_balance_ngwee AS money FROM users WHERE email = ?").get("worker@example.test")!
  assert.equal(made.money, 0)
})

test("a new server makes one admin, and only with a long password", (t) => {
  const env = process.env
  t.after(() => {
    delete env.SKACE_ADMIN_EMAIL
    delete env.SKACE_ADMIN_PASSWORD
  })
  const admins = () => getDatabase().prepare("SELECT COUNT(*) AS n FROM credentials").get()!.n

  createFirstAdmin(getDatabase())
  assert.equal(admins(), 0)
  env.SKACE_ADMIN_EMAIL = "admin@example.test"
  env.SKACE_ADMIN_PASSWORD = "too short"
  const log = t.mock.method(console, "error", () => {})
  createFirstAdmin(getDatabase())
  assert.equal(admins(), 0)
  env.SKACE_ADMIN_PASSWORD = "a long test admin password"
  env.SKACE_ADMIN_EMAIL = "admin"
  createFirstAdmin(getDatabase())
  delete env.SKACE_ADMIN_EMAIL
  createFirstAdmin(getDatabase())
  assert.equal(admins(), 0)
  assert.ok(!JSON.stringify(log.mock.calls.map((call) => call.arguments)).includes("test admin password"))
  assert.equal(log.mock.callCount(), 3)

  env.SKACE_ADMIN_EMAIL = "admin@example.test"
  // Someone already has the address. The site must start, and they must not become an admin.
  getDatabase().prepare("UPDATE users SET email = 'admin@example.test' WHERE id = ?").run(EMPLOYER)
  createFirstAdmin(getDatabase())
  assert.equal(admins(), 0)
  assert.equal(getDatabase().prepare("SELECT role FROM users WHERE id = ?").get(EMPLOYER)!.role, "employer")

  env.SKACE_ADMIN_EMAIL = "other-admin@example.test"
  createFirstAdmin(getDatabase())
  createFirstAdmin(getDatabase())
  assert.equal(admins(), 1)
})

test("the address limit follows the number of proxies", (t) => {
  t.after(() => delete process.env.SKACE_PROXIES)
  const seen = (list?: string) =>
    clientAddress(new Request("http://test.localhost", { headers: list ? { "x-forwarded-for": list } : {} }))
  assert.equal(seen("1.1.1.1, 2.2.2.2, 3.3.3.3"), "3.3.3.3")
  process.env.SKACE_PROXIES = "2"
  assert.equal(seen("1.1.1.1, 2.2.2.2, 3.3.3.3"), "2.2.2.2")
  process.env.SKACE_PROXIES = "nonsense"
  assert.equal(seen("1.1.1.1, 3.3.3.3"), "3.3.3.3")
  assert.equal(seen(), "unknown")
})

test("sign-ups are limited across all addresses", async () => {
  for (let i = 0; i < 300; i++) limitRate("signup", 300, 60)
  assert.equal((await send(signUpRoute, account)).status, 429)
})

test("a very large request is refused", async () => {
  assert.equal((await send(scamRoute, { content: "x".repeat(40_000) })).status, 413)
})

test("changes sent from another site are refused, and pages only run our own scripts", async () => {
  const { NextRequest } = await import("next/server")
  const call = (headers: Record<string, string>, method = "POST") =>
    proxy(new NextRequest("http://app.test/api/escrows/fund", { method, headers: { host: "app.test", ...headers } })).status

  assert.equal(call({ origin: "http://evil.test" }), 403)
  assert.equal(call({ origin: "null" }), 403)
  assert.equal(call({ "sec-fetch-site": "cross-site" }), 403)
  assert.equal(call({ origin: "http://app.test" }), 200)
  assert.equal(call({ origin: "http://evil.test" }, "GET"), 200)

  const policy = () => proxy(new NextRequest("http://app.test/")).headers.get("Content-Security-Policy")!
  assert.match(policy(), /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/)
  assert.match(policy(), /frame-ancestors 'none'/)
  assert.notEqual(policy(), policy())
})

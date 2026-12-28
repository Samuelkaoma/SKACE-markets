import assert from "node:assert/strict"

import { DomainError, type DomainErrorKind } from "@/lib/domain/errors"
import { kwacha } from "@/lib/money"
import { createSessionForDemoUser } from "@/lib/server/auth"
import { getDatabase } from "@/lib/server/database"
import { createOffer, orderOffer } from "@/lib/server/offer-service"

export const EMPLOYER = "employer-001"
export const WORKER = "freelancer-001"
export const OTHER_WORKER = "freelancer-002"
export const ADMIN = "admin-001"

const session = globalThis as typeof globalThis & { testSessionId?: string }

export const useSession = (sessionId: string | undefined) => {
  session.testSessionId = sessionId
}

export function signInAs(userId: string | null) {
  if (!userId) return useSession(undefined)
  const row = getDatabase().prepare("SELECT demo_code FROM users WHERE id = ?").get(userId)
  useSession(createSessionForDemoUser(userId, String(row!.demo_code)).sessionId)
}

type Route = (request: Request) => Promise<Response>

export const send = (route: Route, body: unknown, headers?: Record<string, string>) =>
  route(new Request("http://test.localhost/api", { method: "POST", body: JSON.stringify(body), headers }))

export function refused(kind: DomainErrorKind, action: () => unknown) {
  assert.throws(action, (error) => error instanceof DomainError && error.kind === kind)
}

const total = (sql: string) => Number(getDatabase().prepare(sql).get()!.total ?? 0)

/** Every ngwee in wallets, in escrow and in bug hunt pots. Moving money must never change it. */
export const allMoney = () =>
  total("SELECT SUM(wallet_balance_ngwee) AS total FROM users") +
  total("SELECT SUM(amount_ngwee) AS total FROM escrows WHERE status IN ('LOCKED', 'DISPUTED')") +
  total("SELECT SUM(pot_ngwee) AS total FROM bug_hunts")

export const wallet = (userId: string) =>
  Number(getDatabase().prepare("SELECT wallet_balance_ngwee AS total FROM users WHERE id = ?").get(userId)!.total)

export const listOffer = (workerId = WORKER) =>
  createOffer({
    workerId,
    serviceId: "programming",
    title: "Build a small website",
    description: "Three pages that work on a phone, with your own text and pictures.",
    price: kwacha(500),
    deliveryDays: 5,
  }).id

export const order = (offerId: string, employerId = EMPLOYER) =>
  orderOffer({
    offerId,
    employerId,
    price: kwacha(500),
    brief: "A website for a small test shop.",
    directions: "Shared folder link in the test",
    areaId: null,
  }).hireId

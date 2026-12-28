import { createHash, randomBytes } from "node:crypto"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { NextResponse } from "next/server"

import type { SessionUser, UserRole } from "@/lib/types"
import { DomainError } from "@/lib/domain/errors"
import { getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import { isDemoMode } from "@/lib/server/demo-mode"
import { hashPassword, passwordMatches } from "@/lib/server/passwords"
import { clearRate, limitRate } from "@/lib/server/rate-limit"
import { hashRecoveryCode, newRecoveryCode } from "@/lib/server/recovery-code"

const SESSION_COOKIE = "skace_session"
const SESSION_DURATION_DAYS = 7

/** The database only holds a hash, so a copy of it cannot be used to sign in as anyone. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("base64url")

interface SessionRow {
  id: string
  role: UserRole
  name: string
  email: string
  company: string | null
  headline: string | null
}

function getDashboardPath(role: UserRole) {
  if (role === "employer") {
    return "/dashboard/employer"
  }

  if (role === "admin") {
    return "/dashboard/admin"
  }

  return "/dashboard/freelancer"
}

function toSessionUser(row: SessionRow): SessionUser {
  return {
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    dashboardPath: getDashboardPath(row.role),
    summary:
      row.role === "employer"
        ? `${row.company ?? "Employer"} hiring workspace`
        : row.headline ?? "Marketplace workspace",
  }
}

function getSessionRow(sessionId: string): SessionRow | null {
  const database = getDatabase()
  const row = database
    .prepare(
      `
        SELECT users.id, users.role, users.name, users.email, users.company, users.headline
        FROM sessions
        INNER JOIN users ON users.id = sessions.user_id
        WHERE sessions.id = ? AND sessions.expires_at > ?
          -- A demo account, which has no password, stops working when demo mode is turned off.
          AND (? = 1 OR users.id IN (SELECT user_id FROM credentials))
          AND users.id NOT IN (SELECT user_id FROM suspensions)
      `,
    )
    .get(hashToken(sessionId), nowIso(), isDemoMode() ? 1 : 0) as SessionRow | undefined

  return row ?? null
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value

  if (!sessionId) {
    return null
  }

  const session = getSessionRow(sessionId)

  if (!session) {
    return null
  }

  return toSessionUser(session)
}

export async function requireSessionUser(): Promise<SessionUser> {
  const session = await getCurrentSessionUser()

  if (!session) {
    redirect("/auth")
  }

  return session
}

export async function requireRole(role: UserRole): Promise<SessionUser> {
  const session = await requireSessionUser()

  if (session.role !== role) {
    redirect(session.dashboardPath)
  }

  return session
}

function startSession(row: SessionRow) {
  const database = getDatabase()
  const token = randomBytes(32).toString("base64url")
  const createdAt = nowIso()
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString()

  database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(createdAt)
  database
    .prepare("INSERT INTO sessions (id, user_id, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
    .run(hashToken(token), row.id, row.role, createdAt, expiresAt)

  return { sessionId: token, expiresAt, user: toSessionUser(row) }
}

function ensureNotSuspended(userId: string) {
  if (getDatabase().prepare("SELECT 1 FROM suspensions WHERE user_id = ?").get(userId)) {
    throw new DomainError("forbidden", "This account is suspended.")
  }
}

export function createSessionForDemoUser(userId: string, demoCode: string) {
  if (!isDemoMode()) throw new DomainError("not_found", "Demo accounts are switched off.")

  const row = getDatabase()
    .prepare(
      `
        SELECT id, role, name, email, company, headline
        FROM users
        WHERE id = ? AND demo_code = ?
      `,
    )
    .get(userId, demoCode) as SessionRow | undefined

  if (!row) {
    throw new DomainError("unauthorized", "Demo account or access code was not recognised.")
  }

  ensureNotSuspended(row.id)
  return startSession(row)
}

type AccountRow = SessionRow & { password_hash: string | null }

const accountBy = (column: "id" | "email", value: string) =>
  getDatabase()
    .prepare(
      `
        SELECT users.id, role, name, email, company, headline, password_hash
        FROM users LEFT JOIN credentials ON credentials.user_id = users.id
        WHERE users.${column} = ?
      `,
    )
    .get(value) as AccountRow | undefined

export async function signIn(input: { email: string; password: string; address: string }) {
  // Tight for one address, loose for the account, so a stranger cannot easily lock the owner out.
  const own = `login:${input.email}:${input.address}`
  const all = `login:${input.email}`
  limitRate(`login-from:${input.address}`, 60, 15)
  limitRate(own, 10, 15)
  limitRate(all, 50, 15)

  const account = accountBy("email", input.email)
  const correct = await passwordMatches(input.password, account?.password_hash ?? null)
  if (!account || !correct) {
    throw new DomainError("unauthorized", "That email and password do not match.")
  }

  return inTransaction(() => {
    ensureSamePassword(account)
    ensureNotSuspended(account.id)
    clearRate(own)
    clearRate(all)
    return startSession(account)
  })
}

/** Checking a password takes a moment. A reset in that time must win over the old password. */
function ensureSamePassword(checked: AccountRow) {
  if (accountBy("id", checked.id)?.password_hash !== checked.password_hash) {
    throw new DomainError("conflict", "Your password just changed. Try again.")
  }
}

export function startSessionFor(userId: string) {
  return startSession(accountBy("id", userId)!)
}

/** Signs out everywhere, so a stolen session ends when the password changes. */
export async function changePassword(input: { userId: string; current: string; next: string }) {
  limitRate(`password:${input.userId}`, 10, 15)

  const account = accountBy("id", input.userId)
  if (!(await passwordMatches(input.current, account?.password_hash ?? null))) {
    throw new DomainError("rejected", "Your current password is not right.")
  }

  const hash = await hashPassword(input.next)
  return inTransaction(() => {
    ensureSamePassword(account!)
    replacePassword(input.userId, hash)
    return startSession(account!)
  })
}

/** Ends every session and the old recovery code, in case someone else had them. */
function replacePassword(userId: string, hash: string) {
  const database = getDatabase()
  database.prepare("UPDATE credentials SET password_hash = ? WHERE user_id = ?").run(hash, userId)
  database.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId)
  database.prepare("DELETE FROM recovery_codes WHERE user_id = ?").run(userId)
}

/** Asks for the password, so a phone left unlocked is not enough to take the account. */
export async function createRecoveryCode(input: { userId: string; password: string }) {
  limitRate(`password:${input.userId}`, 10, 15)

  const stored = accountBy("id", input.userId)?.password_hash ?? null
  if (!(await passwordMatches(input.password, stored))) {
    throw new DomainError("rejected", "Your password is not right.")
  }

  const code = newRecoveryCode()
  // The password may have changed while it was being checked.
  const { changes } = getDatabase()
    .prepare(
      `INSERT INTO recovery_codes (user_id, code_hash)
       SELECT user_id, ? FROM credentials WHERE user_id = ? AND password_hash = ?
       ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash`,
    )
    .run(hashRecoveryCode(code), input.userId, stored)
  if (!changes) throw new DomainError("conflict", "Your password just changed. Try again.")
  return code
}

/**
 * Sets a new password with a recovery code. It is limited by address only: a limit on the
 * account would let a stranger lock its owner out of the one way back in. Codes are too long to guess, so the limit only
 * keeps the server from being kept busy.
 */
export async function recoverAccount(input: { email: string; code: string; password: string; address: string }) {
  limitRate(`recover-from:${input.address}`, 60, 15)

  const hash = await hashPassword(input.password)
  const session = inTransaction(() => {
    const account = accountBy("email", input.email)
    const used = account && getDatabase()
      .prepare("SELECT 1 FROM recovery_codes WHERE user_id = ? AND code_hash = ?")
      .get(account.id, hashRecoveryCode(input.code))
    if (!account || !used) {
      throw new DomainError("unauthorized", "That email and recovery code do not match.")
    }

    ensureNotSuspended(account.id)
    replacePassword(account.id, hash)
    return startSession(account)
  })

  clearRate(`login:${input.email}`)
  clearRate(`login:${input.email}:${input.address}`)
  return session
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies()
  const sessionId = cookieStore.get(SESSION_COOKIE)?.value

  if (!sessionId) {
    return
  }

  getDatabase().prepare("DELETE FROM sessions WHERE id = ?").run(hashToken(sessionId))
}

export function attachSessionCookie(response: NextResponse, sessionId: string, expiresAt: string) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: sessionId,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt),
  })

  return response
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  })

  return response
}

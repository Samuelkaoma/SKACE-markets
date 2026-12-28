import { ensure } from "@/lib/domain/errors"
import { getPlace, type PlaceId } from "@/lib/matching/places"
import { kwacha } from "@/lib/money"
import { createId, getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import { isDemoMode } from "@/lib/server/demo-mode"
import { hashPassword } from "@/lib/server/passwords"
import { limitRate } from "@/lib/server/rate-limit"

/** Lets people try the site. A live server starts everyone at zero. */
const PRACTICE_MONEY = kwacha(5000)

export async function signUp(input: {
  role: "freelancer" | "employer"
  name: string
  company: string
  email: string
  password: string
  areaId: PlaceId
  address: string
}) {
  limitRate(`signup-from:${input.address}`, 10, 60)
  limitRate("signup", 300, 60)
  const passwordHash = await hashPassword(input.password)

  return inTransaction(() => {
    const database = getDatabase()
    ensure(
      !database.prepare("SELECT 1 FROM users WHERE email = ?").get(input.email),
      "conflict",
      "There is already an account with this email. Sign in instead.",
    )

    const isEmployer = input.role === "employer"
    const id = createId(input.role)
    const now = nowIso()

    // Neutral starting points, neither praised nor held against a new worker: a 240 minute
    // reply time and a 3.5 rating. The first real review replaces the rating.
    database
      .prepare(
        `INSERT INTO users (
           id, role, email, demo_code, name, company, contact_name, headline, location, currency,
           wallet_balance_ngwee, hourly_rate_ngwee, response_time_min, peer_review_avg, created_at, updated_at
         ) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, 'ZMW', ?, 0, 240, 3.5, ?, ?)`,
      )
      .run(
        id,
        input.role,
        input.email,
        input.name,
        isEmployer ? input.company || input.name : null,
        isEmployer ? input.name : null,
        isEmployer ? null : "New worker",
        getPlace(input.areaId).label,
        isEmployer && isDemoMode() ? PRACTICE_MONEY : 0,
        now,
        now,
      )
    database.prepare("INSERT INTO credentials (user_id, password_hash) VALUES (?, ?)").run(id, passwordHash)

    return id
  })
}

export interface AccountProfile {
  name: string
  headline: string
  bio: string
  skills: string[]
  company: string
  hasPassword: boolean
  hasRecoveryCode: boolean
}

export function getAccountProfile(userId: string): AccountProfile {
  const row = getDatabase()
    .prepare(
      `SELECT name, headline, bio, skills_json, company, password_hash IS NOT NULL AS has_password,
         users.id IN (SELECT user_id FROM recovery_codes) AS has_recovery_code
       FROM users LEFT JOIN credentials ON credentials.user_id = users.id WHERE users.id = ?`,
    )
    .get(userId) as Record<string, string | null> | undefined
  ensure(row, "not_found", "Account was not found.")

  return {
    name: row.name ?? "",
    headline: row.headline ?? "",
    bio: row.bio ?? "",
    skills: JSON.parse(row.skills_json ?? "[]") as string[],
    company: row.company ?? "",
    hasPassword: Boolean(row.has_password),
    hasRecoveryCode: Boolean(row.has_recovery_code),
  }
}

export function updateProfile(
  user: { id: string; role: string },
  profile: Omit<AccountProfile, "hasPassword" | "hasRecoveryCode">,
) {
  const database = getDatabase()

  if (user.role === "employer") {
    database
      .prepare("UPDATE users SET name = ?, contact_name = ?, company = ?, updated_at = ? WHERE id = ?")
      .run(profile.name, profile.name, profile.company || profile.name, nowIso(), user.id)
  } else {
    database
      .prepare(
        "UPDATE users SET name = ?, headline = ?, bio = ?, skills_json = ?, updated_at = ? WHERE id = ?",
      )
      .run(profile.name, profile.headline, profile.bio, JSON.stringify(profile.skills), nowIso(), user.id)
  }

  return { saved: true }
}

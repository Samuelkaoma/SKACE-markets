import { randomUUID } from "node:crypto"
import type { DatabaseSync } from "node:sqlite"

import { hashPasswordSync } from "@/lib/server/passwords"

/** Nobody can sign up as an admin, so a new server makes its first one from its settings. */
export function createFirstAdmin(database: DatabaseSync) {
  const { SKACE_ADMIN_EMAIL: email, SKACE_ADMIN_PASSWORD: password } = process.env
  const exists = database
    .prepare("SELECT 1 FROM users JOIN credentials ON user_id = users.id WHERE role = 'admin'")
    .get()

  if (exists || !email || !password) return

  // A mistake here is logged and skipped, so it cannot take the whole site down.
  const address = email.trim().toLowerCase()
  if (password.length < 14) {
    console.error("No admin was made: SKACE_ADMIN_PASSWORD needs at least 14 characters.")
    return
  }

  const id = `admin-${randomUUID()}`
  const now = new Date().toISOString()
  const passwordHash = hashPasswordSync(password)

  database.exec("BEGIN IMMEDIATE")
  try {
    if (database.prepare("SELECT 1 FROM users WHERE email = ?").get(address)) {
      console.error("No admin was made: another account already uses the email in SKACE_ADMIN_EMAIL.")
    } else {
      insertAdmin(database, { id, address, now, passwordHash })
    }
    database.exec("COMMIT")
  } catch (error) {
    database.exec("ROLLBACK")
    throw error
  }
}

function insertAdmin(
  database: DatabaseSync,
  { id, address, now, passwordHash }: { id: string; address: string; now: string; passwordHash: string },
) {
  database
    .prepare(
      `INSERT INTO users (id, role, email, demo_code, name, headline, location, currency, created_at, updated_at)
       VALUES (?, 'admin', ?, '', 'Admin', 'Marketplace safety', 'Zambia', 'ZMW', ?, ?)`,
    )
    .run(id, address, now, now)
  database
    .prepare("INSERT INTO credentials (user_id, password_hash) VALUES (?, ?)")
    .run(id, passwordHash)
}

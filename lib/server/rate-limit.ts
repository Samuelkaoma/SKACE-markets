import { DomainError } from "@/lib/domain/errors"
import { getDatabase } from "@/lib/server/database"

/** Counts one use of `key`, and refuses once it has been used `max` times in the window. */
export function limitRate(key: string, max: number, windowMinutes: number) {
  const database = getDatabase()
  const now = Date.now()

  database.prepare("DELETE FROM rate_events WHERE expires_at <= ?").run(now)
  const { total } = database
    .prepare("SELECT COUNT(*) AS total FROM rate_events WHERE key = ?")
    .get(key) as { total: number }

  if (total >= max) {
    throw new DomainError("too_many", "Too many tries. Wait a while, then try again.")
  }

  database
    .prepare("INSERT INTO rate_events (key, expires_at) VALUES (?, ?)")
    .run(key, now + windowMinutes * 60_000)
}

export function clearRate(key: string) {
  getDatabase().prepare("DELETE FROM rate_events WHERE key = ?").run(key)
}

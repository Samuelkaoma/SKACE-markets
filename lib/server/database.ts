import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { cwd } from "node:process"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

import { migrateLegacyDatabase } from "@/lib/server/db/migrate-legacy"
import { initializeSchema } from "@/lib/server/db/schema"
import { seedDatabase, seedWorkSettings } from "@/lib/server/db/seed"

// Next.js reloads modules in development, so the connection lives on globalThis.
type DatabaseGlobal = typeof globalThis & {
  __skaceDatabase?: DatabaseSync
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) {
    return fallback
  }

  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

function countUsers(database: DatabaseSync) {
  const row = database.prepare("SELECT COUNT(*) as total FROM users").get() as { total: number }
  return row.total
}

function openDatabase() {
  const path =
    process.env.SKACE_DATABASE_PATH ?? join(cwd(), "data", "skace-marketplace.sqlite")

  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true })
  }

  const database = new DatabaseSync(path, {
    timeout: 5000,
    enableForeignKeyConstraints: true,
  })

  migrateLegacyDatabase(database)
  initializeSchema(database)

  if (countUsers(database) === 0) {
    seedDatabase(database)
  } else if (!database.prepare("SELECT 1 FROM work_settings LIMIT 1").get()) {
    seedWorkSettings(database)
  }

  return database
}

export function getDatabase() {
  const globalRef = globalThis as DatabaseGlobal
  globalRef.__skaceDatabase ??= openDatabase()
  return globalRef.__skaceDatabase
}

export function inTransaction<T>(callback: () => T): T {
  const database = getDatabase()
  database.exec("BEGIN IMMEDIATE")

  try {
    const result = callback()
    database.exec("COMMIT")
    return result
  } catch (error) {
    database.exec("ROLLBACK")
    throw error
  }
}

export function clearAndReseedDatabase() {
  const database = getDatabase()

  inTransaction(() => {
    database.exec(`
      DELETE FROM sessions;
      DELETE FROM disputes;
      DELETE FROM reviews;
      DELETE FROM escrows;
      DELETE FROM hires;
      DELETE FROM applications;
      DELETE FROM trust_events;
      DELETE FROM activity_logs;
      DELETE FROM fraud_flags;
      DELETE FROM jobs;
      DELETE FROM users;
    `)

    seedDatabase(database)
  })
}

export function createId(prefix: string) {
  return `${prefix}-${randomUUID()}`
}

export function nowIso() {
  return new Date().toISOString()
}

export function toSqlBoolean(value: boolean) {
  return value ? 1 : 0
}

export function fromSqlBoolean(value: SQLInputValue) {
  return Number(value ?? 0) === 1
}

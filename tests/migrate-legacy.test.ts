import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { test } from "node:test"

import { migrateLegacyDatabase } from "@/lib/server/db/migrate-legacy"

/** Only the columns the migration reads, with the types the old schema gave them. */
function legacyDatabase() {
  const database = new DatabaseSync(":memory:")
  database.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY, role TEXT, trust_score INTEGER,
      wallet_balance REAL NOT NULL DEFAULT 0, hourly_rate REAL, monthly_hiring_budget REAL,
      total_earnings REAL NOT NULL DEFAULT 0, completion_rate REAL, peer_review_avg REAL,
      forum_activity INTEGER, response_time_min INTEGER, report_count INTEGER,
      earnings_history_json TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE jobs (id TEXT, budget_min REAL NOT NULL, budget_max REAL NOT NULL);
    CREATE TABLE applications (id TEXT, proposed_rate REAL NOT NULL);
    CREATE TABLE hires (id TEXT, status TEXT, amount REAL NOT NULL);
    CREATE TABLE escrows (id TEXT, hire_id TEXT, status TEXT, amount REAL NOT NULL);
    CREATE TABLE disputes (
      id TEXT, escrow_id TEXT, status TEXT, resolution TEXT, created_at TEXT, resolved_at TEXT
    );
    INSERT INTO users VALUES
      ('u1', 'freelancer', 99, 1234.56, 42, NULL, 0.1, 1, 5, 20, 0, 0,
       '[{"period":"Jan","amount":19.99}]');
    INSERT INTO jobs VALUES ('j1', 10, 20.5);
    INSERT INTO hires VALUES ('h1', 'cancelled', 500), ('h2', 'submitted', 700),
      ('h3', 'completed', 900), ('h4', 'cancelled', 100);
    INSERT INTO escrows VALUES ('e1', 'h1', 'RELEASED', 500), ('e2', 'h2', 'DISPUTED', 700),
      ('e3', 'h3', 'DISPUTED', 900), ('e4', 'h4', 'DISPUTED', 100);
    INSERT INTO disputes VALUES
      ('d1', 'e1', 'OPEN', NULL, '2026-01-01', NULL),
      ('d2', 'e2', 'OPEN', NULL, '2026-01-01', NULL),
      ('d3', 'e3', 'OPEN', NULL, '2026-01-01', NULL),
      ('d4', 'e4', 'OPEN', NULL, '2026-01-01', NULL);
  `)
  return database
}

test("old kwacha floats become integer ngwee, and running twice changes nothing", () => {
  const database = legacyDatabase()
  migrateLegacyDatabase(database)
  migrateLegacyDatabase(database)

  const user = database
    .prepare("SELECT *, typeof(wallet_balance_ngwee) AS stored_as FROM users")
    .get() as Record<string, unknown>

  assert.equal(user.wallet_balance_ngwee, 123456)
  assert.equal(user.stored_as, "integer")
  assert.equal(user.total_earnings_ngwee, 10)
  assert.equal(user.monthly_hiring_budget_ngwee, null)
  assert.equal(user.earnings_history_json, '[{"period":"Jan","amount":1999}]')
  assert.equal(user.trust_score, 100)
  assert.ok(!("wallet_balance" in user))
})

test("escrows that were already settled cannot be settled again after the upgrade", () => {
  const database = legacyDatabase()
  migrateLegacyDatabase(database)

  const statuses = (table: string) =>
    database.prepare(`SELECT status FROM ${table} ORDER BY id`).all().map((row) => row.status)

  assert.deepEqual(statuses("escrows"), ["REFUNDED", "DISPUTED", "RELEASED", "REFUNDED"])
  assert.deepEqual(statuses("disputes"), ["RESOLVED", "OPEN", "RESOLVED", "RESOLVED"])
})

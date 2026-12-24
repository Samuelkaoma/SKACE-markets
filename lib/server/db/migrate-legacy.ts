import type { DatabaseSync } from "node:sqlite"

import { calculateTrustScore } from "@/lib/ai/trustScore"

const MONEY_COLUMNS = [
  { table: "users", column: "wallet_balance", nullable: false },
  { table: "users", column: "hourly_rate", nullable: true },
  { table: "users", column: "monthly_hiring_budget", nullable: true },
  { table: "users", column: "total_earnings", nullable: false },
  { table: "jobs", column: "budget_min", nullable: false },
  { table: "jobs", column: "budget_max", nullable: false },
  { table: "applications", column: "proposed_rate", nullable: false },
  { table: "hires", column: "amount", nullable: false },
  { table: "escrows", column: "amount", nullable: false },
] as const

function hasColumn(database: DatabaseSync, table: string, column: string) {
  return database
    .prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?")
    .get(table, column) !== undefined
}

/**
 * Upgrades a database written before money became integer ngwee.
 * Safe to call on every start: it does nothing once the old columns are gone.
 */
export function migrateLegacyDatabase(database: DatabaseSync) {
  if (!hasColumn(database, "users", "wallet_balance")) {
    return
  }

  database.exec("BEGIN IMMEDIATE")

  try {
    // Another process may have finished the upgrade while we waited for the lock.
    if (!hasColumn(database, "users", "wallet_balance")) {
      database.exec("COMMIT")
      return
    }

    for (const { table, column, nullable } of MONEY_COLUMNS) {
      const definition = nullable ? "INTEGER" : "INTEGER NOT NULL DEFAULT 0"

      database.exec(`
        ALTER TABLE ${table} ADD COLUMN ${column}_ngwee ${definition};
        UPDATE ${table} SET ${column}_ngwee = CAST(ROUND(${column} * 100) AS INTEGER);
        ALTER TABLE ${table} DROP COLUMN ${column};
      `)
    }

    const update = database.prepare("UPDATE users SET earnings_history_json = ? WHERE id = ?")
    const users = database.prepare("SELECT id, earnings_history_json FROM users").all() as {
      id: string
      earnings_history_json: string
    }[]

    for (const user of users) {
      const history = JSON.parse(user.earnings_history_json) as { period: string; amount: number }[]
      update.run(
        JSON.stringify(history.map((point) => ({ ...point, amount: Math.round(point.amount * 100) }))),
        user.id,
      )
    }

    // Old scores included hidden bonuses. Scores now come from the metrics alone.
    const setScore = database.prepare("UPDATE users SET trust_score = ? WHERE id = ?")
    const freelancers = database
      .prepare(
        `SELECT id, completion_rate, peer_review_avg, forum_activity, response_time_min, report_count
         FROM users WHERE role = 'freelancer'`,
      )
      .all() as Record<string, number | string>[]

    for (const row of freelancers) {
      const score = calculateTrustScore({
        completionRate: Number(row.completion_rate),
        peerReviewAvg: Number(row.peer_review_avg),
        forumActivity: Number(row.forum_activity),
        responseTimeMin: Number(row.response_time_min),
        reportCount: Number(row.report_count),
      })
      setScore.run(score, row.id)
    }

    // The old code recorded refunds as RELEASED and never closed a dispute,
    // which left it open to be paid out again.
    database.exec(`
      UPDATE escrows SET status = 'REFUNDED'
      WHERE status = 'RELEASED'
        AND hire_id IN (SELECT id FROM hires WHERE status = 'cancelled');

      -- It also let a settled escrow be disputed again. The hire shows how it really ended.
      UPDATE escrows
      SET status = CASE (SELECT status FROM hires WHERE hires.id = escrows.hire_id)
        WHEN 'completed' THEN 'RELEASED' ELSE 'REFUNDED' END
      WHERE status = 'DISPUTED'
        AND hire_id IN (SELECT id FROM hires WHERE status IN ('completed', 'cancelled'));

      UPDATE disputes
      SET status = 'RESOLVED',
          resolution = COALESCE(resolution, 'Closed during data upgrade: escrow was already settled.'),
          resolved_at = COALESCE(resolved_at, created_at)
      WHERE status <> 'RESOLVED'
        AND escrow_id IN (SELECT id FROM escrows WHERE status IN ('RELEASED', 'REFUNDED'));
    `)

    database.exec("COMMIT")
  } catch (error) {
    database.exec("ROLLBACK")
    throw error
  }
}

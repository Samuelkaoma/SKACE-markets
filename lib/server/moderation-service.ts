import { ensure } from "@/lib/domain/errors"
import { endHunt } from "@/lib/server/bug-hunt-service"
import { createId, getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import { getJobById, raiseFraudFlag, updateJobStatus } from "@/lib/server/marketplace-repository"
import { limitRate } from "@/lib/server/rate-limit"
import type { PostKind } from "@/lib/types"

/** Where each kind of post lives, and who wrote it. */
const POSTS: Record<PostKind, string> = {
  job: "SELECT title, employer_id AS authorId FROM jobs WHERE id = ?",
  offer: "SELECT title, worker_id AS authorId FROM offers WHERE id = ?",
  topic: "SELECT title, author_id AS authorId FROM topics WHERE id = ?",
  post: `SELECT 'A post in ' || topics.title AS title, posts.author_id AS authorId
         FROM posts JOIN topics ON topics.id = topic_id WHERE posts.id = ?`,
  hunt: "SELECT title, owner_id AS authorId FROM bug_hunts WHERE id = ?",
}

function requirePost(kind: PostKind, id: string) {
  const post = getDatabase()
    .prepare(`SELECT found.*, COALESCE(company, name) AS author FROM (${POSTS[kind]}) AS found
              JOIN users ON users.id = found.authorId`)
    .get(id) as { title: string; authorId: string; author: string } | undefined
  ensure(post, "not_found", "That post was not found.")
  return post
}

function record(adminId: string, action: string, target: string, reason: string) {
  getDatabase()
    .prepare("INSERT INTO admin_actions (id, admin_id, action, target, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(createId("action"), adminId, action, target, reason, nowIso())
}

export function reportPost(input: { kind: PostKind; id: string; reason: string; reporterId: string }) {
  limitRate(`report:${input.reporterId}`, 10, 60)

  return inTransaction(() => {
    const post = requirePost(input.kind, input.id)
    ensure(post.authorId !== input.reporterId, "rejected", "This is your own post.")
    ensure(
      !getDatabase()
        .prepare("SELECT 1 FROM flag_targets WHERE kind = ? AND target_id = ? AND reporter_id = ?")
        .get(input.kind, input.id, input.reporterId),
      "conflict",
      "You already reported this. An admin will look at it.",
    )

    raiseFraudFlag({
      account: post.author,
      accountId: post.authorId,
      type: "Reported by a member",
      severity: "medium",
      confidence: 50,
      reason: `${post.title}. ${input.reason}`,
      target: { kind: input.kind, id: input.id },
      reporterId: input.reporterId,
    })
    return { reported: true }
  })
}

function hide(kind: PostKind, id: string) {
  const database = getDatabase()

  if (kind === "job") {
    ensure(getJobById(id)?.status === "open", "conflict", "Work on this has started or it is already closed.")
    updateJobStatus(id, "cancelled")
  } else if (kind === "offer") {
    database.prepare("UPDATE offers SET status = 'removed' WHERE id = ?").run(id)
  } else if (kind === "hunt") {
    endHunt(id, "removed")
  } else if (kind === "topic") {
    database.prepare("UPDATE topics SET removed = 1 WHERE id = ?").run(id)
  } else {
    database.prepare("UPDATE posts SET removed = 1 WHERE id = ?").run(id)
    // A topic is nothing without its opening message.
    database
      .prepare(
        `UPDATE topics SET removed = 1 WHERE id = (SELECT topic_id FROM posts WHERE id = ?)
         AND ? = (SELECT id FROM posts AS first WHERE first.topic_id = topics.id ORDER BY created_at, rowid LIMIT 1)`,
      )
      .run(id, id)
  }
}

export function takeDown(input: { kind: PostKind; id: string; reason: string; adminId: string }) {
  return inTransaction(() => {
    const post = requirePost(input.kind, input.id)
    hide(input.kind, input.id)
    getDatabase()
      .prepare("DELETE FROM fraud_flags WHERE id IN (SELECT flag_id FROM flag_targets WHERE kind = ? AND target_id = ?)")
      .run(input.kind, input.id)
    record(input.adminId, "Took down a post", `${post.title}, by ${post.author}`, input.reason)
    return { done: true }
  })
}

export function dismissFlag(input: { id: string; reason: string; adminId: string }) {
  return inTransaction(() => {
    const flag = getDatabase().prepare("SELECT account, type FROM fraud_flags WHERE id = ?").get(input.id)
    ensure(flag, "not_found", "That flag was already dealt with.")
    getDatabase().prepare("DELETE FROM fraud_flags WHERE id = ?").run(input.id)
    record(input.adminId, "Dismissed a flag", `${flag.type}, about ${flag.account}`, input.reason)
    return { done: true }
  })
}

function requireMember(id: string) {
  const user = getDatabase()
    .prepare("SELECT id, role, COALESCE(company, name) AS name FROM users WHERE id = ?")
    .get(id) as { id: string; role: string; name: string } | undefined
  ensure(user, "not_found", "That account was not found.")
  ensure(user.role !== "admin", "forbidden", "An admin account cannot be suspended here.")
  return user
}

/** Signs them out and hides what they offer. Money already held still follows the normal rules. */
export function suspendAccount(input: { id: string; reason: string; adminId: string }) {
  return inTransaction(() => {
    const user = requireMember(input.id)
    const database = getDatabase()
    const { changes } = database
      .prepare("INSERT OR IGNORE INTO suspensions (user_id, reason, created_at) VALUES (?, ?, ?)")
      .run(user.id, input.reason, nowIso())
    ensure(changes === 1, "conflict", "This account is already suspended.")

    database.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id)
    database
      .prepare("UPDATE jobs SET status = 'cancelled', updated_at = ? WHERE employer_id = ? AND status = 'open'")
      .run(nowIso(), user.id)
    record(input.adminId, "Suspended an account", user.name, input.reason)
    return { done: true }
  })
}

export function restoreAccount(input: { id: string; reason: string; adminId: string }) {
  return inTransaction(() => {
    const user = requireMember(input.id)
    const { changes } = getDatabase().prepare("DELETE FROM suspensions WHERE user_id = ?").run(user.id)
    ensure(changes === 1, "conflict", "This account is not suspended.")
    record(input.adminId, "Restored an account", user.name, input.reason)
    return { done: true }
  })
}

export function listSuspended() {
  const rows = getDatabase()
    .prepare(
      `SELECT users.id, COALESCE(company, name) AS name, reason FROM suspensions
       JOIN users ON users.id = user_id ORDER BY suspensions.created_at DESC`,
    )
    .all() as { id: string; name: string; reason: string }[]
  return rows.map((row) => ({ ...row }))
}

export function listAdminActions() {
  const rows = getDatabase()
    .prepare(
      `SELECT admin_actions.id, action, target, reason, admin_actions.created_at AS at, users.name AS admin
       FROM admin_actions JOIN users ON users.id = admin_id ORDER BY admin_actions.created_at DESC LIMIT 100`,
    )
    .all() as { id: string; action: string; target: string; reason: string; at: string; admin: string }[]
  return rows.map((row) => ({ ...row, at: row.at.slice(0, 10) }))
}

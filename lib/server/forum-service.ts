import { formatDistanceToNow } from "date-fns"

import { analyzeContentForScam, isSeriousRisk } from "@/lib/ai/scamDetector"
import { BOARDS, type BoardId } from "@/lib/domain/boards"
import { ensure } from "@/lib/domain/errors"
import { createId, getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import { recordFreelancerOutcome, reportSeriousRisk } from "@/lib/server/marketplace-service"
import { limitRate } from "@/lib/server/rate-limit"
import type { ScamResult, SessionUser, UserRole } from "@/lib/types"

const PAGE_SIZE = 25

const ago = (value: string) => formatDistanceToNow(new Date(value), { addSuffix: true })
const pagesFor = (total: number) => Math.max(1, Math.ceil(total / PAGE_SIZE))
const count = (sql: string, ...values: string[]) =>
  (getDatabase().prepare(sql).get(...values) as { total: number }).total

export interface TopicSummary {
  id: string
  title: string
  authorName: string
  replies: number
  lastPost: string
}

export interface ForumPost {
  id: string
  body: string | null
  posted: string
  thanks: number
  thankedByYou: boolean
  yours: boolean
  scamCheck: ScamResult
  author: { name: string; role: UserRole; trustScore: number; jobsDone: number; posts: number; joined: string }
}

export function listBoards() {
  const rows = getDatabase()
    .prepare(
      `SELECT board_id AS id, COUNT(*) AS topics, MAX(last_post_at) AS last
       FROM topics WHERE removed = 0 GROUP BY board_id`,
    )
    .all() as { id: string; topics: number; last: string }[]
  const found = new Map(rows.map((row) => [row.id, row]))

  return BOARDS.map((board) => {
    const row = found.get(board.id)
    return { ...board, topics: row?.topics ?? 0, lastPost: row ? ago(row.last) : null }
  })
}

export function listTopics(boardId: string, page: number) {
  const rows = getDatabase()
    .prepare(
      `SELECT topics.id, title, users.name AS authorName, last_post_at AS last,
              (SELECT COUNT(*) FROM posts WHERE topic_id = topics.id) - 1 AS replies
       FROM topics JOIN users ON users.id = author_id
       WHERE board_id = ? AND removed = 0
       ORDER BY last_post_at DESC LIMIT ? OFFSET ?`,
    )
    .all(boardId, PAGE_SIZE, (page - 1) * PAGE_SIZE) as (Omit<TopicSummary, "lastPost"> & { last: string })[]

  return {
    topics: rows.map(({ last, ...topic }): TopicSummary => ({ ...topic, lastPost: ago(last) })),
    pages: pagesFor(count("SELECT COUNT(*) AS total FROM topics WHERE board_id = ? AND removed = 0", boardId)),
  }
}

export function getTopic(id: string, page: number, viewerId: string | null) {
  const topic = getDatabase()
    .prepare("SELECT id, title, board_id AS boardId FROM topics WHERE id = ? AND removed = 0")
    .get(id) as { id: string; title: string; boardId: string } | undefined
  if (!topic) return null

  const rows = getDatabase()
    .prepare(
      `SELECT posts.id, body, removed, posts.created_at AS created, author_id AS authorId, name, role,
              trust_score AS trustScore, completed_projects AS jobsDone, users.created_at AS joined,
              (SELECT COUNT(*) FROM posts AS own WHERE own.author_id = users.id AND own.removed = 0) AS posts,
              (SELECT COUNT(*) FROM thanks WHERE post_id = posts.id) AS thanks,
              EXISTS (SELECT 1 FROM thanks WHERE post_id = posts.id AND user_id = ?) AS thankedByYou
       FROM posts JOIN users ON users.id = author_id
       WHERE topic_id = ? ORDER BY posts.created_at, posts.rowid LIMIT ? OFFSET ?`,
    )
    .all(viewerId ?? "", id, PAGE_SIZE, (page - 1) * PAGE_SIZE) as any[]

  return {
    ...topic,
    pages: pagesFor(count("SELECT COUNT(*) AS total FROM posts WHERE topic_id = ?", id)),
    posts: rows.map((row): ForumPost => ({
      id: row.id,
      body: row.removed ? null : row.body,
      posted: ago(row.created),
      thanks: row.thanks,
      thankedByYou: row.thankedByYou === 1,
      yours: row.authorId === viewerId,
      scamCheck: analyzeContentForScam(row.removed ? "" : row.body),
      author: {
        name: row.name,
        role: row.role,
        trustScore: row.trustScore,
        jobsDone: row.jobsDone,
        posts: row.posts,
        joined: new Date(row.joined).toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
      },
    })),
  }
}

function addPost(topicId: string, author: SessionUser, body: string, title: string) {
  const id = createId("post")
  getDatabase()
    .prepare("INSERT INTO posts (id, topic_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, topicId, author.id, body, nowIso())

  const scamCheck = analyzeContentForScam(`${title}\n${body}`)
  reportSeriousRisk(scamCheck, author, `Forum post in "${title}"`, { kind: "post", id })
  return isSeriousRisk(scamCheck.level)
}

export function createTopic(input: { boardId: BoardId; author: SessionUser; title: string; body: string }) {
  limitRate(`topic:${input.author.id}`, 10, 60)

  return inTransaction(() => {
    const id = createId("topic")
    const now = nowIso()
    getDatabase()
      .prepare(
        "INSERT INTO topics (id, board_id, author_id, title, created_at, last_post_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(id, input.boardId, input.author.id, input.title, now, now)

    return { id, flagged: addPost(id, input.author, input.body, input.title) }
  })
}

export function replyToTopic(input: { topicId: string; author: SessionUser; body: string }) {
  limitRate(`reply:${input.author.id}`, 40, 60)

  return inTransaction(() => {
    const topic = getTopic(input.topicId, 1, null)
    ensure(topic, "not_found", "That topic was not found.")

    const flagged = addPost(topic.id, input.author, input.body, topic.title)
    getDatabase().prepare("UPDATE topics SET last_post_at = ? WHERE id = ?").run(nowIso(), topic.id)

    return { flagged, page: pagesFor(count("SELECT COUNT(*) AS total FROM posts WHERE topic_id = ?", topic.id)) }
  })
}

/**
 * Thanks raise a worker's trust, so they must be hard to fake. Only the first one from each
 * member counts, and only if that member has finished paid work here.
 */
export function thankPost(input: { postId: string; userId: string }) {
  return inTransaction(() => {
    const database = getDatabase()
    const post = database
      .prepare(
        `SELECT posts.author_id AS authorId, role, topics.title FROM posts
         JOIN users ON users.id = posts.author_id JOIN topics ON topics.id = topic_id
         WHERE posts.id = ? AND posts.removed = 0 AND topics.removed = 0`,
      )
      .get(input.postId) as { authorId: string; role: UserRole; title: string } | undefined
    ensure(post, "not_found", "That post was not found.")
    ensure(post.authorId !== input.userId, "rejected", "You cannot thank yourself.")

    const thankedBefore = count(
      `SELECT COUNT(*) AS total FROM thanks JOIN posts ON posts.id = post_id
       WHERE user_id = ? AND author_id = ?`,
      input.userId,
      post.authorId,
    )
    const finishedJobs = count(
      "SELECT COUNT(*) AS total FROM hires WHERE status = 'completed' AND ? IN (employer_id, freelancer_id)",
      input.userId,
    )
    const { changes } = database
      .prepare("INSERT OR IGNORE INTO thanks (post_id, user_id) VALUES (?, ?)")
      .run(input.postId, input.userId)
    ensure(changes === 1, "conflict", "You already thanked them for this.")

    if (post.role === "freelancer" && thankedBefore === 0 && finishedJobs > 0) {
      recordFreelancerOutcome(post.authorId, {
        event: "FORUM_THANKS",
        note: `Thanked for a post in ${post.title}`,
        thanked: true,
      })
    }

    return { thanked: true }
  })
}

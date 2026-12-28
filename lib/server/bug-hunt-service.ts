import { analyzeContentForScam } from "@/lib/ai/scamDetector"
import {
  ANSWER_DAYS,
  APPEAL_DAYS,
  MAX_NOT_REAL,
  MAX_WAITING,
  SEVERITIES,
  type FindingStatus,
  type RejectReason,
  type Severity,
} from "@/lib/domain/bug-hunts"
import { ensure } from "@/lib/domain/errors"
import { formatMoney, ngwee, type Ngwee } from "@/lib/money"
import { createId, getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import {
  addActivityLog,
  creditWallet,
  getEmployerById,
  listCustomerRatings,
  tryDebitWallet,
} from "@/lib/server/marketplace-repository"
import { recordFreelancerOutcome, reportSeriousRisk } from "@/lib/server/marketplace-service"
import { isSuspended } from "@/lib/server/suspensions"
import type { ScamResult } from "@/lib/types"

export interface BugHunt {
  id: string
  ownerId: string
  company: string
  title: string
  scope: string
  outOfScope: string
  low: Ngwee
  medium: Ngwee
  high: Ngwee
  pot: Ngwee
  /** Closing: no new reports, and what older ones may still earn is set aside. */
  status: "open" | "closing" | "closed" | "removed"
}

export interface ListedHunt extends BugHunt {
  /** What a new report could still be paid from. */
  free: Ngwee
  customerRating: number
  scamCheck: ScamResult
}

export interface Finding {
  id: string
  huntId: string
  huntTitle: string
  company: string
  finderId: string
  finderName: string
  title: string
  /** What the finder called it, until the level is final. */
  severity: Severity
  /** The reward for that level. */
  claimed: Ngwee
  steps: string
  expected: string
  actual: string
  proof: string
  status: FindingStatus
  rejectReason: RejectReason | null
  reply: string | null
  paid: Ngwee
  createdAt: string
  decidedAt: string | null
}

const HUNT = `
  SELECT bug_hunts.id, owner_id AS ownerId, users.company, title, scope, out_of_scope AS outOfScope,
         low_ngwee AS low, medium_ngwee AS medium, high_ngwee AS high, pot_ngwee AS pot, status
  FROM bug_hunts JOIN users ON users.id = owner_id
`

const FINDING = `
  SELECT findings.id, hunt_id AS huntId, bug_hunts.title AS huntTitle, owners.company, finder_id AS finderId,
         finders.name AS finderName, findings.title, severity,
         CASE severity WHEN 'low' THEN low_ngwee WHEN 'medium' THEN medium_ngwee ELSE high_ngwee END AS claimed, steps, expected, actual, proof,
         findings.status, reject_reason AS rejectReason, reply, paid_ngwee AS paid,
         findings.created_at AS createdAt, decided_at AS decidedAt
  FROM findings
  JOIN bug_hunts ON bug_hunts.id = hunt_id
  JOIN users AS owners ON owners.id = owner_id
  JOIN users AS finders ON finders.id = finder_id
`

const daysSince = (time: string) => (Date.now() - new Date(time).getTime()) / 86_400_000

/** Refused, or paid for a lower level than the finder reported. */
const canObject = (finding: Finding) =>
  (finding.status === "rejected" || (finding.status === "accepted" && finding.paid < finding.claimed)) &&
  daysSince(finding.decidedAt!) < APPEAL_DAYS

/** What this report could still earn, which must stay in the pot. */
const stillOwed = (finding: Finding) =>
  finding.status === "waiting" || finding.status === "appealed" || canObject(finding)
    ? finding.claimed - finding.paid
    : 0

export const canAskAdmin = (finding: Finding) =>
  canObject(finding) ||
  (finding.status === "waiting" && daysSince(finding.createdAt) >= ANSWER_DAYS)

const findingsWhere = (condition: string, ...values: string[]) =>
  getDatabase()
    .prepare(`${FINDING} WHERE ${condition} ORDER BY findings.created_at DESC`)
    .all(...values) as unknown as Finding[]

function requireHunt(id: string) {
  const hunt = getDatabase().prepare(`${HUNT} WHERE bug_hunts.id = ?`).get(id) as BugHunt | undefined
  ensure(hunt, "not_found", "That bug hunt was not found.")
  return hunt
}

function requireFinding(id: string) {
  const [finding] = findingsWhere("findings.id = ?", id)
  ensure(finding, "not_found", "That report was not found.")
  return finding
}

function freeMoney(hunt: BugHunt, except?: string) {
  const promised = findingsWhere("hunt_id = ?", hunt.id)
    .filter((finding) => finding.id !== except)
    .reduce((sum, finding) => sum + stillOwed(finding), 0)

  return ngwee(hunt.pot - promised)
}

const scanHunt = (hunt: Pick<BugHunt, "title" | "scope" | "outOfScope">) =>
  analyzeContentForScam(`${hunt.title}\n${hunt.scope}\n${hunt.outOfScope}`)

export function openHunt(
  input: Pick<BugHunt, "ownerId" | "title" | "scope" | "outOfScope" | "low" | "medium" | "high" | "pot">,
) {
  return inTransaction(() => {
    const owner = getEmployerById(input.ownerId)
    ensure(owner, "not_found", "Employer profile was not found.")
    ensure(
      tryDebitWallet(owner.id, input.pot),
      "rejected",
      `You need ${formatMoney(input.pot)} in your wallet to fill the pot.`,
    )

    const id = createId("hunt")
    getDatabase()
      .prepare(
        `INSERT INTO bug_hunts (id, owner_id, title, scope, out_of_scope, low_ngwee, medium_ngwee,
                                high_ngwee, pot_ngwee, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
      )
      .run(id, owner.id, input.title, input.scope, input.outOfScope, input.low, input.medium, input.high, input.pot, nowIso())

    const scamCheck = scanHunt(input)
    reportSeriousRisk(scamCheck, { id: owner.id, name: owner.company }, `Bug hunt "${input.title}"`, { kind: "hunt", id })
    addActivityLog(owner.id, "Opened a bug hunt", `${formatMoney(input.pot)} is held for ${input.title}`, "ESCROW")

    return { id }
  })
}

export function submitFinding(
  input: Pick<Finding, "huntId" | "finderId" | "title" | "severity" | "steps" | "expected" | "actual" | "proof">,
) {
  return inTransaction(() => {
    const hunt = requireHunt(input.huntId)
    ensure(hunt.status === "open" && !isSuspended(hunt.ownerId), "conflict", "This bug hunt is closed.")

    const own = findingsWhere("hunt_id = ? AND finder_id = ?", hunt.id, input.finderId)
    ensure(
      own.filter((finding) => finding.rejectReason === "not-real" && finding.status !== "accepted").length < MAX_NOT_REAL,
      "forbidden",
      "Your earlier reports here did not hold up, so you cannot send more to this one.",
    )
    ensure(
      own.filter((finding) => finding.status === "waiting").length < MAX_WAITING,
      "conflict",
      `You have ${MAX_WAITING} reports waiting here. Wait for an answer first.`,
    )
    ensure(
      freeMoney(hunt) >= hunt[input.severity],
      "conflict",
      "The rest of the pot is promised to other reports. Try again later.",
    )

    const id = createId("finding")
    getDatabase()
      .prepare(
        `INSERT INTO findings (id, hunt_id, finder_id, title, severity, steps, expected, actual, proof, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?)`,
      )
      .run(id, hunt.id, input.finderId, input.title, input.severity, input.steps, input.expected, input.actual, input.proof, nowIso())
    addActivityLog(hunt.ownerId, "New problem report", `${input.title}, for ${hunt.title}`, "DELIVERY")

    return { id }
  })
}

function settle(finding: Finding, change: { status: FindingStatus; severity?: Severity; reason?: RejectReason; reply?: string; paid?: Ngwee }) {
  const { changes } = getDatabase()
    .prepare(
      `UPDATE findings SET status = ?, severity = ?, reject_reason = COALESCE(?, reject_reason),
              reply = COALESCE(?, reply), paid_ngwee = ?, decided_at = ?
       WHERE id = ? AND status = ?`,
    )
    .run(
      change.status,
      change.severity ?? finding.severity,
      change.reason ?? null,
      change.reply ?? null,
      change.paid ?? finding.paid,
      nowIso(),
      finding.id,
      finding.status,
    )
  ensure(changes === 1, "conflict", "This report was already answered.")
}

/** An admin's level is final. An owner's lower level can still be taken to an admin. */
function pay(finding: Finding, severity: Severity, byAdmin: boolean) {
  const hunt = requireHunt(finding.huntId)
  const amount = ngwee(Math.max(0, hunt[severity] - finding.paid))
  const lowered = hunt[severity] < finding.claimed
  ensure(
    freeMoney(hunt, finding.id) >= amount,
    "rejected",
    "The rest of the pot is promised to other reports. Answer those first, or choose a lower level.",
  )

  settle(finding, {
    status: "accepted",
    severity: byAdmin ? levelPaid(hunt, ngwee(finding.paid + amount), severity) : lowered ? finding.severity : severity,
    reply: byAdmin
      ? "An admin checked this and decided the level."
      : lowered
        ? `Paid as a ${severity} problem, not ${finding.severity}.`
        : undefined,
    paid: ngwee(finding.paid + amount),
  })
  if (amount === 0) return
  getDatabase().prepare("UPDATE bug_hunts SET pot_ngwee = pot_ngwee - ? WHERE id = ?").run(amount, hunt.id)
  creditWallet(finding.finderId, amount)
  recordFreelancerOutcome(finding.finderId, {
    event: "FINDING_PAID",
    note: `Found a ${severity} problem in ${hunt.title}`,
    earned: amount,
    topUp: finding.paid > 0,
  })
  addActivityLog(finding.finderId, "Problem report paid", `${formatMoney(amount)} for ${finding.title}`, "ESCROW")
}

const levelPaid = (hunt: BugHunt, paid: Ngwee, otherwise: Severity) =>
  SEVERITIES.find((level) => hunt[level] === paid) ?? otherwise

/** After closing, money that nobody can earn any more goes back to the owner. */
function returnFreeMoney(huntId: string) {
  const hunt = requireHunt(huntId)
  if (hunt.status === "open") return ngwee(0)

  const free = freeMoney(hunt)
  if (free > 0) {
    getDatabase().prepare("UPDATE bug_hunts SET pot_ngwee = pot_ngwee - ? WHERE id = ?").run(free, hunt.id)
    creditWallet(hunt.ownerId, free)
  }
  if (hunt.status === "closing" && free === hunt.pot) {
    getDatabase().prepare("UPDATE bug_hunts SET status = 'closed' WHERE id = ?").run(hunt.id)
  }
  return free
}

export type FindingDecision =
  | { accept: true; severity: Severity }
  | { accept: false; reason: RejectReason; reply: string }

export function decideFinding(input: { findingId: string; ownerId: string; decision: FindingDecision }) {
  return inTransaction(() => {
    const finding = requireFinding(input.findingId)
    ensure(requireHunt(finding.huntId).ownerId === input.ownerId, "forbidden", "This is not your bug hunt.")
    ensure(finding.status === "waiting", "conflict", "This report was already answered.")

    if (input.decision.accept) {
      pay(finding, input.decision.severity, false)
    } else {
      settle(finding, { status: "rejected", reason: input.decision.reason, reply: input.decision.reply })
    }
    returnFreeMoney(finding.huntId)
    return { accepted: input.decision.accept }
  })
}

export function askAdminAboutFinding(input: { findingId: string; finderId: string }) {
  return inTransaction(() => {
    const finding = requireFinding(input.findingId)
    ensure(finding.finderId === input.finderId, "forbidden", "This is not your report.")
    ensure(canAskAdmin(finding), "conflict", "An admin cannot be asked about this report now.")
    settle(finding, { status: "appealed" })
    return { asked: true }
  })
}

export function settleAppeal(input: { findingId: string; decision: FindingDecision }) {
  return inTransaction(() => {
    const finding = requireFinding(input.findingId)
    ensure(finding.status === "appealed", "conflict", "This report is not waiting for an admin.")

    if (input.decision.accept) {
      pay(finding, input.decision.severity, true)
    } else if (finding.paid > 0) {
      // They keep what the owner paid, and that level is now final.
      const severity = levelPaid(requireHunt(finding.huntId), finding.paid, finding.severity)
      settle(finding, { status: "accepted", severity, reply: input.decision.reply })
    } else {
      settle(finding, { status: "refused", reason: input.decision.reason, reply: input.decision.reply })
    }
    returnFreeMoney(finding.huntId)
    return { accepted: input.decision.accept }
  })
}

/**
 * Stops new reports at once and returns the money nobody has a claim on. The rest
 * follows when a report is settled, or when the owner takes it back after the time to object. Call it inside a transaction.
 */
export function endHunt(huntId: string, status: "closing" | "removed") {
  const hunt = requireHunt(huntId)
  ensure(hunt.status === "open" || (hunt.status === "closing" && status === "removed"), "conflict", "This bug hunt is already closed.")
  getDatabase().prepare("UPDATE bug_hunts SET status = ? WHERE id = ?").run(status, hunt.id)
  return { returned: returnFreeMoney(hunt.id) }
}

export function closeHunt(input: { huntId: string; ownerId: string }) {
  return inTransaction(() => {
    const hunt = requireHunt(input.huntId)
    ensure(hunt.ownerId === input.ownerId, "forbidden", "This is not your bug hunt.")
    if (hunt.status === "open") return endHunt(hunt.id, "closing")

    // The time to object to a refusal can run out after closing, which frees more of the pot.
    const returned = returnFreeMoney(hunt.id)
    ensure(returned > 0, "conflict", "There is nothing to take back yet.")
    return { returned }
  })
}

function toListed(hunts: BugHunt[]): ListedHunt[] {
  const ratings = listCustomerRatings()
  return hunts.map((hunt) => ({
    ...hunt,
    free: freeMoney(hunt),
    customerRating: ratings.get(hunt.ownerId) ?? 0,
    scamCheck: scanHunt(hunt),
  }))
}

export function listOpenHunts() {
  const rows = getDatabase()
    .prepare(
      `${HUNT} WHERE status = 'open' AND owner_id NOT IN (SELECT user_id FROM suspensions)
       ORDER BY pot_ngwee DESC LIMIT 100`,
    )
    .all() as unknown as BugHunt[]
  return toListed(rows)
}

export function listOwnHunts(ownerId: string) {
  const rows = getDatabase()
    .prepare(`${HUNT} WHERE owner_id = ? ORDER BY bug_hunts.created_at DESC`)
    .all(ownerId) as unknown as BugHunt[]
  return toListed(rows)
}

const withAppeal = (finding: Finding) => ({ ...finding, canAskAdmin: canAskAdmin(finding) })
export type FindingView = ReturnType<typeof withAppeal>

/** Reports stay between the finder and the owner. An admin sees one only when asked to decide. */
export const listFindingsForOwner = (ownerId: string) => findingsWhere("owner_id = ?", ownerId).map(withAppeal)
export const listFindingsByFinder = (finderId: string) => findingsWhere("finder_id = ?", finderId).map(withAppeal)
export const listAppeals = () => findingsWhere("findings.status = 'appealed'").map(withAppeal)

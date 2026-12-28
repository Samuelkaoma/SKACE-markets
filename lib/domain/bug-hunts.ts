export const SEVERITIES = ["low", "medium", "high"] as const
export type Severity = (typeof SEVERITIES)[number]

export const REJECT_REASONS = ["not-real", "duplicate", "out-of-scope"] as const
export type RejectReason = (typeof REJECT_REASONS)[number]

export const REJECT_LABEL: Record<RejectReason, string> = {
  "not-real": "I followed the steps and it does not happen",
  duplicate: "Someone else reported it first",
  "out-of-scope": "It is outside what was asked for",
}

export type FindingStatus = "waiting" | "accepted" | "rejected" | "appealed" | "refused"

/** How long a finder has to ask an admin about a refusal. The reward stays in the pot until then. */
export const APPEAL_DAYS = 3
/** After this long without an answer, the finder can go to an admin. */
export const ANSWER_DAYS = 7
export const MAX_WAITING = 3
/** Made-up reports waste the owner's time, so this many ends a finder's part in the hunt. */
export const MAX_NOT_REAL = 2

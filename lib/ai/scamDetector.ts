import type { RiskLevel, ScamResult } from "@/lib/types"

const TRIGGER_GROUPS = [
  {
    weight: 25,
    phrases: ["whatsapp", "whats app", "telegram", "dm me", "private message", "outside the platform"],
  },
  {
    weight: 35,
    phrases: [
      "payment before",
      "upfront fee",
      "up front fee",
      "registration fee",
      "security deposit",
      "easy money",
      "guaranteed returns",
    ],
  },
  {
    weight: 35,
    phrases: ["verify with code", "send otp", "send the otp", "bank login", "mobile money pin", "pay first"],
  },
  { weight: 15, phrases: ["guaranteed income", "risk free"] },
]

const PRESSURE_WORDS = ["urgent", "immediately"]
const PRESSURE_WEIGHT = 10

const PHRASES = TRIGGER_GROUPS.flatMap((group) => group.phrases)
const REFUSALS = "never|not|dont|doesnt|wont"
const VERBS = "ask|asks|charge|charges|request|require|take|pay|send|share|use|move"
const FILLER = "you|your|us|anyone|workers|applicants|for|to|on|a|an|any|the|or|and"

/**
 * "We never charge a registration fee or security deposit" and "no upfront fees".
 * Only listed words may follow the refusal, so "never late, send a security deposit" still counts.
 */
const REFUSED_PHRASES = new RegExp(
  `\\b(?:(?:${REFUSALS})(?: ever)?(?: (?:${VERBS}))?|no|without)(?: (?:(?:${PHRASES.join("|")})s?|${FILLER})\\b)+`,
  "g",
)

function withoutRefusals(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff'\u2019]/g, "")
    .replace(/[^\p{L}\p{N}.,;:!?\n]+/gu, " ")
    .replace(REFUSED_PHRASES, " ")
}

/** Lower case, with punctuation turned into spaces, so "Up-front   FEE!" still matches. */
function normalize(text: string) {
  return ` ${withoutRefusals(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `
}

/** Matches whole words, so "admin" does not contain "dm in". Allows a plural. */
function mentions(normalizedText: string, phrase: string) {
  return normalizedText.includes(` ${phrase} `) || normalizedText.includes(` ${phrase}s `)
}

function levelFor(score: number): RiskLevel {
  if (score >= 75) return "critical"
  if (score >= 55) return "high"
  if (score >= 25) return "medium"
  return "low"
}

const ACTIONS: Record<"serious" | "medium" | "low", string[]> = {
  serious: [
    "Keep all communication and payments on-platform.",
    "Do not share verification codes or move to private channels.",
    "Require escrow or verified payment before delivery.",
  ],
  medium: [
    "Ask follow-up questions and request verified identity.",
    "Use escrow before sharing final work.",
  ],
  low: ["No major scam markers found. Continue with standard due diligence."],
}

/** Serious content is sent to the admin and kept off public pages. */
export function isSeriousRisk(level: RiskLevel) {
  return level === "high" || level === "critical"
}

export function analyzeContentForScam(text: string): ScamResult {
  const normalizedText = normalize(text)
  const flaggedPhrases: string[] = []
  let score = 0

  for (const { weight, phrases } of TRIGGER_GROUPS) {
    for (const phrase of phrases) {
      if (mentions(normalizedText, phrase)) {
        score += weight
        flaggedPhrases.push(phrase)
      }
    }
  }

  // Pressure is normal in job ads. It only counts next to another warning sign.
  if (score > 0 && PRESSURE_WORDS.some((word) => mentions(normalizedText, word))) {
    score += PRESSURE_WEIGHT
  }

  const boundedScore = Math.min(score, 100)
  const level = levelFor(boundedScore)

  return {
    score: boundedScore,
    level,
    reason:
      level === "low"
        ? "No significant scam patterns were detected."
        : `Uses wording often seen in scams: ${flaggedPhrases.join(", ")}.`,
    flaggedPhrases,
    recommendedActions: ACTIONS[isSeriousRisk(level) ? "serious" : level === "medium" ? "medium" : "low"],
  }
}

/** Knowing WhatsApp Business is a skill. It is only a warning sign in the text of the post. */
const isMessagingTool = (value: string) => /^whats ?app( business)?( api)?$/i.test(value.trim())

/** Every field a job poster can type freely. */
export function scanJob(job: {
  title: string
  description: string
  location: string
  tags: string[]
  certifications: string[]
  tools: string[]
}) {
  return analyzeContentForScam(
    [
      job.title,
      job.description,
      job.location,
      ...[...job.tags, ...job.certifications, ...job.tools].filter((item) => !isMessagingTool(item)),
    ].join("\n"),
  )
}

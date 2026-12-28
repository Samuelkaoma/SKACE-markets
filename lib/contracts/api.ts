import { z } from "zod"
import { REJECT_REASONS, SEVERITIES } from "@/lib/domain/bug-hunts"
import { BOARD_IDS } from "@/lib/domain/boards"
import { PLACE_IDS } from "@/lib/matching/places"
import { QUICK_TASK_MAX_KWACHA, SERVICE_IDS } from "@/lib/matching/services"
import { isWholeNgwee, kwacha } from "@/lib/money"
import {
  JOB_CATEGORIES,
  POST_KINDS,
  RATE_TYPES,
  WORK_MODES,
} from "@/lib/types"

export interface ApiErrorPayload {
  code: string
  message: string
  fieldErrors?: Record<string, string[]>
}

export interface ApiSuccessPayload<T> {
  success: true
  data: T
}

export interface ApiFailurePayload {
  success: false
  error: ApiErrorPayload
}

/** Clients send kwacha. Everything past this point works in ngwee. */
function kwachaAmount(max: number, { allowZero = false } = {}) {
  const amount = z.number().max(max)

  return (allowZero ? amount.min(0) : amount.positive())
    .refine(isWholeNgwee, "Use at most two decimal places.")
    .transform(kwacha)
}

export const ScamCheckRequestSchema = z.object({
  content: z.string().trim().min(8, "Provide more context to assess risk.").max(4000),
})

export const TrustMetricsSchema = z.object({
  completionRate: z.number().min(0).max(1),
  peerReviewAvg: z.number().min(0).max(5),
  forumActivity: z.number().int().min(0).max(500),
  responseTimeMin: z.number().min(0).max(10080),
  reportCount: z.number().int().min(0).max(50),
})

export const EscrowRequestSchema = z.object({
  amount: kwachaAmount(500_000),
  balance: kwachaAmount(1_000_000, { allowZero: true }),
})

export const ActivityLogSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  action: z.enum(["JOB_POST", "LOGIN", "MESSAGE"]),
  timestamp: z.number().int().positive(),
})

export const AnomalyRequestSchema = z.object({
  logs: z.array(ActivityLogSchema).max(250).default([]),
})

export const DemoLoginSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  demoCode: z.string().trim().min(4).max(32),
})

const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."))
const newPassword = z.string().min(10, "Use at least 10 characters.").max(128)
const personName = z.string().trim().min(2).max(60)

export const SignInSchema = z.object({ email, password: z.string().min(1).max(128) })

/** The same rules as signing in, so the first admin can always get in. */
export const FirstAdminSchema = z.object({
  SKACE_ADMIN_EMAIL: email,
  SKACE_ADMIN_PASSWORD: z.string().min(14, "Use at least 14 characters.").max(128),
})

export const SignUpSchema = z
  .object({
    role: z.enum(["freelancer", "employer"]),
    name: personName,
    company: z.string().trim().max(80).default(""),
    email,
    password: newPassword,
    areaId: z.enum(PLACE_IDS),
  })
  .refine(({ password, email }) => password.toLowerCase() !== email, {
    message: "Do not use your email as your password.",
    path: ["password"],
  })

export const RecoveryCodeSchema = z.object({ password: z.string().min(1).max(128) })

export const PasswordRecoverySchema = z.object({
  email,
  code: z.string().trim().min(1).max(64),
  password: newPassword,
})

export const PasswordChangeSchema = z.object({
  current: z.string().min(1).max(128),
  next: newPassword,
})

export const ProfileSchema = z.object({
  name: personName,
  headline: z.string().trim().max(80).default(""),
  bio: z.string().trim().max(600).default(""),
  skills: z.array(z.string().trim().min(2).max(40)).max(12).default([]),
  company: z.string().trim().max(80).default(""),
})

export const JobCreateSchema = z.object({
  title: z.string().trim().min(8).max(120),
  category: z.enum(JOB_CATEGORIES),
  tags: z.array(z.string().trim().min(2).max(40)).min(1).max(8),
  location: z.string().trim().min(2).max(80),
  workMode: z.enum(WORK_MODES),
  rateType: z.enum(RATE_TYPES),
  budgetMin: kwachaAmount(1_000_000),
  budgetMax: kwachaAmount(1_000_000),
  currency: z.literal("ZMW").default("ZMW"),
  description: z.string().trim().min(24).max(3000),
  shiftHours: z.number().positive().max(24).nullable().default(null),
  requiresTransport: z.boolean().default(false),
  requiresEquipment: z.boolean().default(false),
  certifications: z.array(z.string().trim().min(2).max(60)).max(8).default([]),
  tools: z.array(z.string().trim().min(2).max(60)).max(8).default([]),
  experienceLevel: z.enum(["entry", "mid", "senior"]).default("mid"),
}).refine((value) => value.budgetMax >= value.budgetMin, {
  message: "Maximum budget must be greater than or equal to minimum budget.",
  path: ["budgetMax"],
})

export const WorkSettingsSchema = z.object({
  areaId: z.enum(PLACE_IDS),
  travelKm: z.number().int().min(0).max(100),
  available: z.boolean(),
  services: z.array(z.enum(SERVICE_IDS)).min(1, "Choose at least one service.").max(8),
})

export const NearbyWorkersQuerySchema = z.object({
  serviceId: z.enum(SERVICE_IDS),
  areaId: z.enum(PLACE_IDS).nullable().default(null),
})

export const QuickTaskCreateSchema = z.object({
  title: z.string().trim().min(8).max(80),
  description: z.string().trim().min(16).max(1000),
  serviceId: z.enum(SERVICE_IDS),
  areaId: z.enum(PLACE_IDS).nullable(),
  directions: z.string().trim().min(8).max(300),
  price: kwachaAmount(QUICK_TASK_MAX_KWACHA),
  offeredTo: z.string().trim().min(1).max(64).nullable().default(null),
})

export const QuickTaskActionSchema = z.object({
  taskId: z.string().trim().min(1).max(64),
})

const id = z.string().trim().min(1).max(64)

export const OfferCreateSchema = z.object({
  serviceId: z.enum(SERVICE_IDS),
  title: z.string().trim().min(8).max(80),
  description: z.string().trim().min(30).max(1500),
  price: kwachaAmount(100_000),
  deliveryDays: z.number().int().min(1).max(90),
})

export const OfferStatusSchema = z.object({ offerId: id, active: z.boolean() })

export const OfferOrderSchema = z.object({
  offerId: id,
  /** What the customer saw, so a price change cannot surprise them. */
  price: kwachaAmount(100_000),
  brief: z.string().trim().min(16).max(1500),
  directions: z.string().trim().min(8).max(300),
  areaId: z.enum(PLACE_IDS).nullable().default(null),
})

const forumText = z.string().trim().min(2).max(5000)

export const TopicCreateSchema = z.object({
  boardId: z.enum(BOARD_IDS),
  title: z.string().trim().min(8).max(120),
  body: forumText.min(16),
})

export const ReplyCreateSchema = z.object({ topicId: id, body: forumText })
export const ThanksSchema = z.object({ postId: id })

export const HuntCreateSchema = z
  .object({
    title: z.string().trim().min(8).max(100),
    scope: z.string().trim().min(30).max(3000),
    outOfScope: z.string().trim().min(4).max(2000),
    low: kwachaAmount(100_000),
    medium: kwachaAmount(100_000),
    high: kwachaAmount(100_000),
    pot: kwachaAmount(1_000_000),
    allowed: z.literal(true, "Confirm that you may let others test this."),
  })
  .refine(({ low, medium, high }) => low <= medium && medium <= high, {
    message: "A worse problem cannot pay less.",
    path: ["high"],
  })
  .refine(({ pot, high }) => pot >= high, {
    message: "The pot must cover at least one serious problem.",
    path: ["pot"],
  })

export const HuntActionSchema = z.object({ huntId: id })

export const FindingCreateSchema = z.object({
  huntId: id,
  title: z.string().trim().min(8).max(120),
  severity: z.enum(SEVERITIES),
  steps: z.string().trim().min(40, "Write out each step, so someone else can repeat it.").max(5000),
  expected: z.string().trim().min(10).max(1000),
  actual: z.string().trim().min(10).max(1000),
  proof: z.string().trim().min(20, "Paste real output or a link to a recording.").max(5000),
})

export const FindingDecisionSchema = z.discriminatedUnion("accept", [
  z.object({ findingId: id, accept: z.literal(true), severity: z.enum(SEVERITIES) }),
  z.object({
    findingId: id,
    accept: z.literal(false),
    reason: z.enum(REJECT_REASONS),
    reply: z.string().trim().min(16).max(1000),
  }),
])

export const FindingActionSchema = z.object({ findingId: id })

export const ReportSchema = z.object({
  kind: z.enum(POST_KINDS),
  id,
  reason: z.string().trim().min(10).max(500),
})

const adminReason = z.string().trim().min(8).max(500)

export const ModerationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("dismiss-flag"), id, reason: adminReason }),
  z.object({ action: z.literal("take-down"), kind: z.enum(POST_KINDS), id, reason: adminReason }),
  z.object({ action: z.literal("suspend"), id, reason: adminReason }),
  z.object({ action: z.literal("restore"), id, reason: adminReason }),
])

export const ApplicationCreateSchema = z.object({
  jobId: z.string().trim().min(1).max(64),
  coverLetter: z.string().trim().min(20).max(2000),
  proposedRate: kwachaAmount(1_000_000),
  estimatedDays: z.number().int().positive().max(365),
})

export const HireCreateSchema = z.object({
  applicationId: z.string().trim().min(1).max(64),
  agreedAmount: kwachaAmount(1_000_000),
  scopeSummary: z.string().trim().min(16).max(1000),
})

export const HireActionSchema = z.object({
  hireId: z.string().trim().min(1).max(64),
})

export const HireSubmitSchema = z.object({
  hireId: z.string().trim().min(1).max(64),
  completionSummary: z.string().trim().min(16).max(2000),
})

export const DisputeCreateSchema = z.object({
  hireId: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(16).max(2000),
})

export const DisputeResolveSchema = z.object({
  disputeId: z.string().trim().min(1).max(64),
  action: z.enum(["release", "refund"]),
  resolution: z.string().trim().min(12).max(2000),
})

export const ReviewsQuerySchema = z.object({
  userId: z.string().trim().min(1).max(64),
})

export const ReviewCreateSchema = z.object({
  hireId: z.string().trim().min(1).max(64),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(12).max(1000),
})

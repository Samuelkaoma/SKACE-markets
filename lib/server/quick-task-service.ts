import { analyzeContentForScam } from "@/lib/ai/scamDetector"
import { ensure } from "@/lib/domain/errors"
import {
  closestFirst,
  matchWorker,
  type WorkNeeded,
  type WorkSettings,
} from "@/lib/matching/nearest"
import { getPlace, withinKm, type PlaceId } from "@/lib/matching/places"
import { getService, type ServiceId } from "@/lib/matching/services"
import { formatMoney, sumMoney, type Ngwee } from "@/lib/money"
import { inTransaction } from "@/lib/server/database"
import {
  addActivityLog,
  createJob,
  getEmployerById,
  getFreelancerById,
  getJobById,
  getWalletSnapshot,
  listCustomerRatings,
  listFreelancers,
  listJobs,
  updateJobStatus,
} from "@/lib/server/marketplace-repository"
import { reportSeriousRisk, startPaidWork } from "@/lib/server/marketplace-service"
import {
  createQuickTask,
  getWorkSettings,
  listBusyWorkerIds,
  listQuickTasks,
  listWorkSettings,
  saveWorkSettings,
  sumOpenQuickTasks,
} from "@/lib/server/quick-task-repository"
import { isSuspended } from "@/lib/server/suspensions"
import type { ScamResult } from "@/lib/types"

export interface NearbyWorker {
  id: string
  name: string
  headline: string
  trustScore: number
  rating: number
  jobsDone: number
  /** Null when the work is online. */
  withinKm: number | null
}

/** What a worker sees before accepting. It leaves out the directions on purpose. */
export interface NearbyTask {
  id: string
  title: string
  description: string
  customerId: string
  company: string
  customerRating: number
  service: string
  price: Ngwee
  distanceKm: number | null
  offeredToYou: boolean
  postedLabel: string
  scamCheck: ScamResult
}

export interface PostedQuickTask {
  id: string
  title: string
  service: string
  area: string | null
  price: Ngwee
  offeredToName: string | null
  postedLabel: string
  /** False when the wallet no longer covers it, so no worker can see it. */
  covered: boolean
}

export function updateWorkSettings(freelancerId: string, settings: WorkSettings) {
  ensure(getFreelancerById(freelancerId), "not_found", "Worker profile was not found.")
  saveWorkSettings(freelancerId, settings)
  return settings
}

/** Free workers who offer the service and travel that far, closest first. */
export function findNearbyWorkers(needed: WorkNeeded): NearbyWorker[] {
  const settings = listWorkSettings()
  const busy = listBusyWorkerIds()

  return listFreelancers()
    .flatMap((worker) => {
      const own = settings.get(worker.id)
      const free = own && !busy.has(worker.id) && !isSuspended(worker.id)
      const match = free ? matchWorker(own, needed) : null
      return match ? [{ ...worker, distanceKm: match.distanceKm }] : []
    })
    .sort(closestFirst)
    .map((worker) => ({
      id: worker.id,
      name: worker.name,
      headline: worker.headline,
      trustScore: worker.trustScore,
      rating: worker.averageReview,
      jobsDone: worker.completedProjects,
      withinKm: worker.distanceKm === null ? null : withinKm(worker.distanceKm),
    }))
}

export function postQuickTask(input: {
  employerId: string
  title: string
  description: string
  serviceId: ServiceId
  areaId: PlaceId | null
  directions: string
  price: Ngwee
  offeredTo: string | null
}) {
  return inTransaction(() => {
    const employer = getEmployerById(input.employerId)
    ensure(employer, "not_found", "Employer profile was not found.")

    const service = getService(input.serviceId)
    const areaId = service.online ? null : input.areaId
    ensure(service.online || areaId, "rejected", "Choose where the work is.")

    const promised = sumMoney([sumOpenQuickTasks(employer.id), input.price])
    ensure(
      getWalletSnapshot(employer.id).availableBalance >= promised,
      "rejected",
      `You need ${formatMoney(promised)} in your wallet to cover this and your other open quick tasks.`,
    )

    if (input.offeredTo) {
      ensure(
        findNearbyWorkers({ serviceId: service.id as ServiceId, areaId }).some(
          (worker) => worker.id === input.offeredTo,
        ),
        "conflict",
        "That worker is no longer free for this task. Choose someone else.",
      )
    }

    const job = createJob({
      employerId: employer.id,
      title: input.title,
      category: service.category,
      tags: [service.label],
      location: areaId ? getPlace(areaId).label : "Online",
      workMode: service.online ? "remote" : "onsite",
      rateType: "fixed",
      budgetMin: input.price,
      budgetMax: input.price,
      currency: "ZMW",
      description: input.description,
      shiftHours: null,
      requiresTransport: false,
      requiresEquipment: false,
      certifications: [],
      tools: [],
      experienceLevel: "entry",
    })
    ensure(job, "not_found", "Task could not be read back after saving.")
    createQuickTask({
      jobId: job.id,
      serviceId: input.serviceId,
      areaId,
      directions: input.directions,
      offeredTo: input.offeredTo,
    })

    const scamCheck = scanTask(input)
    reportSeriousRisk(
      scamCheck,
      { id: employer.id, name: employer.company },
      `Quick task "${input.title}"`,
      { kind: "job", id: job.id },
    )
    addActivityLog(employer.id, "Posted a quick task", input.title, "HIRING")

    return { id: job.id, scamCheck }
  })
}

const scanTask = (task: { title: string; description: string; directions: string }) =>
  analyzeContentForScam([task.title, task.description, task.directions].join("\n"))

/** Open tasks this worker could accept now, with risky ones last. */
export function listTasksNear(freelancerId: string): NearbyTask[] {
  const settings = getWorkSettings(freelancerId)
  if (!settings || listBusyWorkerIds().has(freelancerId)) return []

  const tasks = listQuickTasks()
  const ratings = listCustomerRatings()
  const riskOrder = (task: NearbyTask) => (task.scamCheck.level === "low" ? 0 : task.scamCheck.score)

  return listJobs()
    .flatMap((job): NearbyTask[] => {
      const task = tasks.get(job.id)
      if (!task || job.status !== "open") return []
      if (task.offeredTo && task.offeredTo !== freelancerId) return []
      if (job.applicantIds.includes(freelancerId)) return []

      const match = matchWorker(settings, task)
      // A customer who has since spent the money cannot pay, so the task is hidden.
      if (!match || getWalletSnapshot(job.employerId).availableBalance < job.budgetMax) return []

      return [
        {
          id: job.id,
          title: job.title,
          description: job.description,
          customerId: job.employerId,
          company: job.company,
          customerRating: ratings.get(job.employerId) ?? 0,
          service: getService(task.serviceId).label,
          price: job.budgetMax,
          distanceKm: match.distanceKm,
          offeredToYou: task.offeredTo === freelancerId,
          postedLabel: job.postedLabel,
          scamCheck: scanTask({ ...job, directions: task.directions }),
        },
      ]
    })
    .sort(
      (a, b) =>
        riskOrder(a) - riskOrder(b) ||
        Number(b.offeredToYou) - Number(a.offeredToYou) ||
        (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
    )
}

/** First to accept gets it. The money is held in the same step, so work never starts unpaid. */
export function acceptQuickTask(input: { taskId: string; freelancerId: string }) {
  return inTransaction(() => {
    const worker = getFreelancerById(input.freelancerId)
    const job = getJobById(input.taskId)
    const task = listQuickTasks().get(input.taskId)
    const settings = getWorkSettings(input.freelancerId)

    ensure(worker, "not_found", "Worker profile was not found.")
    ensure(job && task, "not_found", "Quick task was not found.")
    ensure(
      !task.offeredTo || task.offeredTo === worker.id,
      "forbidden",
      "This task was offered to someone else.",
    )
    ensure(job.status === "open", "conflict", "Someone else took this task, or it was cancelled.")
    ensure(
      !listBusyWorkerIds().has(worker.id),
      "conflict",
      "Send the work for your current quick task before you take another.",
    )
    ensure(
      settings && matchWorker(settings, task),
      "rejected",
      "This task does not fit your services, area or travel distance.",
    )
    ensure(!job.applicantIds.includes(worker.id), "conflict", "You already took this task once.")
    ensure(
      getWalletSnapshot(job.employerId).availableBalance >= job.budgetMax,
      "conflict",
      "The customer cannot cover this task right now.",
    )

    return { hireId: startPaidWork(job, worker.id, "Accepted this quick task.").id }
  })
}

export function cancelQuickTask(input: { taskId: string; employerId: string }) {
  return inTransaction(() => {
    const job = getJobById(input.taskId)
    ensure(job && listQuickTasks().has(input.taskId), "not_found", "Quick task was not found.")
    ensure(job.employerId === input.employerId, "forbidden", "Only the person who posted this can cancel it.")
    ensure(job.status === "open", "conflict", "This task was already taken or cancelled.")

    updateJobStatus(job.id, "cancelled")
    return { id: job.id }
  })
}

export function listPostedQuickTasks(employerId: string): PostedQuickTask[] {
  const tasks = listQuickTasks()
  const { availableBalance } = getWalletSnapshot(employerId)

  return listJobs().flatMap((job): PostedQuickTask[] => {
    const task = tasks.get(job.id)
    if (!task || job.employerId !== employerId || job.status !== "open") return []

    return [
      {
        id: job.id,
        title: job.title,
        service: getService(task.serviceId).label,
        area: task.areaId && getPlace(task.areaId).label,
        price: job.budgetMax,
        offeredToName: task.offeredTo && (getFreelancerById(task.offeredTo)?.name ?? null),
        postedLabel: job.postedLabel,
        covered: availableBalance >= job.budgetMax,
      },
    ]
  })
}

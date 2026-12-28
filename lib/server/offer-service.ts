import { analyzeContentForScam, isSeriousRisk } from "@/lib/ai/scamDetector"
import { ensure } from "@/lib/domain/errors"
import { distanceKm, getPlace, type PlaceId } from "@/lib/matching/places"
import { getService, type ServiceId } from "@/lib/matching/services"
import type { Ngwee } from "@/lib/money"
import { createId, getDatabase, inTransaction, nowIso } from "@/lib/server/database"
import { createJob, getEmployerById, getFreelancerById } from "@/lib/server/marketplace-repository"
import { reportSeriousRisk, startPaidWork } from "@/lib/server/marketplace-service"
import { getWorkSettings } from "@/lib/server/quick-task-repository"
import { isSuspended } from "@/lib/server/suspensions"
import type { ScamResult } from "@/lib/types"

const MAX_OFFERS = 10

export interface Offer {
  id: string
  workerId: string
  serviceId: ServiceId
  title: string
  description: string
  price: Ngwee
  deliveryDays: number
  status: "active" | "paused" | "removed"
}

export interface ListedOffer extends Offer {
  workerName: string
  trustScore: number
  rating: number
  jobsDone: number
  scamCheck: ScamResult
}

const OFFER = `
  SELECT offers.id, worker_id AS workerId, service_id AS serviceId, title, description,
         price_ngwee AS price, delivery_days AS deliveryDays, status
  FROM offers
`

const scanOffer = ({ title, description }: Pick<Offer, "title" | "description">) =>
  analyzeContentForScam(`${title}\n${description}`)

export function listOwnOffers(workerId: string) {
  const rows = getDatabase()
    .prepare(`${OFFER} WHERE worker_id = ? AND status <> 'removed' ORDER BY created_at DESC`)
    .all(workerId) as unknown as Offer[]
  return rows.map((row) => ({ ...row }))
}

/** What customers can order. The most trusted workers come first and risky wording comes last. */
export function listOffers(): ListedOffer[] {
  const rows = getDatabase()
    .prepare(
      `SELECT offers.id, worker_id AS workerId, service_id AS serviceId, title, description,
              price_ngwee AS price, delivery_days AS deliveryDays, status, users.name AS workerName,
              trust_score AS trustScore, average_review AS rating, completed_projects AS jobsDone
       FROM offers JOIN users ON users.id = worker_id
       WHERE status = 'active' AND worker_id NOT IN (SELECT user_id FROM suspensions)
       ORDER BY trust_score DESC, offers.created_at DESC LIMIT 200`,
    )
    .all() as unknown as Omit<ListedOffer, "scamCheck">[]

  return rows
    .map((row) => ({ ...row, scamCheck: scanOffer(row) }))
    .sort((a, b) => Number(isSeriousRisk(a.scamCheck.level)) - Number(isSeriousRisk(b.scamCheck.level)))
}

export function createOffer(
  input: Pick<Offer, "workerId" | "serviceId" | "title" | "description" | "price" | "deliveryDays">,
) {
  return inTransaction(() => {
    const worker = getFreelancerById(input.workerId)
    ensure(worker, "not_found", "Worker profile was not found.")
    ensure(listOwnOffers(worker.id).length < MAX_OFFERS, "rejected", `You can list up to ${MAX_OFFERS} services.`)
    ensure(
      getService(input.serviceId).online || getWorkSettings(worker.id),
      "rejected",
      "Say where you work first, under Quick tasks. Customers need to know if you can reach them.",
    )

    const id = createId("offer")
    getDatabase()
      .prepare(
        `INSERT INTO offers (id, worker_id, service_id, title, description, price_ngwee, delivery_days, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      )
      .run(id, worker.id, input.serviceId, input.title, input.description, input.price, input.deliveryDays, nowIso())

    const scamCheck = scanOffer(input)
    reportSeriousRisk(scamCheck, worker, `Service "${input.title}"`, { kind: "offer", id })

    return { id, flagged: isSeriousRisk(scamCheck.level) }
  })
}

export function setOfferActive(input: { offerId: string; workerId: string; active: boolean }) {
  const { changes } = getDatabase()
    .prepare("UPDATE offers SET status = ? WHERE id = ? AND worker_id = ? AND status <> 'removed'")
    .run(input.active ? "active" : "paused", input.offerId, input.workerId)
  ensure(changes === 1, "not_found", "That service was not found.")

  return { active: input.active }
}

/** Ordering hires the worker and holds the price in one step. A worker who cannot do it hands it back. */
export function orderOffer(input: {
  offerId: string
  employerId: string
  price: Ngwee
  brief: string
  directions: string
  areaId: PlaceId | null
}) {
  return inTransaction(() => {
    const offer = getDatabase().prepare(`${OFFER} WHERE offers.id = ?`).get(input.offerId) as Offer | undefined
    ensure(
      offer && offer.status === "active" && !isSuspended(offer.workerId),
      "not_found",
      "That service is no longer offered.",
    )
    ensure(offer.price === input.price, "conflict", "The price has changed. Look again before you order.")

    const employer = getEmployerById(input.employerId)
    ensure(employer, "not_found", "Employer profile was not found.")

    const service = getService(offer.serviceId)
    const areaId = service.online ? null : input.areaId
    if (!service.online) {
      ensure(areaId, "rejected", "Choose where the work is.")
      const settings = getWorkSettings(offer.workerId)
      ensure(
        settings && distanceKm(settings.areaId, areaId) <= settings.travelKm,
        "rejected",
        "This worker does not travel that far. Try another one.",
      )
    }

    const job = createJob({
      employerId: employer.id,
      title: offer.title,
      category: service.category,
      tags: [service.label],
      location: areaId ? getPlace(areaId).label : "Online",
      workMode: service.online ? "remote" : "onsite",
      rateType: "fixed",
      budgetMin: offer.price,
      budgetMax: offer.price,
      currency: "ZMW",
      description: `${input.brief}\n\nDue within ${offer.deliveryDays} ${offer.deliveryDays === 1 ? "day" : "days"}.`,
      shiftHours: null,
      requiresTransport: false,
      requiresEquipment: false,
      certifications: [],
      tools: [],
      experienceLevel: "entry",
    })
    ensure(job, "not_found", "The order could not be read back after saving.")
    getDatabase()
      .prepare("INSERT INTO service_orders (job_id, offer_id, directions) VALUES (?, ?, ?)")
      .run(job.id, offer.id, input.directions)
    reportSeriousRisk(
      analyzeContentForScam(`${input.brief}\n${input.directions}`),
      { id: employer.id, name: employer.company },
      `Order for "${offer.title}"`,
    )

    return { hireId: startPaidWork(job, offer.workerId, "Ordered from this worker's service.").id }
  })
}

/** Keyed by job. */
export function listOrderDirections() {
  const rows = getDatabase().prepare("SELECT job_id AS id, directions FROM service_orders").all()
  return new Map((rows as { id: string; directions: string }[]).map((row) => [row.id, row.directions]))
}

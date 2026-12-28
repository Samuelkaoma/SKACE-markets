import type { WorkSettings } from "@/lib/matching/nearest"
import type { PlaceId } from "@/lib/matching/places"
import type { ServiceId } from "@/lib/matching/services"
import type { Ngwee } from "@/lib/money"
import { fromSqlBoolean, getDatabase, nowIso, parseJson, toSqlBoolean } from "@/lib/server/database"

export interface QuickTaskRow {
  jobId: string
  serviceId: ServiceId
  areaId: PlaceId | null
  directions: string
  offeredTo: string | null
}

interface SettingsRow {
  user_id: string
  area_id: PlaceId
  travel_km: number
  available: number
  services_json: string
}

function mapSettings(row: SettingsRow): WorkSettings {
  return {
    areaId: row.area_id,
    travelKm: row.travel_km,
    available: fromSqlBoolean(row.available),
    services: parseJson<ServiceId[]>(row.services_json, []),
  }
}

export function getWorkSettings(userId: string) {
  const row = getDatabase().prepare("SELECT * FROM work_settings WHERE user_id = ?").get(userId)
  return row ? mapSettings(row as unknown as SettingsRow) : null
}

export function listWorkSettings() {
  const rows = getDatabase().prepare("SELECT * FROM work_settings").all() as unknown as SettingsRow[]
  return new Map(rows.map((row) => [row.user_id, mapSettings(row)]))
}

export function saveWorkSettings(userId: string, settings: WorkSettings) {
  getDatabase()
    .prepare(
      `
        INSERT INTO work_settings (user_id, area_id, travel_km, available, services_json, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET
          area_id = excluded.area_id,
          travel_km = excluded.travel_km,
          available = excluded.available,
          services_json = excluded.services_json,
          updated_at = excluded.updated_at
      `,
    )
    .run(
      userId,
      settings.areaId,
      settings.travelKm,
      toSqlBoolean(settings.available),
      JSON.stringify(settings.services),
      nowIso(),
    )
}

export function createQuickTask(task: QuickTaskRow) {
  getDatabase()
    .prepare(
      "INSERT INTO quick_tasks (job_id, service_id, area_id, directions, offered_to) VALUES (?, ?, ?, ?, ?)",
    )
    .run(task.jobId, task.serviceId, task.areaId, task.directions, task.offeredTo)
}

/** Keyed by job. */
export function listQuickTasks() {
  const rows = getDatabase()
    .prepare(
      `SELECT job_id AS jobId, service_id AS serviceId, area_id AS areaId, directions,
              offered_to AS offeredTo
       FROM quick_tasks`,
    )
    .all() as unknown as QuickTaskRow[]

  return new Map(rows.map((row) => [row.jobId, row]))
}

/** Workers with a quick task they have accepted but not finished. */
export function listBusyWorkerIds() {
  const rows = getDatabase()
    .prepare(
      `SELECT DISTINCT freelancer_id AS id FROM hires
       WHERE status = 'active'
         AND job_id IN (SELECT job_id FROM quick_tasks)
         AND id NOT IN (SELECT hire_id FROM escrows WHERE status = 'DISPUTED')`,
    )
    .all() as { id: string }[]

  return new Set(rows.map((row) => row.id))
}

/** What this employer has promised for quick tasks that nobody has accepted yet. */
export function sumOpenQuickTasks(employerId: string) {
  const row = getDatabase()
    .prepare(
      `SELECT COALESCE(SUM(budget_max_ngwee), 0) AS total FROM jobs
       WHERE employer_id = ? AND status = 'open' AND id IN (SELECT job_id FROM quick_tasks)`,
    )
    .get(employerId) as { total: Ngwee }

  return row.total
}

import { distanceKm, type PlaceId } from "@/lib/matching/places"
import { getService, type ServiceId } from "@/lib/matching/services"

export interface WorkSettings {
  areaId: PlaceId
  travelKm: number
  available: boolean
  services: ServiceId[]
}

/** Online work has no place. */
export interface WorkNeeded {
  serviceId: ServiceId
  areaId: PlaceId | null
}

/** Whether this worker can take this work. The distance is null when it is done online. */
export function matchWorker(
  settings: WorkSettings,
  { serviceId, areaId }: WorkNeeded,
): { distanceKm: number | null } | null {
  if (!settings.available || !settings.services.includes(serviceId)) return null
  if (getService(serviceId).online) return { distanceKm: null }
  if (!areaId) return null

  const distance = distanceKm(settings.areaId, areaId)
  return distance <= settings.travelKm ? { distanceKm: distance } : null
}

/** Closest first. Equal distances, and all online work, go to the higher trust score. */
export function closestFirst(
  a: { distanceKm: number | null; trustScore: number },
  b: { distanceKm: number | null; trustScore: number },
) {
  return (a.distanceKm ?? 0) - (b.distanceKm ?? 0) || b.trustScore - a.trustScore
}

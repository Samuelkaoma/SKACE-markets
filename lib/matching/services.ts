import type { JobCategory } from "@/lib/types"

export const QUICK_TASK_MAX_KWACHA = 5000

interface Service {
  id: string
  label: string
  online: boolean
  category: JobCategory
}

export const SERVICES = [
  { id: "tank-cleaning", label: "Tank cleaning", online: false, category: "trade" },
  { id: "plumbing", label: "Plumbing", online: false, category: "trade" },
  { id: "electrical", label: "Electrical repairs", online: false, category: "trade" },
  { id: "carpentry", label: "Carpentry", online: false, category: "trade" },
  { id: "painting", label: "Painting", online: false, category: "trade" },
  { id: "welding", label: "Welding", online: false, category: "trade" },
  { id: "house-cleaning", label: "House cleaning", online: false, category: "field" },
  { id: "gardening", label: "Gardening", online: false, category: "field" },
  { id: "moving", label: "Moving and lifting", online: false, category: "field" },
  { id: "delivery", label: "Delivery and errands", online: false, category: "field" },
  { id: "programming", label: "Programming", online: true, category: "digital" },
  { id: "house-design", label: "House design", online: true, category: "digital" },
  { id: "graphic-design", label: "Graphic design", online: true, category: "digital" },
  { id: "writing-feedback", label: "Writing feedback and editing", online: true, category: "digital" },
  { id: "translation", label: "Translation", online: true, category: "digital" },
  { id: "data-entry", label: "Data entry", online: true, category: "operations" },
] as const satisfies readonly Service[]

export type ServiceId = (typeof SERVICES)[number]["id"]

export const SERVICE_IDS = SERVICES.map((service) => service.id) as [ServiceId, ...ServiceId[]]

export function getService(id: ServiceId): Service {
  return SERVICES.find((service) => service.id === id)!
}

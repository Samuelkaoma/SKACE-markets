/**
 * Area centres, accurate to a kilometre or so. People pick an area, never an exact spot,
 * so nobody's home can be worked out from a distance.
 */
export const PLACES = [
  { id: "lusaka-cbd", label: "Lusaka, town centre", lat: -15.417, lng: 28.283 },
  { id: "lusaka-chalala", label: "Lusaka, Chalala", lat: -15.47, lng: 28.36 },
  { id: "lusaka-chawama", label: "Lusaka, Chawama", lat: -15.47, lng: 28.29 },
  { id: "lusaka-chelstone", label: "Lusaka, Chelstone", lat: -15.364, lng: 28.38 },
  { id: "lusaka-chilenje", label: "Lusaka, Chilenje", lat: -15.45, lng: 28.333 },
  { id: "lusaka-kabulonga", label: "Lusaka, Kabulonga", lat: -15.418, lng: 28.344 },
  { id: "lusaka-kalingalinga", label: "Lusaka, Kalingalinga", lat: -15.403, lng: 28.333 },
  { id: "lusaka-kanyama", label: "Lusaka, Kanyama", lat: -15.435, lng: 28.255 },
  { id: "lusaka-makeni", label: "Lusaka, Makeni", lat: -15.47, lng: 28.26 },
  { id: "lusaka-matero", label: "Lusaka, Matero", lat: -15.376, lng: 28.248 },
  { id: "lusaka-roma", label: "Lusaka, Roma", lat: -15.375, lng: 28.308 },
  { id: "chingola", label: "Chingola", lat: -12.529, lng: 27.884 },
  { id: "chipata", label: "Chipata", lat: -13.633, lng: 32.65 },
  { id: "choma", label: "Choma", lat: -16.809, lng: 26.953 },
  { id: "chongwe", label: "Chongwe", lat: -15.329, lng: 28.682 },
  { id: "kabwe", label: "Kabwe", lat: -14.447, lng: 28.446 },
  { id: "kafue", label: "Kafue", lat: -15.769, lng: 28.181 },
  { id: "kasama", label: "Kasama", lat: -10.213, lng: 31.181 },
  { id: "kitwe", label: "Kitwe", lat: -12.802, lng: 28.213 },
  { id: "livingstone", label: "Livingstone", lat: -17.842, lng: 25.854 },
  { id: "luanshya", label: "Luanshya", lat: -13.137, lng: 28.417 },
  { id: "mansa", label: "Mansa", lat: -11.2, lng: 28.894 },
  { id: "mongu", label: "Mongu", lat: -15.248, lng: 23.127 },
  { id: "mufulira", label: "Mufulira", lat: -12.55, lng: 28.241 },
  { id: "ndola", label: "Ndola", lat: -12.959, lng: 28.637 },
  { id: "solwezi", label: "Solwezi", lat: -12.169, lng: 26.389 },
] as const

export type PlaceId = (typeof PLACES)[number]["id"]

export const PLACE_IDS = PLACES.map((place) => place.id) as [PlaceId, ...PlaceId[]]

export function getPlace(id: PlaceId) {
  return PLACES.find((place) => place.id === id)!
}

const EARTH_RADIUS_KM = 6371
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Straight-line distance between two area centres, in whole kilometres. */
export function distanceKm(from: PlaceId, to: PlaceId) {
  const [a, b] = [getPlace(from), getPlace(to)]
  const h =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2

  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h)))
}

const BANDS_KM = [5, 10, 20, 50, 100]

/** Customers get a band, so asking from every area in turn does not pin a worker down. */
export function withinKm(km: number) {
  return BANDS_KM.find((band) => km <= band) ?? Math.ceil(km / 100) * 100
}

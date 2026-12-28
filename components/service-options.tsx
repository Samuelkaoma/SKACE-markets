import { PLACES } from "@/lib/matching/places"
import { SERVICES } from "@/lib/matching/services"

const options = (online: boolean) =>
  SERVICES.filter((service) => service.online === online).map((service) => (
    <option key={service.id} value={service.id}>{service.label}</option>
  ))

export function ServiceOptions() {
  return (
    <>
      <optgroup label="In person">{options(false)}</optgroup>
      <optgroup label="Online">{options(true)}</optgroup>
    </>
  )
}

export const placeOptions = PLACES.map((place) => (
  <option key={place.id} value={place.id}>{place.label}</option>
))
